"""Manual GitHub Releases update discovery for BetterOverlay and its legacy bridge.

The privileged plugin backend only reads release metadata. It never extracts or
installs ZIPs: installation is delegated to Decky Loader's own confirmation
and SHA-256-verifying installer. Releases use SemVer precedence and exact
official GitHub asset URLs.
"""
import json
import pathlib
import re
import urllib.error
import urllib.request

REPOSITORY = "Viber85/claw-metrics"
# Decky uses plugin.json.name as its install and RPC identity. The renamed and
# legacy archives are distinct builds, never aliases with a mismatched identity.
PLUGIN_NAME = "BetterOverlay"
LEGACY_PLUGIN_NAME = "Claw Metrics"
ASSET_PREFIXES = {PLUGIN_NAME: "BetterOverlay", LEGACY_PLUGIN_NAME: "ClawMetrics"}
RELEASES_API = "https://api.github.com/repos/" + REPOSITORY + "/releases?per_page=30"
VERSION_PATTERN = re.compile(
    r"v?(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)"
    r"(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?"
    r"(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?"
)
# This tag predates the current test line and already denotes an obsolete build.
HISTORICAL_TAG = "0.3.0"
SHA256_PATTERN = re.compile(r"^sha256:([a-fA-F0-9]{64})$")
MAX_RESPONSE = 2 * 1024 * 1024
MAX_ASSET_BYTES = 64 * 1024 * 1024  # Still bounded; official URL and SHA-256 remain mandatory.


def version_number(value):
    """Return a comparable SemVer key, ignoring build metadata."""
    if not isinstance(value, str) or len(value) > 64:
        return None
    match = VERSION_PATTERN.fullmatch(value)
    if match is None:
        return None
    major, minor, patch, prerelease = match.groups()
    identifiers = []
    for part in prerelease.split(".") if prerelease else ():
        if part.isdigit():
            if len(part) > 1 and part.startswith("0"):
                return None
            identifiers.append((0, int(part)))
        else:
            identifiers.append((1, part))
    return (int(major), int(minor), int(patch), prerelease is None, tuple(identifiers))


def installed_version(package_file):
    try:
        data = json.loads(pathlib.Path(package_file).read_text(encoding="utf-8"))
        value = data.get("version")
    except (OSError, ValueError, TypeError) as error:
        raise RuntimeError("Unable to read installed plugin version.") from error
    if version_number(value) is None:
        raise RuntimeError("Installed version has an unsupported format.")
    return value


def installed_plugin_identity(package_file):
    """Use the local installed manifest, never the display title or ZIP name."""
    try:
        data = json.loads(pathlib.Path(package_file).with_name("plugin.json").read_text(encoding="utf-8"))
        identity = data.get("name") if isinstance(data, dict) else None
    except (OSError, ValueError, TypeError) as error:
        raise RuntimeError("Unable to read installed plugin identity.") from error
    if not isinstance(identity, str) or identity not in ASSET_PREFIXES:
        raise RuntimeError("Installed plugin identity is not supported. Use Decky Settings to recover.")
    return identity


def latest_compatible_release(releases, install_name=LEGACY_PLUGIN_NAME):
    if not isinstance(install_name, str) or install_name not in ASSET_PREFIXES:
        raise RuntimeError("Unknown install identity.")
    prefix = ASSET_PREFIXES[install_name]
    best = None
    best_number = None
    if not isinstance(releases, list):
        raise RuntimeError("GitHub did not return a list of releases.")
    for release in releases:
        if not isinstance(release, dict) or release.get("draft"):
            continue
        tag = release.get("tag_name")
        number = version_number(tag)
        if number is None or (best_number is not None and number <= best_number):
            continue
        version = tag.removeprefix("v")
        if version == HISTORICAL_TAG:
            continue
        file_name = f"{prefix}-{tag}.zip"
        expected_url = (
            f"https://github.com/{REPOSITORY}/releases/download/"
            f"{tag}/{file_name}"
        )
        assets = release.get("assets")
        if not isinstance(assets, list):
            continue
        for asset in assets:
            if not isinstance(asset, dict):
                continue
            match = SHA256_PATTERN.fullmatch(str(asset.get("digest", "")))
            size = asset.get("size")
            if (asset.get("name") == file_name
                    and asset.get("browser_download_url") == expected_url
                    and match and type(size) is int and 100_000 < size < MAX_ASSET_BYTES):
                body = release.get("body")
                notes = body.strip()[:5000] if isinstance(body, str) else ""
                best = {
                    "version": version,
                    "tag": tag,
                    "notes": notes or "Novo izdanje BetterOverlaya.",
                    "asset_url": expected_url,
                    "sha256": match.group(1).lower(),
                    "release_url": f"https://github.com/{REPOSITORY}/releases/tag/{tag}",
                    "install_name": install_name,
                }
                best_number = number
                break
    return best


def validate_github_feed(package_file, raw):
    """Validate release JSON received by the Decky Loader HTTPS client.

    Do not trust the frontend with release links: only canonical GitHub assets
    and real release SHA-256 hashes may reach the update confirmation screen.
    """
    current = installed_version(package_file)
    if not isinstance(raw, str) or len(raw.encode("utf-8")) > MAX_RESPONSE:
        raise RuntimeError("Invalid or oversized GitHub response.")
    try:
        releases = json.loads(raw)
    except ValueError as error:
        raise RuntimeError("GitHub returned invalid release data.") from error
    identity = installed_plugin_identity(package_file)
    candidate = latest_compatible_release(releases, identity)
    # The compatibility package is the safe entry point for older updaters.
    # It may see a same-version branded release: that is an explicit manual
    # migration, not an update. Decky's non-dev installer would uninstall by
    # the caller's name, then assert plugin.json has that SAME name.
    migration = None
    if identity == LEGACY_PLUGIN_NAME:
        migration = latest_compatible_release(releases, PLUGIN_NAME)
        if migration and version_number(migration["version"]) < version_number(current):
            migration = None
        if migration and candidate and version_number(migration["version"]) < version_number(candidate["version"]):
            # Keep a newer, valid legacy package updatable if no matching
            # branded release has been published for that version yet.
            migration = None
    return {
        "current": current,
        "current_identity": identity,
        "migration_required": bool(migration),
        "available": not migration and bool(candidate and version_number(candidate["version"]) > version_number(current)),
        "latest": migration or candidate,
    }


def describe_error(error):
    """User-safe diagnostic returned as RPC data, never a Python exception."""
    if isinstance(error, urllib.error.HTTPError):
        code = error.code
        if code in (403, 429):
            return f"GitHub rate limit reached (HTTP {code}). Try again later."
        return f"GitHub API returned HTTP {code}."
    message = str(error).strip() or "Unknown error"
    if isinstance(error, urllib.error.URLError):
        reason = getattr(error, "reason", None)
        message = str(reason or error)
    # Avoid exposing arbitrary paths, URLs or entire HTTP responses in QAM.
    return type(error).__name__ + ": " + message[:260]


def check_github_update(package_file):
    request = urllib.request.Request(
        RELEASES_API,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "BetterOverlay-UpdateCheck/1.0",
            "X-GitHub-Api-Version": "2022-11-28",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            raw = response.read(MAX_RESPONSE + 1)
            if len(raw) > MAX_RESPONSE:
                raise RuntimeError("GitHub odgovor je prevelik.")
    except (urllib.error.URLError, OSError, TimeoutError) as error:
        raise RuntimeError("Unable to reach GitHub. Check network access or authentication.") from error
    return validate_github_feed(package_file, raw.decode("utf-8"))
