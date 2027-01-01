"""Verify release ZIPs against the real, pinned Decky installer implementation.

This test is offline after the caller obtains the pinned source file. Only
selected upstream class methods execute in a disposable directory with mocked
loader/network/chown/time; it never installs a real plugin or contacts Decky.
"""
import argparse
import ast
import asyncio
import hashlib
import io
import json
import logging
import os
from pathlib import Path
import re
import shutil
import tempfile
from types import SimpleNamespace
import zipfile

UPSTREAM_COMMIT = "545d74165458e75274fc199b61c894d53d6ca62f"
UPSTREAM_SHA256 = "66405c5b5b9f2032ef04332880f87313fa181a1459346c7a67b6b71290f1564d"
UPSTREAM_METHODS = {
    "find_plugin_folder", "_is_plugin_installed", "_unzip_to_plugin_dir",
    "uninstall_plugin", "cleanup_plugin_settings", "_install",
}


class Settings:
    def __init__(self):
        self.data = {"pluginOrder": ["Claw Metrics"]}

    def getSetting(self, key, default=None):
        return self.data.get(key, default)

    def setSetting(self, key, value):
        self.data[key] = value


class Plugin:
    def __init__(self, name):
        self.name = name

    def get_display_name(self):
        return self.name

    async def stop(self, uninstall=False):
        pass


class Loader:
    def __init__(self):
        self.plugins = {}
        self.ws = SimpleNamespace(emit=self.emit)
        self.watcher = SimpleNamespace(disabled=False)
        self.events = []

    async def emit(self, *args):
        self.events.append(args)

    async def import_plugin(self, main_file, folder):
        name = json.loads(Path(main_file).with_name("plugin.json").read_text())["name"]
        self.plugins[name] = Plugin(name)


class Browser:
    def __init__(self, root):
        self.plugin_path = str(root)
        self.loader = Loader()
        self.plugins = self.loader.plugins
        self.settings = Settings()

    async def _download_remote_binaries_for_plugin_with_name(self, _):
        return True

    def set_plugin_dir_permissions(self, _):
        return True


async def sleep(_):
    pass


def load_upstream_methods(source):
    raw = source.read_bytes()
    assert hashlib.sha256(raw).hexdigest() == UPSTREAM_SHA256, "Unverified Decky installer source"
    upstream = ast.parse(raw)
    cls = next(node for node in upstream.body if isinstance(node, ast.ClassDef) and node.name == "PluginBrowser")
    methods = [node for node in cls.body if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name in UPSTREAM_METHODS]
    assert {node.name for node in methods} == UPSTREAM_METHODS
    scope = dict(path=os.path, listdir=os.listdir, sha256=hashlib.sha256,
                 BytesIO=io.BytesIO, ZipFile=zipfile.ZipFile, sub=re.sub,
                 rmtree=shutil.rmtree, json=json, sleep=sleep,
                 logger=logging.getLogger("decky-rename-fixture"))
    exec(compile(ast.fix_missing_locations(ast.Module(body=methods, type_ignores=[])),
                 f"Decky Loader {UPSTREAM_COMMIT}", "exec"), scope)
    for name in UPSTREAM_METHODS:
        setattr(Browser, name, scope[name])


def package_version(archive, expected_name):
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert json.loads(z.read("ClawMetrics/plugin.json"))["name"] == expected_name
        return json.loads(z.read("ClawMetrics/package.json"))["version"]


def digest(archive):
    return hashlib.sha256(archive.read_bytes()).hexdigest()


async def verify(legacy, branded):
    version = package_version(legacy, "Claw Metrics")
    assert package_version(branded, "BetterOverlay") == version
    with tempfile.TemporaryDirectory(prefix="bo-decky-migration-") as temporary:
        root = Path(temporary)
        installed = root / "homebrew/plugins"
        installed.mkdir(parents=True)
        user = root / "home/.config/ClawMetrics"
        user.mkdir(parents=True)
        persistent = {
            "settings.json": "saved-settings", "overlays/A.json": "saved-overlay",
            "templates/horizontal/X.json": "saved-template",
            "xess-framegen-games": "saved-xess", "framegen-games": "saved-fsr",
            "claw-metrics": "saved-launcher",
        }
        for name, value in persistent.items():
            target = user / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(value)
        launch_alias = root / "home/claw-metrics"
        launch_alias.symlink_to(user / "claw-metrics")
        old = installed / "ClawMetrics"
        old.mkdir()
        (old / "plugin.json").write_text('{"name":"Claw Metrics"}')
        (old / "main.py").write_text("# previous release fixture")
        (old / "package.json").write_text('{"version":"0.4.34"}')
        browser = Browser(installed)
        browser.plugins["Claw Metrics"] = Plugin("Claw Metrics")

        def assert_single(name):
            assert browser.find_plugin_folder(name) == "ClawMetrics"
            assert list(browser.plugins) == [name]
            assert list(installed.iterdir()) == [installed / "ClawMetrics"]
            assert browser.settings.getSetting("pluginOrder") == [name]
            assert json.loads((installed / "ClawMetrics/package.json").read_text())["version"] == version
            assert all((user / name).read_text() == value for name, value in persistent.items())
            assert launch_alias.is_symlink() and launch_alias.resolve() == user / "claw-metrics"

        # v34 updater uses the supplied old name and non-dev version. The
        # actual ZIP must match it or Decky asserts AFTER removing the plugin.
        await browser._install(legacy.as_uri(), "Claw Metrics", version, digest(legacy))
        assert_single("Claw Metrics")
        assert browser.find_plugin_folder("BetterOverlay") is None

        # User explicitly removes the legacy listing before the renamed URL
        # is opened in Developer Settings. The dev route parses manifest.name.
        await browser.uninstall_plugin("Claw Metrics")
        assert not list(installed.iterdir()) and not browser.plugins
        await browser._install(branded.as_uri(), branded.stem, "dev", digest(branded))
        assert_single("BetterOverlay")
        assert browser.find_plugin_folder("Claw Metrics") is None

        # The new updater supplies the new identity and exact digest for every
        # later non-dev update. Repeat the path with this candidate archive.
        await browser._install(branded.as_uri(), "BetterOverlay", version, digest(branded))
        assert_single("BetterOverlay")
        print("Pinned Decky installer: legacy update, explicit rename, branded reinstall, single identity, persistent user data unchanged")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("loader_source", type=Path, help=f"browser.py at Decky Loader {UPSTREAM_COMMIT}")
    parser.add_argument("legacy_zip", type=Path)
    parser.add_argument("branded_zip", type=Path)
    args = parser.parse_args()
    load_upstream_methods(args.loader_source)
    asyncio.run(verify(args.legacy_zip.resolve(), args.branded_zip.resolve()))


if __name__ == "__main__":
    main()
