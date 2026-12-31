"""Filesystem overlay library, migration and folder template RPC regression."""
import copy
import json
import os
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import main
from claw_design import export_design, load_design

ROOT = pathlib.Path(__file__).resolve().parents[1]


class OverlayLibraryTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = pathlib.Path(folder.name)
        self.base = self.home / ".config" / "ClawMetrics"
        self.config = self.base / "settings.json"
        self.overlays = self.base / "overlays"
        self.horizontal = self.base / "templates" / "horizontal"
        self.vertical = self.base / "templates" / "vertical"
        patches = patch.multiple(main, BASE=self.base, CONFIG=self.config, HUD=self.base / "MangoHud.conf")
        patches.start()
        self.addCleanup(patches.stop)
        home = patch.object(main, "user_home", return_value=self.home)
        home.start()
        self.addCleanup(home.stop)
        native = patch.object(main, "native_renderer_available", return_value=False)
        native.start()
        self.addCleanup(native.stop)
        self.doc = json.loads((ROOT / "assets/modular/horizontal.json").read_text())
        self.legacy = {"version": 2, "colors": {"text": "DDEEFF"}, "font_family": "tomorrow",
                       "font_weight": "bold", "opacity": 37, "hud_orientation": "vertical",
                       "groups": {"fps": True, "gpu": False}, "metrics": {"cpu_power": False}}
        self.style = {"version": 3, "modular_layout": self.doc, "modular_enabled": True, "fontsize": 24,
                      "token_colors": {"fps.value": "123456"}, "groups": {"fps": True}, "metrics": {"graph": False}}
        self.current = main.normalize({"opacity": 70, "style_presets": {"1": self.style, "12": self.legacy},
                                       "style_names": {"1": "Apex", "12": "Old style"}, "active_style": "1"})

    def persist(self):
        self.base.mkdir(parents=True, exist_ok=True)
        self.config.write_text(json.dumps(self.current, indent=2) + "\n")

    async def test_migration_restores_modular_and_legacy_exactly_without_touching_live(self):
        self.persist()
        previous = self.config.read_bytes()
        plugin = main.Plugin()
        with patch.object(main, "publish_modular") as publish:
            loaded = await plugin.get_settings()
        publish.assert_not_called()
        self.assertEqual(loaded, self.current)
        self.assertEqual(previous, self.config.read_bytes(), "Migration should not rewrite unchanged settings")
        first = self.overlays / "overlay-01.json"
        twelfth = self.overlays / "overlay-12.json"
        self.assertEqual(sorted(p.name for p in self.overlays.iterdir()), [first.name, twelfth.name])
        self.assertEqual(load_design(first.read_text())["layout"], self.current["style_presets"]["1"]["modular_layout"])
        self.assertEqual(json.loads(twelfth.read_text())["schema"], "claw-saved-style")
        for path in (self.overlays, first, twelfth):
            self.assertEqual(path.stat().st_uid, os.geteuid())
            self.assertTrue(path.stat().st_mode & 0o200, "Desktop owner can edit the library")
        before = first.stat().st_mtime_ns
        await plugin.get_settings()
        self.assertEqual(first.stat().st_mtime_ns, before, "Repeated reads do not rewrite JSON")
        # A folder backup is sufficient to reconstruct both styles after a
        # reinstall. Live settings such as opacity/active style are independent.
        self.config.unlink()
        restored = await main.Plugin().get_settings()
        self.assertEqual(restored["style_presets"], self.current["style_presets"])
        self.assertEqual(restored["style_names"], self.current["style_names"])
        self.assertIsNone(restored["active_style"])
        self.config.write_text("malformed original settings")
        recovered = await main.Plugin().get_settings()
        self.assertEqual(recovered["style_presets"], self.current["style_presets"])
        self.assertEqual(self.config.read_text(), "malformed original settings")

    async def test_save_rename_and_delete_update_only_affected_style_files(self):
        self.persist()
        plugin = main.Plugin()
        settings = await plugin.get_settings()
        plugin._current_settings = settings
        first = self.overlays / "overlay-01.json"
        old = self.overlays / "overlay-12.json"
        old_bytes, old_mtime = old.read_bytes(), old.stat().st_mtime_ns
        unrelated = self.overlays / "user notes.json"
        unrelated.write_text("untouched")
        draft = copy.deepcopy(self.style)
        draft["modular_layout"]["root"]["name"] = "New name"
        draft["opacity"] = 47
        with patch.object(main, "publish_modular") as publish:
            self.assertTrue((await plugin.save_style_settings({
                "style_presets": {**settings["style_presets"], "1": draft},
                "style_names": settings["style_names"]}))["ok"])
        publish.assert_not_called()
        saved, name = main.parse_saved_style("1", first.read_bytes())
        self.assertEqual(saved, plugin._current_settings["style_presets"]["1"])
        self.assertEqual(name, "Apex")
        self.assertEqual(plugin._current_settings["opacity"], 70)
        self.assertEqual((old.read_bytes(), old.stat().st_mtime_ns), (old_bytes, old_mtime))
        await plugin.save_settings({**plugin._current_settings,
                                    "style_names": {"1": "Renamed", "12": "Old style"}})
        self.assertEqual(main.parse_saved_style("1", first.read_bytes())[1], "Renamed")
        await plugin.save_settings({**plugin._current_settings, "style_presets": {"12": self.legacy},
                                    "style_names": {"12": "Old style"}, "active_style": None})
        self.assertFalse(first.exists())
        self.assertEqual((old.read_bytes(), old.stat().st_mtime_ns), (old_bytes, old_mtime))
        self.assertEqual(unrelated.read_text(), "untouched")
        self.assertNotIn("1", (await main.Plugin().get_settings())["style_presets"])

    async def test_corrupt_external_file_never_overwritten_and_conflict_preserves_live(self):
        self.persist()
        plugin = main.Plugin()
        plugin._current_settings = await plugin.get_settings()
        first = self.overlays / "overlay-01.json"
        first.write_text("damaged backup")
        before = self.config.read_bytes()
        snapshot = plugin._current_settings
        with patch.object(main, "publish_modular") as publish:
            with self.assertRaises(ValueError):
                await plugin.save_settings({**snapshot, "opacity": 25, "style_names": {"1": "Rename"}})
        publish.assert_not_called()
        self.assertEqual(first.read_text(), "damaged backup")
        self.assertEqual(self.config.read_bytes(), before)
        self.assertIs(plugin._current_settings, snapshot)
        self.assertEqual((await plugin.get_settings())["style_presets"], snapshot["style_presets"])
        # A symlink does not read or modify its target.
        first.unlink()
        sentinel = self.home / "sentinel.json"
        sentinel.write_text("must not change")
        first.symlink_to(sentinel)
        with patch.object(main, "publish_modular") as publish:
            with self.assertRaises(OSError):
                await plugin.save_settings({**snapshot, "style_names": {"1": "Rename"}})
        publish.assert_not_called()
        self.assertEqual(sentinel.read_text(), "must not change")
        self.assertTrue(first.is_symlink())

    async def test_failed_mirror_save_rolls_back_created_and_modified_slots(self):
        self.persist()
        plugin = main.Plugin()
        plugin._current_settings = await plugin.get_settings()
        snapshot = plugin._current_settings
        first = self.overlays / "overlay-01.json"
        old = first.read_bytes()
        before = self.config.read_bytes()
        with patch.object(main, "write_if_changed", side_effect=OSError("Disk unavailable")):
            with self.assertRaises(OSError):
                await plugin.save_style_settings({
                    "style_presets": {**snapshot["style_presets"], "2": self.style},
                    "style_names": {"1": "Changed", "2": "New", "12": "Old style"}})
        self.assertEqual(first.read_bytes(), old)
        self.assertFalse((self.overlays / "overlay-02.json").exists())
        self.assertFalse(any(path.name.startswith(".claw-tmp") for path in self.overlays.iterdir()))
        self.assertEqual(before, self.config.read_bytes())
        self.assertIs(plugin._current_settings, snapshot)

    async def test_copied_portable_overlay_recovers_conflicting_mirror(self):
        self.persist()
        plugin = main.Plugin()
        await plugin.get_settings()
        first = self.overlays / "overlay-01.json"
        old = first.read_bytes()
        design = export_design({**main.DEFAULTS, "modular_layout": self.doc, "fontsize": 17})
        design["layout"]["root"]["name"] = "Restored from friend"
        first.write_text(json.dumps(design))
        result = await plugin.get_settings()
        self.assertEqual(result["style_names"]["1"], "Restored from friend")
        self.assertEqual(result["style_presets"]["1"]["fontsize"], 17)
        recovery = list(self.overlays.glob(".recovery-overlay-01-*.json"))
        self.assertEqual(len(recovery), 1)
        self.assertEqual(recovery[0].read_bytes(), old)
        self.assertEqual(await main.Plugin().get_settings(), result)
        self.assertEqual(len(list(self.overlays.glob(".recovery-overlay-01-*.json"))), 1)

    async def test_template_scan_is_bounded_sorted_validated_and_read_only(self):
        self.persist()
        plugin = main.Plugin()
        live = plugin._current_settings = self.current
        previous = self.config.read_bytes()
        main.create_template_directories()
        self.assertTrue(self.horizontal.is_dir() and self.vertical.is_dir())
        for folder in (self.horizontal, self.vertical):
            for i in reversed(range(20)):
                layout = copy.deepcopy(self.doc)
                layout["root"]["name"] = "Template %02d" % i
                design = export_design({**main.DEFAULTS, "modular_layout": layout})
                (folder / ("T%02d.JSON" % i)).write_text(json.dumps(design))
        # Invalid entries are isolated from the legitimate library.
        (self.horizontal / "bad.json").write_text("{")
        bad_number = export_design({**main.DEFAULTS, "modular_layout": self.doc})
        bad_number["appearance"]["fontsize"] = 10 ** 800
        (self.horizontal / "bad-number.json").write_text(json.dumps(bad_number))
        (self.horizontal / "big.json").write_bytes(b" " * (main.OVERLAY_FILE_LIMIT + 1))
        (self.horizontal / "ignored.png").write_bytes(b"not a template")
        (self.horizontal / ".hidden.json").write_text("{}")
        (self.horizontal / "directory.json").mkdir()
        (self.horizontal / "link.json").symlink_to(self.vertical / "T00.JSON")
        os.mkfifo(self.horizontal / "fifo.json")
        with patch.object(main, "publish_modular") as publish:
            found = await plugin.list_overlay_templates()
        publish.assert_not_called()
        self.assertIs(plugin._current_settings, live)
        self.assertEqual(previous, self.config.read_bytes())
        self.assertEqual([x["name"] for x in found["horizontal"]], ["Template %02d" % i for i in range(20)])
        self.assertEqual([x["name"] for x in found["vertical"]], ["Template %02d" % i for i in range(20)])
        self.assertEqual(len({x["id"] for category in ("horizontal", "vertical") for x in found[category]}), 40)
        self.assertGreaterEqual(len(found["errors"]), 6)
        self.assertEqual(found, await plugin.list_overlay_templates())
        with patch.object(main, "TEMPLATE_FILE_LIMIT", 4):
            limited = await plugin.list_overlay_templates()
        self.assertEqual(len(limited["horizontal"]), 4)
        self.assertEqual(len(limited["vertical"]), 4)
        self.assertTrue(any("at most 4" in error for error in limited["errors"]))

    async def test_library_paths_cannot_redirect_via_template_or_base_symlink(self):
        self.persist()
        redirect = self.home / "outside"
        redirect.mkdir()
        (self.base / "templates").symlink_to(redirect, target_is_directory=True)
        found = await main.Plugin().list_overlay_templates()
        self.assertEqual(found["horizontal"], [])
        self.assertEqual(found["vertical"], [])
        self.assertEqual(len(found["errors"]), 2)
        self.assertFalse(list(redirect.iterdir()))
        # Also refuse a linked ancestor, not just the final directory.
        link = self.home / "base-link"
        link.symlink_to(redirect, target_is_directory=True)
        with patch.object(main, "BASE", link / "ClawMetrics"):
            found = await main.Plugin().list_overlay_templates()
        self.assertEqual(len(found["errors"]), 2)
        self.assertFalse(list(redirect.iterdir()))
