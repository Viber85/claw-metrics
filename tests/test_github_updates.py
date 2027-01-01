"""Updater safety tests: never install arbitrary URLs or skip checksum checks."""
import io
import asyncio
import main
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import updates


def release(n, *, digest=None, draft=False, url=None, identity=updates.LEGACY_PLUGIN_NAME):
    tag=f"v0.2.4-test.{n}" if isinstance(n, int) else n
    filename=f"{updates.ASSET_PREFIXES[identity]}-{tag}.zip"
    asset=f"https://github.com/Viber85/claw-metrics/releases/download/{tag}/{filename}"
    return {
        "draft": draft, "tag_name": tag,
        "body": f"Promjene za {tag} - zadržane postavke i renderer.",
        "assets": [{
            "name": filename, "browser_download_url": url or asset,
            "digest": digest if digest is not None else "sha256:" + "a"*64,
            "size": 3048697,
        }],
    }


def write_manifest(package, identity=updates.LEGACY_PLUGIN_NAME):
    Path(package).with_name("plugin.json").write_text(json.dumps({"name": identity}))


class UpdateChecks(unittest.TestCase):
    def test_installed_version_is_taken_from_packaged_json(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"package.json"
            path.write_text(json.dumps({"version":"0.2.4-test.40"}))
            self.assertEqual(updates.installed_version(path),"0.2.4-test.40")
            path.write_text(json.dumps({"version":"not a release"}))
            with self.assertRaisesRegex(RuntimeError, "unsupported format"):
                updates.installed_version(path)

    def test_backend_installed_version_reads_current_package_not_fixed_ui_label(self):
        plugin = main.Plugin()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package = root / "package.json"
            with patch.object(main, "__file__", str(root / "main.py")):
                for expected in ("0.2.4-test.43", "0.2.4-test.47", "0.2.4-test.48"):
                    package.write_text(json.dumps({"version": expected}))
                    self.assertEqual(
                        asyncio.run(plugin.get_installed_version())["version"],
                        expected,
                    )
                package.write_text('{"version": null}')
                with self.assertRaisesRegex(RuntimeError, "installed plugin package"):
                    asyncio.run(plugin.get_installed_version())
                package.unlink()
                with self.assertRaisesRegex(RuntimeError, "installed plugin package"):
                    asyncio.run(plugin.get_installed_version())

    def test_versions_compare_numerically_not_lexically(self):
        ordered = [
            "0.2.4-test.9", "v0.2.4-test.100", "0.2.5-test.3",
            "v0.3.0-alpha", "v0.3.0-beta.2", "v0.3.0-beta.11",
            "v0.3.0-rc.1", "v0.3.0", "v0.3.1-preview.build.7", "v1.0.0",
        ]
        keys = [updates.version_number(tag) for tag in ordered]
        self.assertEqual(keys, sorted(set(keys)))
        self.assertEqual(updates.version_number("1.0.0+build.5"), keys[-1])
        for tag in ("test", "v1.01.0", "v1.0.0-rc.01", "v1.0.0/escape", "v1.0.0-rc..1"):
            self.assertIsNone(updates.version_number(tag), tag)

    def test_selects_stable_or_arbitrary_prerelease_with_exact_asset(self):
        releases = [release("v0.3.1"), release("0.4.0-new-channel.2"),
                    release("v0.4.0-new-channel.10", digest=""), release("v0.4.0", draft=True)]
        latest = updates.latest_compatible_release(releases)
        self.assertEqual(latest["version"], "0.4.0-new-channel.2")
        self.assertEqual(latest["tag"], "0.4.0-new-channel.2")
        self.assertIn("/0.4.0-new-channel.2/ClawMetrics-0.4.0-new-channel.2.zip", latest["asset_url"])
        releases.append(release("v0.4.0"))
        self.assertEqual(updates.latest_compatible_release(releases)["version"], "0.4.0")

    def test_old_updater_bridge_cannot_become_a_downgrade(self):
        with tempfile.TemporaryDirectory() as directory:
            package = Path(directory) / "package.json"
            package.write_text('{"version":"0.3.0-rc.3"}')
            write_manifest(package)
            feed = json.dumps([release(123), release("v0.3.0"), release("v0.3.0-rc.3")])
            self.assertFalse(updates.validate_github_feed(package, feed)["available"])

    def test_release_candidate_beats_test_build_and_ignores_historical_030(self):
        releases = [release(121), release('v0.3.0-rc.1'), release('v0.3.0'), release('v0.3.0-rc.2')]
        latest = updates.latest_compatible_release(releases)
        self.assertEqual(latest["version"], "0.3.0-rc.2")
        self.assertEqual(updates.latest_compatible_release(releases[:3])["version"], "0.3.0-rc.1")

    def test_latest_release_from_prerelease_list_is_safe_and_sorted(self):
        source=[release(39),release(41),release(42,draft=True),
                release(40),release(43,digest=""),release(44,url="https://bad.invalid/pkg.zip"),
                release(45,digest="sha256:bad"), release(38)]
        newest=updates.latest_compatible_release(source)
        self.assertEqual(newest["tag"],"v0.2.4-test.41")
        self.assertEqual(newest["sha256"],"a"*64)
        self.assertEqual(newest["version"],"0.2.4-test.41")
        self.assertTrue(newest["asset_url"].startswith("https://github.com/Viber85/claw-metrics/releases/download/"))
        self.assertNotIn("bad.invalid",newest["asset_url"])

    def test_selected_font_package_sizes_and_bounded_update_discovery(self):
        old = release("v0.4.12")
        old["assets"][0]["size"] = 25_087_151
        font_release = release("v0.4.13")
        font_release["assets"][0]["size"] = 32_478_914
        fixed = release("v0.4.14")
        fixed["assets"][0]["size"] = 29_389_001
        with patch.object(updates, "MAX_ASSET_BYTES", 30 * 1024 * 1024):
            self.assertEqual(updates.latest_compatible_release([old, font_release])["version"], "0.4.12")
            self.assertEqual(updates.latest_compatible_release([old, font_release, fixed])["version"], "0.4.14")
        self.assertEqual(updates.latest_compatible_release([old, font_release])["version"], "0.4.13")
        boundary = release("v0.4.15")
        boundary["assets"][0]["size"] = updates.MAX_ASSET_BYTES
        self.assertEqual(updates.latest_compatible_release([fixed, boundary])["version"], "0.4.14")
        boundary["assets"][0]["size"] -= 1
        self.assertEqual(updates.latest_compatible_release([fixed, boundary])["version"], "0.4.15")
        boundary["assets"][0]["digest"] = ""
        self.assertEqual(updates.latest_compatible_release([fixed, boundary])["version"], "0.4.14")

    def test_expected_github_feed_url_never_depends_on_untrusted_parameters(self):
        self.assertEqual(updates.RELEASES_API,
             "https://api.github.com/repos/Viber85/claw-metrics/releases?per_page=30")

    def test_transferred_repository_assets_are_accepted_but_old_owner_is_rejected(self):
        item = release(62)
        item['assets'][0]['browser_download_url'] = (
            'https://github.com/Viber85/claw-metrics/releases/download/'
            'v0.2.4-test.62/ClawMetrics-v0.2.4-test.62.zip')
        checked = updates.latest_compatible_release([item])
        self.assertEqual(checked['version'], '0.2.4-test.62')
        self.assertEqual(checked['asset_url'], item['assets'][0]['browser_download_url'])
        item['assets'][0]['browser_download_url'] = item['assets'][0]['browser_download_url'].replace('Viber85', 'ikorljan-droid')
        self.assertIsNone(updates.latest_compatible_release([item]))

    def test_ignores_other_project_and_unsafe_or_incomplete_archives(self):
        for candidate in [
            {"tag_name":"v0.2.4-test.60","assets":[{"name":"xx.zip"}]},
            release(60,url="https://github.com/other/thing/releases/download/t/xx.zip"),
            release(60,digest=""),
            release(60,draft=True),
            {**release(60),"assets":None},
            {**release(60),"tag_name":"v0.2.4-test.60-rc"},
        ]:
            self.assertIsNone(updates.latest_compatible_release([candidate]))

    def test_success_github_api_and_exact_digest(self):
        with tempfile.TemporaryDirectory() as d:
            package=Path(d)/"package.json"
            package.write_text('{"version":"0.2.4-test.40"}')
            write_manifest(package)
            data=json.dumps([release(39),release(41)]).encode()
            with patch.object(updates.urllib.request,"urlopen",return_value=io.BytesIO(data)) as fetch:
                info=updates.check_github_update(package)
            self.assertEqual(info["current"],"0.2.4-test.40")
            self.assertTrue(info["available"])
            self.assertEqual(info["latest"]["version"],"0.2.4-test.41")
            self.assertEqual(info["latest"]["sha256"],"a"*64)
            url=fetch.call_args.args[0]
            self.assertEqual(url.full_url,updates.RELEASES_API)
            self.assertEqual(fetch.call_args.kwargs["timeout"],10)

    def test_offline_or_old_git_hub_release_does_not_offer_update(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"package.json"
            path.write_text('{"version":"0.2.4-test.40"}')
            write_manifest(path)
            with patch.object(updates.urllib.request,"urlopen",
                return_value=io.BytesIO(json.dumps([release(39),release(40)]).encode())):
                self.assertFalse(updates.check_github_update(path)["available"])
            with patch.object(updates.urllib.request,"urlopen",side_effect=OSError("offline")):
                with self.assertRaisesRegex(RuntimeError,"Unable to reach GitHub"):
                    updates.check_github_update(path)

    def test_decky_feed_matches_python_network_feed(self):
        with tempfile.TemporaryDirectory() as d:
            package=Path(d)/"package.json"
            package.write_text('{"version":"0.2.4-test.42"}')
            write_manifest(package)
            raw=json.dumps([release(41),release(43)])
            checked=updates.validate_github_feed(package,raw)
            self.assertTrue(checked["available"])
            self.assertEqual(checked["latest"]["version"],"0.2.4-test.43")
            self.assertEqual(checked["latest"]["sha256"],"a"*64)
            self.assertFalse(updates.validate_github_feed(
                package,json.dumps([release(41)]))["available"])
            for bad in ('', '{invalid', '{}', "X"*(updates.MAX_RESPONSE+1)):
                with self.assertRaises(RuntimeError):
                    updates.validate_github_feed(package,bad)

    def test_dual_release_identity_selects_separate_exact_assets(self):
        legacy = release("v0.4.35", digest="sha256:" + "a"*64)
        branded = release("v0.4.35", digest="sha256:" + "b"*64, identity=updates.PLUGIN_NAME)
        feed = [{**legacy, "assets": branded["assets"] + legacy["assets"]}]
        # Pre-v35 update discovery uses the old exact prefix and checksum;
        # the two asset names are never aliases to the same manifest.
        self.assertEqual(updates.latest_compatible_release(feed)["install_name"], updates.LEGACY_PLUGIN_NAME)
        self.assertEqual(updates.latest_compatible_release(feed)["sha256"], "a"*64)
        self.assertEqual(updates.latest_compatible_release(feed, updates.PLUGIN_NAME)["sha256"], "b"*64)
        with tempfile.TemporaryDirectory() as d:
            package = Path(d)/"package.json"
            package.write_text('{"version":"0.4.34"}')
            write_manifest(package, updates.PLUGIN_NAME)
            result = updates.validate_github_feed(package,json.dumps(feed))
            self.assertEqual(result["current_identity"], updates.PLUGIN_NAME)
            self.assertTrue(result["available"])
            self.assertFalse(result["migration_required"])
            self.assertTrue(result["latest"]["asset_url"].endswith("BetterOverlay-v0.4.35.zip"))
            # A renamed installation may NOT fall back to a legacy asset.
            result = updates.validate_github_feed(package,json.dumps([legacy]))
            self.assertFalse(result["available"])
            self.assertIsNone(result["latest"])

    def test_legacy_same_version_rename_requires_manual_install_not_update(self):
        legacy = release("v0.4.35")
        branded = release("v0.4.35", identity=updates.PLUGIN_NAME)
        feed = [{**legacy, "assets": legacy["assets"] + branded["assets"]}]
        with tempfile.TemporaryDirectory() as d:
            package = Path(d)/"package.json"
            write_manifest(package)
            for version in ("0.4.34", "0.4.35"):
                package.write_text(json.dumps({"version": version}))
                result = updates.validate_github_feed(package,json.dumps(feed))
                self.assertEqual(result["current_identity"], updates.LEGACY_PLUGIN_NAME)
                self.assertTrue(result["migration_required"])
                self.assertFalse(result["available"])
                self.assertEqual(result["latest"]["install_name"], updates.PLUGIN_NAME)
                self.assertTrue(result["latest"]["asset_url"].endswith("BetterOverlay-v0.4.35.zip"))
            package.write_text('{"version":"0.4.36"}')
            result = updates.validate_github_feed(package,json.dumps(feed))
            self.assertFalse(result["migration_required"])
            self.assertFalse(result["available"])
            # Genuine legacy-only updates stay possible without changing the
            # installed name. Newer legacy-only versions never offer an older rename.
            result = updates.validate_github_feed(package,json.dumps(feed+[release("v0.4.37")]))
            self.assertFalse(result["migration_required"])
            self.assertTrue(result["available"])
            self.assertEqual(result["latest"]["install_name"], updates.LEGACY_PLUGIN_NAME)

    def test_rename_asset_validation_and_unknown_manifest_fail_closed(self):
        feed = [release("v0.4.35", identity=updates.PLUGIN_NAME)]
        with tempfile.TemporaryDirectory() as d:
            package = Path(d)/"package.json"
            package.write_text('{"version":"0.4.34"}')
            with self.assertRaisesRegex(RuntimeError,"installed plugin identity"):
                updates.validate_github_feed(package,json.dumps(feed))
            write_manifest(package, "Another Plugin")
            with self.assertRaisesRegex(RuntimeError,"identity is not supported"):
                updates.validate_github_feed(package,json.dumps(feed))
            write_manifest(package, updates.PLUGIN_NAME)
            for item in (release("v0.4.35", identity=updates.PLUGIN_NAME, digest=""),
                         release("v0.4.35", identity=updates.PLUGIN_NAME, url="https://bad.invalid/BetterOverlay-v0.4.35.zip")):
                result = updates.validate_github_feed(package,json.dumps([item]))
                self.assertFalse(result["available"])
                self.assertIsNone(result["latest"])

    def test_backend_installed_identity_is_local_but_optional_for_version(self):
        with tempfile.TemporaryDirectory() as d:
            package = Path(d)/"package.json"
            package.write_text('{"version":"0.4.35"}')
            with patch.object(main,"__file__",str(Path(d)/"main.py")):
                for name in (updates.PLUGIN_NAME, updates.LEGACY_PLUGIN_NAME):
                    write_manifest(package,name)
                    self.assertEqual(asyncio.run(main.Plugin().get_installed_version()),
                                     {"version":"0.4.35","identity":name})
                write_manifest(package, "unrelated")
                self.assertEqual(asyncio.run(main.Plugin().get_installed_version()),{"version":"0.4.35"})

    def test_backend_check_never_throws_python_exception_on_network_error(self):
        p=main.Plugin()
        with patch.object(updates,"check_github_update",
                          side_effect=OSError("certificates unavailable")):
            response=asyncio.run(p.check_updates())
        self.assertIs(response["ok"],False)
        self.assertIs(response["available"],False)
        self.assertIn("certificates unavailable",response["error"])
        self.assertEqual(response["source"],"Python HTTPS")
        self.assertIsNone(response["latest"])

    def test_backend_decky_feed_validation_reports_errors_without_exception(self):
        p=main.Plugin()
        bad=asyncio.run(p.validate_github_releases("<html>no release</html>"))
        self.assertIs(bad["ok"],False)
        self.assertIn("GitHub",bad["error"])
        self.assertEqual(bad["source"],"GitHub response")
        good=asyncio.run(p.validate_github_releases(json.dumps([release(41, identity=updates.PLUGIN_NAME)])))
        self.assertIs(good["ok"],True)
        self.assertEqual(good["latest"]["tag"],"v0.2.4-test.41")
        self.assertFalse(good["available"])

    def test_rejects_oversized_api_payloads_and_untrusted_release_body(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"package.json"
            path.write_text('{"version":"0.2.4-test.40"}')
            write_manifest(path)
            with patch.object(updates.urllib.request,"urlopen",
                return_value=io.BytesIO(b"x"*(updates.MAX_RESPONSE+5))):
                with self.assertRaisesRegex(RuntimeError,"prevelik"):
                    updates.check_github_update(path)
            item=release(41)
            item["body"]="X"*9000
            info=updates.latest_compatible_release([item])
            self.assertEqual(len(info["notes"]),5000)


if __name__=="__main__":
    unittest.main()
