"""A post-install confirmation is one decision for one real ZIP install."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import main


class RestartOfferTests(unittest.IsolatedAsyncioTestCase):
    async def test_installation_acknowledgement_survives_reload_and_updates(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package = root / "package.json"
            base = root / "profile"
            package.write_text(json.dumps({"version": "0.4.5"}))
            with patch.object(main, "__file__", str(root / "main.py")), patch.object(main, "BASE", base):
                plugin = main.Plugin()
                offer = await plugin.get_restart_offer()
                self.assertEqual(offer["version"], "0.4.5")
                self.assertTrue(offer["pending"])
                self.assertFalse(base.exists(), "Query alone must not write or consume the offer")
                with patch.object(main.subprocess, "Popen", side_effect=AssertionError("Must not launch anything")), patch.object(main.subprocess, "run", side_effect=AssertionError("Must not execute anything")):
                    self.assertTrue((await plugin.acknowledge_restart_offer(offer["install_id"]))["acknowledged"])
                self.assertFalse((await main.Plugin().get_restart_offer())["pending"])
                # Decky changes permissions; this must not create another offer.
                package.chmod(0o444)
                self.assertFalse((await main.Plugin().get_restart_offer())["pending"])
                package.chmod(0o644)
                # Same-package reinstall via extraction creates a new file.
                tmp = root / "package.new"
                tmp.write_bytes(package.read_bytes())
                os.replace(tmp, package)
                again = await main.Plugin().get_restart_offer()
                self.assertTrue(again["pending"])
                self.assertNotEqual(again["install_id"], offer["install_id"])
                self.assertFalse((await plugin.acknowledge_restart_offer(offer["install_id"]))["acknowledged"])
                self.assertTrue((await plugin.get_restart_offer())["pending"])
                self.assertTrue((await plugin.acknowledge_restart_offer(again["install_id"]))["acknowledged"])
                self.assertFalse((await plugin.get_restart_offer())["pending"])
                # New release is distinct even when mtime is restored.
                mtime = package.stat().st_mtime_ns
                package.write_text(json.dumps({"version":"0.4.6"}))
                os.utime(package,ns=(mtime,mtime))
                newer = await plugin.get_restart_offer()
                self.assertEqual(newer["version"], "0.4.6")
                self.assertTrue(newer["pending"])
                self.assertFalse((await plugin.acknowledge_restart_offer(again["install_id"]))["acknowledged"])
                self.assertTrue((await plugin.acknowledge_restart_offer(newer["install_id"]))["acknowledged"])
                self.assertFalse((await plugin.get_restart_offer())["pending"])
                self.assertEqual(list(base.iterdir()), [base / "restart-offer.json"])

    async def test_reject_invalid_identity_and_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package = root / "package.json"
            package.write_text('{"version":"0.4.5"}')
            with patch.object(main, "__file__", str(root / "main.py")), patch.object(main, "BASE", root / "profile"):
                plugin = main.Plugin()
                for bad in (None, {}, "", "x"*64):
                    self.assertFalse((await plugin.acknowledge_restart_offer(bad))["acknowledged"])
                self.assertFalse(main.BASE.exists())
                package.write_text('{"version":"malicious / path"}')
                with self.assertRaises(RuntimeError):
                    await plugin.get_restart_offer()
                self.assertFalse(main.BASE.exists())
