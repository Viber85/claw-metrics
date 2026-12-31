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

    async def test_bazzite_system_home_alias_can_scan_and_migrate_saved_styles(self):
        # Fedora ostree/Bazzite layouts expose /home as a symlink to
        # /var/home. All children of the actual desktop home remain real
        # directories; only the configured desktop home prefix can resolve.
        system = self.home / "ostree"
        real_home = system / "var" / "home" / "claw"
        real_home.mkdir(parents=True)
        alias = system / "home"
        alias.symlink_to("var/home", target_is_directory=True)
        desktop_home = alias / "claw"
        base = desktop_home / ".config" / "ClawMetrics"
        real_base = real_home / ".config" / "ClawMetrics"
        real_base.mkdir(parents=True)
        config = real_base / "settings.json"
        config.write_text(json.dumps(self.current, indent=2) + "\n")
        before = config.read_bytes()
        with patch.object(main, "user_home", return_value=desktop_home), \
                patch.multiple(main, BASE=base, CONFIG=base / "settings.json", HUD=base / "MangoHud.conf"):
            plugin = main.Plugin()
            self.assertEqual(await plugin.get_settings(), self.current)
            self.assertEqual(config.read_bytes(), before)
            slots = real_base / "overlays"
            self.assertEqual(main.parse_saved_style("1", (slots / "overlay-01.json").read_bytes()),
                             (self.current["style_presets"]["1"], "Apex"))
            self.assertEqual(main.parse_saved_style("12", (slots / "overlay-12.json").read_bytes()),
                             (self.current["style_presets"]["12"], "Old style"))
            main.create_template_directories()
            for orientation in ("horizontal", "vertical"):
                folder = real_base / "templates" / orientation
                self.assertTrue(folder.is_dir())
                layout = copy.deepcopy(self.doc)
                layout["root"]["name"] = "Example " + orientation
                (folder / "example.json").write_text(json.dumps(export_design({**main.DEFAULTS, "modular_layout": layout})))
            found = await plugin.list_overlay_templates()
            self.assertEqual([x["name"] for x in found["horizontal"]], ["Example horizontal"])
            self.assertEqual([x["name"] for x in found["vertical"]], ["Example vertical"])
            self.assertEqual(found["errors"], [])
            self.assertEqual(config.read_bytes(), before)
            # Merely pointing BASE at another alias is not authorized by the
            # desktop home alias; that path must still fail closed.
            unknown_alias = system / "other-home"
            unknown_alias.symlink_to(real_home, target_is_directory=True)
            with patch.object(main, "BASE", unknown_alias / ".config" / "ClawMetrics"):
                refused = await plugin.list_overlay_templates()
            self.assertEqual(len(refused["errors"]), 2)
            self.assertFalse(refused["horizontal"] or refused["vertical"])
            self.assertTrue(all("symlink" in x for x in refused["errors"]))
            self.assertTrue(all(str(system) not in x for x in refused["errors"]))

    async def test_home_alias_does_not_authorize_symlinked_config_or_child_folders(self):
        system = self.home / "ostree"
        real_home = system / "var" / "home" / "claw"
        real_home.mkdir(parents=True)
        alias = system / "home"
        alias.symlink_to("var/home", target_is_directory=True)
        home = alias / "claw"
        base = home / ".config" / "ClawMetrics"
        real_base = real_home / ".config" / "ClawMetrics"
        outside = self.home / "external"
        outside.mkdir()
        plugin = main.Plugin()
        with patch.object(main, "user_home", return_value=home), patch.object(main, "BASE", base):
            # Neither a linked .config nor a linked ClawMetrics is below an
            # authorized system home alias. No migration or scan writes there.
            for linked in (real_home / ".config", real_base):
                with self.subTest(linked=linked.name):
                    linked.parent.mkdir(parents=True, exist_ok=True)
                    linked.symlink_to(outside, target_is_directory=True)
                    found = await plugin.list_overlay_templates()
                    self.assertFalse(found["horizontal"] or found["vertical"])
                    self.assertEqual(len(found["errors"]), 2)
                    self.assertTrue(all("symlink" in x and str(outside) not in x for x in found["errors"]))
                    self.assertEqual(main.use_saved_overlay_files(self.current), self.current)
                    self.assertEqual(list(outside.iterdir()), [])
                    linked.unlink()
            real_base.mkdir()
            (real_base / "overlays").symlink_to(outside, target_is_directory=True)
            (real_base / "templates").mkdir()
            (real_base / "templates" / "horizontal").symlink_to(outside, target_is_directory=True)
            scanned = await plugin.list_overlay_templates()
            self.assertEqual(len(scanned["errors"]), 1)
            self.assertIn("horizontal", scanned["errors"][0])
            self.assertIn("symlink", scanned["errors"][0])
            self.assertTrue((real_base / "templates" / "vertical").is_dir())
            self.assertEqual(main.use_saved_overlay_files(self.current), self.current)
            self.assertEqual(list(outside.iterdir()), [])

    def test_privileged_alias_requires_registered_owner_and_system_managed_link(self):
        # Simulate the root-only validation independently of privileged writes.
        import pwd
        from types import SimpleNamespace
        system = self.home / "ostree"
        real_home = system / "var" / "home" / "claw"
        real_home.mkdir(parents=True)
        alias = system / "home"
        alias.symlink_to("var/home", target_is_directory=True)
        home = alias / "claw"
        base = home / ".config" / "ClawMetrics"
        uid = real_home.stat().st_uid
        native_stat = pathlib.Path.stat
        native_lstat = pathlib.Path.lstat
        account = SimpleNamespace(pw_dir=str(real_home))

        def as_system(path, *args, **kwargs):
            info = native_stat(path, *args, **kwargs)
            if path == system or (path == alias and not kwargs.get("follow_symlinks", True)):
                # Model /home owned by root with a protected root parent.
                return SimpleNamespace(st_uid=0, st_mode=info.st_mode)
            return info

        def link_as_system(path):
            if path == alias:
                info = native_lstat(path)
                return SimpleNamespace(st_uid=0, st_mode=info.st_mode)
            return native_lstat(path)

        with patch.object(main.os, "geteuid", return_value=0), patch.object(pwd, "getpwuid", return_value=account):
            # The real temporary alias is desktop-user-owned in an ordinary
            # CI run and must not be trusted by a simulated root backend.
            if native_lstat(alias).st_uid != 0:
                with self.assertRaisesRegex(main.LibraryPathError, "not system-managed"):
                    main.library_base(base, home, uid)
            # Only the trusted alias itself and its root parent are simulated;
            # actual uid/inode validation uses the temporary desktop home.
            with patch.object(pathlib.Path, "stat", as_system), patch.object(pathlib.Path, "lstat", link_as_system):
                resolved_base, resolved_home, info = main.library_base(base, home, uid)
                self.assertEqual(resolved_home, real_home)
                self.assertEqual(resolved_base, real_home / ".config" / "ClawMetrics")
                self.assertEqual(info.st_ino, native_stat(real_home).st_ino)
                with self.assertRaisesRegex(main.LibraryPathError, "unexpected owner"):
                    main.library_base(base, home, uid + 1)
                with patch.object(pwd, "getpwuid", return_value=SimpleNamespace(pw_dir=str(system))):
                    with self.assertRaisesRegex(main.LibraryPathError, "does not match"):
                        main.library_base(base, home, uid)
