"""Claw Metrics — isolated MangoHud profile writer and read-only sensor sampler.
No TDP writes; Panel de Control retains control of the device.
"""
import asyncio
import json
import os
import pathlib
import tempfile
import shlex
import copy
import base64
import gzip
import hashlib
import re
import shutil
import stat
import subprocess
import time
import secrets
import errno
from contextlib import contextmanager
# The optional GitHub updater is loaded only when requested. A missing updater
# must NEVER prevent Decky from loading Metrics, Layout or Colors & Font.

ORDER = ["fps", "frametime", "cpu", "gpu", "ram", "vram", "battery", "tdp", "draw", "time"]
COLORS = {
    "text": "F0F2F5",        # numeric metrics, clock and DRAW text
    "separator": "777C87",   # independent of VRAM
    "fps_label": "30E5A0",
    "fps_value": "30E5A0",
    "cpu": "37C9EF",
    "gpu": "8BDA62",
    "ram": "B077DF",
    "vram": "D76AB8",
    "battery": "30E5A0",
    "graph": "30E5A0",
    "time": "F0F2F5",  # native Clock token
    "draw": "F0F2F5",  # native DRAW text
    "tdp": "FFBD69",  # TDP limit readback
}

METRICS = {
    "fps_ms": True, "graph": True,
    "fps_average": False, "fps_low1": False,
    "fps_game": False, "fps_generated": False, "fps_output": False, "framegen_graph": False, "ram_game": False, "ram_swap": False,
    "cpu_temp": True, "cpu_mhz": True, "cpu_power": True,
    "gpu_temp": True, "gpu_junction_temp": False, "gpu_core_clock": True,
    "gpu_mem_clock": False, "gpu_mem_temp": False, "gpu_power": True,
    "gpu_fan": False, "gpu_voltage": False,
    "battery_icon": False, "battery_time": True,
}
TOKEN_SLOTS = ["fps.label","fps.value","fps.ms","cpu.label","cpu.load","cpu.temp","cpu.clock","cpu.power","gpu.label","gpu.load","gpu.temp","gpu.clock","gpu.power","gpu.junction","gpu.fan","gpu.voltage","ram.label","ram.value","vram.label","vram.value","vram.temp","vram.clock","battery.label","battery.value","battery.time","battery.power","time.value","tdp.value","fps.average","fps.low1","ram.game","ram.swap","tdp.label","fps.game","fps.generated","fps.output"]
FONT_WEIGHTS = ("inherit", "light", "regular", "semibold", "bold")
FONT_FAMILIES = ("barlow", "anybody", "georama", "archivo", "tomorrow", "victormono", "quantico", "baijamjuree", "sciencegothic", "chakrapetch", "kanit", "redhatdisplay", "atkinsonhyperlegiblenext", "urbanist")
def native_font_variant(family, italic):
    # V0.4.38 used variants 1..18. Append the new cuts without renumbering
    # either old normal or old italic atlas IDs.
    index = FONT_FAMILIES.index(family) + 1
    italic = bool(italic and index != 1)
    return index + (9 if italic else 0) if index <= 9 else index + (14 if italic else 9)

FONT_DIGITS = {name: str(index) for index, name in enumerate(FONT_WEIGHTS)}


def normalize_token_weights(payload):
    out = {}
    if isinstance(payload, dict):
        for key in TOKEN_SLOTS:
            if payload.get(key) in FONT_WEIGHTS[1:]:
                out[key] = payload[key]
    return out


def normalize_token_colors(payload):
    out = {}
    if isinstance(payload, dict):
        for key in TOKEN_SLOTS:
            color = payload.get(key)
            if isinstance(color, str):
                val = color.lstrip("#").upper()
                if re.fullmatch("[0-9A-F]{6}", val):
                    out[key] = val
    return out


STYLE_LAYOUT_RANGES = {
    "fontsize": (12, 28), "fps_scale": (100, 200), "opacity": (0, 100), "rounding": (0, 1000),
    "padding_x": (0, 24), "padding_y": (0, 24),
    "offset_x": (-1920, 1920), "offset_y": (-1200, 1200),
    "element_gap": (0, 20), "table_gap": (0, 12), "group_gap_x": (0, 60),
    "inner_gap": (0, 16), "graph_width": (80, 200),
    "separator_height": (50, 150), "separator_thickness": (1, 20),
    "separator_length": (0, 1000), "separator_rounding": (0, 10), "separator_opacity": (0, 100),
    "vertical_value_gap": (0, 16), "vertical_category_gap": (0, 20),
    "vertical_graph_width": (0, 420),
    "vertical_graph_height": (16, 120),
    "vertical_width": (0, 420),  # 0 means MangoHud native automatic width
}
SEPARATOR_ORIENTATIONS = ("auto", "horizontal", "vertical", "off")
STYLE_LAYOUT_FLAGS = ("sans", "inline_metrics", "center_horizontal")
HUD_POSITIONS = ("top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right", "center-left", "center-right")
HUD_ORIENTATIONS = ("horizontal", "vertical")
GRAPH_STYLES = ("line", "area", "bars", "dual", "smooth", "dual_layer")
VERTICAL_GRAPH_STYLES = GRAPH_STYLES


def normalize_custom_labels(payload):
    result = {}
    if not isinstance(payload, dict):
        return result
    for key in ORDER:
        value = payload.get(key)
        if not isinstance(value, str):
            continue
        # Safe single-line labels for both MangoHud config and text output.
        label = re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f=,]", " ", value)).strip()[:24]
        if label:
            result[key] = label
    return result


STYLE_SLOTS = tuple(str(i) for i in range(1, 13))


def normalize_style_names(payload):
    """Optional friendly labels; safe to preserve old unnamed styles."""
    out = {}
    if isinstance(payload, dict):
        for slot in STYLE_SLOTS:
            name = payload.get(slot)
            if isinstance(name, str):
                value = re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f=,]", " ", name)).strip()[:24]
                if value:
                    out[slot] = value
    return out


def normalize_style_presets(payload):
    out = {}
    if not isinstance(payload, dict):
        return out
    for key in STYLE_SLOTS:
        item = payload.get(key)
        if not isinstance(item, dict):
            continue
        stored_colors = normalize_color_overrides(item.get("colors"))
        # Old presets used text_color for both Clock and DRAW.
        for key_name in ("time", "draw"):
            if key_name not in stored_colors:
                stored_colors[key_name] = stored_colors.get("text", COLORS["text"])
        preset = {
            "colors": {**COLORS, **stored_colors},
            "font_weight": item.get("font_weight") if item.get("font_weight") in FONT_WEIGHTS[1:] else "regular",
            "font_family": item.get("font_family") if item.get("font_family") in FONT_FAMILIES else "barlow",
            "font_italic": item.get("font_italic") is True and item.get("font_family") in FONT_FAMILIES[1:],
            "fps_bold": item.get("fps_bold") if type(item.get("fps_bold")) is bool else True,
            "token_weights": normalize_token_weights(item.get("token_weights")),
            "token_colors": normalize_token_colors(item.get("token_colors")),
        }
        if type(item.get("unit_superscript")) is bool:
            preset["unit_superscript"] = item["unit_superscript"]
        preset["modular_enabled"] = False
        if item.get("modular_layout") is not None:
            from claw_modular import validate_layout
            try:
                preset["modular_layout"] = validate_layout(item["modular_layout"])
                preset["modular_enabled"] = item.get("modular_enabled") is True
            except ValueError:
                pass
        if isinstance(item.get("background"), dict):
            preset["background"] = normalize_background(item["background"])
        if item.get("version") in (2, 3):
            preset["version"] = item["version"]
        # New styles carry per-group visibility and per-sensor toggles. Reject
        # unknown IDs or non-boolean values (including numeric 0/1). Old styles
        # lacked these fields and MUST remain appearance-only until re-saved.
        if isinstance(item.get("groups"), dict):
            preset["groups"] = {
                metric: item["groups"][metric] for metric in ORDER
                if type(item["groups"].get(metric)) is bool
            }
        if isinstance(item.get("metrics"), dict):
            preset["metrics"] = {
                metric: item["metrics"][metric] for metric in METRICS
                if type(item["metrics"].get(metric)) is bool
            }
        # Legacy presets lacked layout fields; do NOT reset layout on load.
        for field, (lo, hi) in STYLE_LAYOUT_RANGES.items():
            value = item.get(field)
            if type(value) is int:
                preset[field] = min(hi, max(lo, value))
                if field == "vertical_width" and 0 < preset[field] < 160:
                    preset[field] = 160
                if field == "vertical_graph_width" and 0 < preset[field] < 80:
                    preset[field] = 80
        for field in STYLE_LAYOUT_FLAGS:
            if type(item.get(field)) is bool:
                preset[field] = item[field]
        if item.get("hud_orientation") in HUD_ORIENTATIONS:
            preset["hud_orientation"] = item["hud_orientation"]
        if item.get("separator_orientation") in SEPARATOR_ORIENTATIONS:
            preset["separator_orientation"] = item["separator_orientation"]
        if item.get("hud_position") in HUD_POSITIONS:
            preset["hud_position"] = item["hud_position"]
        elif preset.get("center_horizontal") is True:
            preset["hud_position"] = "top-center"
        if "hud_position" in preset:
            preset["center_horizontal"] = preset["hud_position"] in ("top-center", "bottom-center")
        if item.get("graph_style") in GRAPH_STYLES:
            preset["graph_style"] = item["graph_style"]
        if item.get("vertical_graph_style") in VERTICAL_GRAPH_STYLES:
            preset["vertical_graph_style"] = item["vertical_graph_style"]
        elif preset.get("hud_orientation") == "vertical" and "graph_style" in preset:
            # Existing vertical styles use their old graph selection.
            preset["vertical_graph_style"] = preset["graph_style"]
        out[key] = preset
    return out


def normalize_color_overrides(payload):
    out = {}
    if isinstance(payload, dict):
        for key, value in payload.items():
            if key in COLORS and isinstance(value, str):
                candidate = value.lstrip("#").upper()
                if re.fullmatch("[0-9A-F]{6}", candidate):
                    out[key] = candidate
    return out


BACKGROUND_DEFAULT = {
    "mode": "solid", "color": "161820", "angle": 0,
    "outline_enabled": False, "outline_color": "6B7E99", "outline_width": 1, "outline_opacity": 100,
    "center_x": 50, "center_y": 50, "radius": 70,
    "stops": [{"position": 0, "color": "101A2C"}, {"position": 100, "color": "30204D"}],
}

def normalize_background(value):
    out = copy.deepcopy(BACKGROUND_DEFAULT)
    if not isinstance(value, dict):
        return out
    if value.get("mode") in ("solid", "linear", "radial"):
        out["mode"] = value["mode"]
    color = value.get("color")
    if isinstance(color, str) and re.fullmatch(r"#?[0-9A-Fa-f]{6}", color):
        out["color"] = color.lstrip("#").upper()
    if type(value.get("outline_enabled")) is bool:
        out["outline_enabled"] = value["outline_enabled"]
    color = value.get("outline_color")
    if isinstance(color, str) and re.fullmatch(r"#?[0-9A-Fa-f]{6}", color):
        out["outline_color"] = color.lstrip("#").upper()
    for key, low, high in (("outline_width", 1, 6), ("outline_opacity", 0, 100), ("angle", 0, 360), ("center_x", 0, 100),
                           ("center_y", 0, 100), ("radius", 1, 200)):
        if type(value.get(key)) is int:
            out[key] = min(high, max(low, value[key]))
    stops = []
    if isinstance(value.get("stops"), list):
        for stop in value["stops"][:8]:
            if not isinstance(stop, dict):
                continue
            color = stop.get("color")
            position = stop.get("position")
            if (type(position) is int and isinstance(color, str)
                    and re.fullmatch(r"#?[0-9A-Fa-f]{6}", color)):
                stops.append({"position": min(100, max(0, position)), "color": color.lstrip("#").upper()})
    if len(stops) >= 2:
        out["stops"] = sorted(stops, key=lambda item: item["position"])
    return out

DEFAULTS = {
    "modular_enabled": False, "modular_layout": None, "renderer_mode": "native",
    "background": BACKGROUND_DEFAULT,
    "enabled": True, "fontsize": 18, "fps_scale": 100, "center_horizontal": False,
    "hud_position": "top-left", "hud_orientation": "horizontal", "vertical_width": 0,
    "vertical_value_gap": 8, "vertical_category_gap": 6, "vertical_graph_width": 0, "vertical_graph_height": 44, "opacity": 80,
    "fps": True, "frametime": True, "cpu": True, "gpu": True,
    "ram": True, "vram": True, "battery": True, "draw": True,
    "power": True, "time": True, "tdp": False,
    "sans": True, "rounding": 10, "offset_x": 8, "offset_y": 0, "padding_y": 0,
    # Native MangoHud 0.8.1 hard-codes these; retain the desired values
    # until a separately validated compatible renderer is installed.
    "padding_x": 5, "element_gap": 8, "table_gap": 4, "graph_width": 150,
    "separator_height": 100, "separator_thickness": 2,
    "separator_orientation": "auto", "separator_length": 0, "separator_rounding": 0, "separator_opacity": 100,
    "group_gap_x": 0, "inner_gap": 4, "inline_metrics": True, "fps_bold": True, "graph_style": "line", "unit_superscript": False,
    "vertical_graph_style": "smooth",
    "colors": COLORS,
    "font_weight": "regular", "font_family": "barlow", "font_italic": False,
    "token_weights": {}, "token_colors": {}, "style_presets": {},
    "active_style": None, "custom_labels": {}, "style_names": {},
    "order": ORDER, "metrics": METRICS,
}
# The service is normally executed as root: use the invoking desktop user instead.
def user_home():
    explicit = os.getenv("DECKY_USER_HOME")
    if explicit and pathlib.Path(explicit).is_absolute():
        return pathlib.Path(explicit)
    for name in ("DECKY_USER", "SUDO_USER"):
        value = os.getenv(name, "")
        if value and value != "root":
            import pwd
            try:
                return pathlib.Path(pwd.getpwnam(value).pw_dir)
            except KeyError:
                pass
    for path in ("/home/gamer", "/home/deck", "/home/user"):
        if pathlib.Path(path).is_dir():
            return pathlib.Path(path)
    return pathlib.Path.home()

BASE = user_home() / ".config" / "ClawMetrics"
CONFIG = BASE / "settings.json"
HUD = BASE / "MangoHud.conf"

def experimental_library():
    return pathlib.Path(__file__).resolve().parent / "native64" / "libMangoHud.so"


def vulkan32_library():
    return pathlib.Path(__file__).resolve().parent / "native32" / "libMangoHud.so"


def opengl_library():
    return pathlib.Path(__file__).resolve().parent / "native64" / "libMangoHud_opengl.so"


def opengl_shim():
    return pathlib.Path(__file__).resolve().parent / "native64" / "libMangoHud_shim.so"


def opengl_renderer_available():
    return (opengl_library().is_file() and opengl_library().stat().st_size > 100_000
            and opengl_shim().is_file() and opengl_shim().stat().st_size > 10_000)


def experimental_manifest():
    return BASE / "vk_layers" / "ClawMetrics.x86_64.json"


def user_vulkan_manifest():
    # Vulkan Loader's standard user explicit-layer location. The manifest is
    # discoverable but NOT enabled unless VK_INSTANCE_LAYERS requests it.
    return user_home() / ".local/share/vulkan/explicit_layer.d/ClawMetrics.test3.x86_64.json"


EXPERIMENTAL_LAYER_NAME = "VK_LAYER_CLAW_METRICS_overlay_x86_64"


def native_hud_path():
    return BASE / "MangoHud-experimental.conf"


def native_framegen_hud_path():
    return BASE / "MangoHud-framegen.conf"


def native_renderer_available():
    binary = experimental_library()
    # Only expose the native option when the installer actually contains
    # the experimental library. This is an opt-in test, not a system override.
    return binary.is_file() and binary.stat().st_size > 100_000


def install_native_manifest():
    if not native_renderer_available():
        return
    # Use a unique explicit-layer name. Reusing the standard MangoHud name
    # clashes with SteamOS/Proton's already registered implicit layer.
    content = {"file_format_version": "1.2.1", "layer": {
        "name": EXPERIMENTAL_LAYER_NAME,
        "type": "GLOBAL", "api_version": "1.3.0",
        "library_path": str(experimental_library()),
        "library_arch": "64",
        "implementation_version": "1",
        "description": "Claw Metrics experimental Vulkan 64-bit HUD",
        "functions": {"vkGetInstanceProcAddr": "overlay_GetInstanceProcAddr",
                      "vkGetDeviceProcAddr": "overlay_GetDeviceProcAddr"},
    }}
    private_manifest = experimental_manifest()
    private_manifest.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
    manifest_text = json.dumps(content, indent=2) + "\n"
    write_if_changed(private_manifest, manifest_text)
    manifest32 = private_manifest.with_name("ClawMetrics.x86.json")
    public32 = user_vulkan_manifest().with_name("ClawMetrics.test3.x86.json")
    library32 = vulkan32_library()
    if library32.is_file() and library32.stat().st_size > 100_000:
        layer32 = {**content["layer"], "library_path": str(library32), "library_arch": "32",
                   "description": "Claw Metrics Vulkan 32-bit HUD"}
        manifest32_text = json.dumps({**content, "layer": layer32}, indent=2) + "\n"
        write_if_changed(manifest32, manifest32_text)
    else:
        manifest32_text = None
        manifest32.unlink(missing_ok=True)

    # A discoverable user explicit layer is inert until requested by name.
    # Create any missing XDG directories as the desktop user, not root:
    # Decky's privileged backend must not leave root-owned user directories.
    public_manifest = user_vulkan_manifest()
    try:
        home = user_home()
        owner = home.stat()
        for directory in (home / ".local", home / ".local/share",
                          home / ".local/share/vulkan", public_manifest.parent):
            if not directory.exists():
                directory.mkdir(mode=0o755)
                if os.geteuid() == 0 and owner.st_uid != 0:
                    os.chown(directory, owner.st_uid, owner.st_gid)
        write_if_changed(public_manifest, manifest_text)
        if manifest32_text:
            write_if_changed(public32, manifest32_text)
        else:
            public32.unlink(missing_ok=True)
        if os.geteuid() == 0 and owner.st_uid != 0:
            for manifest in (public_manifest, public32) if manifest32_text else (public_manifest,):
                current_owner = manifest.stat()
                if (current_owner.st_uid, current_owner.st_gid) != (owner.st_uid, owner.st_gid):
                    os.chown(manifest, owner.st_uid, owner.st_gid)
    except OSError as error:
        # This fallback is optional. A permission issue must never prevent
        # the QAM plugin or the private manifest from working.
        print("Claw Metrics: user Vulkan manifest unavailable:", error)


def short_launcher_path():
    # Stable across Decky updates; do not depend on the game's PATH.
    return BASE / "claw-metrics"


def home_launcher_path():
    return user_home() / "claw-metrics"


def home_launcher_ready():
    try:
        path = home_launcher_path()
        return (path.is_symlink() and os.readlink(path) == str(short_launcher_path())
                and short_launcher_ready())
    except OSError:
        return False


def install_home_launcher():
    # Atomic, create-only alias: never replace a user's existing file or link.
    try:
        home_launcher_path().symlink_to(short_launcher_path())
    except FileExistsError:
        pass
    except OSError as error:
        print("Claw Metrics: home launcher unavailable:", error)


def short_launch_option():
    if home_launcher_ready():
        return '~/claw-metrics %command%'
    return shlex.quote(str(short_launcher_path())) + ' %command%' if short_launcher_ready() else ''


LEGACY_FRAMEGEN_APP_ID = "1903340"
FRAMEGEN_EXIT_POLL_SECONDS = 2
FRAMEGEN_AUTO_RETRY_DELAYS = (0, 3, 5, 10, 20)
EXTERNAL_FG_POLL_SECONDS = 6
EXTERNAL_FG_FRESH_SECONDS = 20


def framegen_flag():
    return BASE / "framegen-clair-obscur.enabled"


def framegen_helper():
    root = pathlib.Path(__file__).resolve().parent
    packaged = root / "py_modules" / "framegen_setup.py"
    return packaged if packaged.is_file() else root / "framegen_setup.py"


def framegen_adapter():
    return pathlib.Path(__file__).resolve().parent / "framegen" / "amd_fidelityfx_framegeneration_dx12.dll"


def framegen_registry():
    return BASE / "framegen-games"


def read_framegen_registry():
    try:
        records = framegen_registry().read_text().splitlines()
    except FileNotFoundError:
        return {}
    return {key: json.loads(value) for key, value in (record.split(":", 1) for record in records)}


def write_framegen_registry(games):
    write_atomic(framegen_registry(), "".join(f"{key}:{json.dumps(folder)}\n" for key, folder in games.items()))


def xess_framegen_registry():
    return BASE / "xess-framegen-games"


def read_xess_framegen_registry():
    try:
        records=xess_framegen_registry().read_text().splitlines()
    except FileNotFoundError:
        return {}
    return {key:json.loads(value) for key,value in (record.split(":",1) for record in records)}


def write_xess_framegen_registry(games):
    write_atomic(xess_framegen_registry(),"".join(f"{key}:{json.dumps(folder)}\n" for key,folder in games.items()))


def framegen_command(action, appid=None, path=None, module=None):
    import pwd
    home = user_home()
    user_options = {}
    if os.geteuid() == 0:
        user = pwd.getpwuid(home.stat().st_uid)
        if user.pw_uid == 0:
            raise ValueError("Decky could not identify the Steam desktop user.")
        user_options = {"user": user.pw_uid, "group": user.pw_gid,
                        "extra_groups": os.getgrouplist(user.pw_name, user.pw_gid)}
    command = ["/usr/bin/python3", "-I", str(framegen_helper()), action, str(home), str(framegen_adapter())]
    if appid:
        command.append("--appid=" + appid)
    if path:
        command.append("--path=" + path)
    if module:
        command.append("--module=" + module)
    result = subprocess.run(
        command,
        cwd="/", env={"PATH": "/usr/bin:/bin", "LC_ALL": "C.UTF-8"},
        capture_output=True, text=True, check=True, timeout=15, **user_options)
    return json.loads(result.stdout)


def short_launcher_script():
    """One launch command for Vulkan and optional 64-bit OpenGL injection."""
    return (
        "#!/bin/sh\n"
        "# Generated by Claw Metrics. Do not edit; QAM will regenerate this file.\n"
        "# Fail open if Decky upgraded or removed the native renderer assets.\n"
        "if [ ! -r " + shlex.quote(str(experimental_library()))
        + " ] || [ ! -r " + shlex.quote(str(experimental_manifest()))
        + " ] || [ ! -r " + shlex.quote(str(native_hud_path())) + " ]; then\n"
        '    echo "Claw Metrics: missing renderer assets; launching game without custom HUD" >&2\n'
        '    exec "$@"\n'
        "fi\n"
        "export VK_ADD_LAYER_PATH=" + shlex.quote(str(experimental_manifest().parent)) + "\n"
        "export VK_INSTANCE_LAYERS=" + shlex.quote(EXPERIMENTAL_LAYER_NAME) + "\n"
        "export DISABLE_MANGOHUD=1\n"
        'if [ -z "${CLAW_FRAMEGEN_FILE-}" ] || [ -z "${MANGOHUD_CONFIGFILE-}" ]; then\n'
        '    export MANGOHUD_CONFIGFILE=' + shlex.quote(str(native_hud_path())) + '\n'
        'fi\n'
        # Keep the existing Vulkan path intact if an older ZIP lacks OpenGL.
        # The upstream shim loads its adjacent OpenGL library only when an
        # OpenGL entry point is used. Keep the stock implicit Vulkan layer off.
        "if [ -r " + shlex.quote(str(opengl_library())) + " ] && [ -r "
        + shlex.quote(str(opengl_shim())) + " ]; then\n"
        "    export MANGOHUD_OPENGL_LIBS=" + shlex.quote(str(opengl_library())) + "\n"
        "    case :${LD_PRELOAD-}: in\n"
        "        *:" + shlex.quote(str(opengl_shim())) + ":*) ;;\n"
        "        *) LD_PRELOAD=\"${LD_PRELOAD:+$LD_PRELOAD:}\""
        + shlex.quote(str(opengl_shim())) + "; export LD_PRELOAD ;;\n"
        "    esac\n"
        "fi\n"
        'for claw_appid in "${SteamAppId-}" "${STEAM_COMPAT_APP_ID-}" "${SteamGameId-}"; do\n'
        '    case "$claw_appid" in ""|*[!0-9-]*) continue ;; esac\n'
        '    if grep -q -- "^$claw_appid:" ' + shlex.quote(str(framegen_registry())) + ' 2>/dev/null || grep -q -- "^$claw_appid:" ' + shlex.quote(str(xess_framegen_registry())) + ' 2>/dev/null; then\n'
        '        CLAW_FRAMEGEN=1; break\n'
        '    fi\n'
        '    if [ "$claw_appid" = ' + LEGACY_FRAMEGEN_APP_ID + ' ] && [ -f '
        + shlex.quote(str(framegen_flag())) + ' ]; then CLAW_FRAMEGEN=1; break; fi\n'
        'done\n'
        'if [ "${CLAW_FRAMEGEN-}" = 1 ] && [ -z "${CLAW_FRAMEGEN_FILE-}" ]; then\n'
        '    original_umask=$(umask)\n'
        '    umask 077\n'
        '    cache=${XDG_CACHE_HOME:-"$HOME/.cache"}/claw-framegen\n'
        '    relay=\n'
        '    xess_relay=\n'
        '    xess_diag=\n'
        '    if mkdir -p "$cache"; then relay=$(mktemp "$cache/frames.XXXXXXXX"); xess_relay=$(mktemp "$cache/xess.XXXXXXXX"); fi\n'
        '    if [ -n "$xess_relay" ]; then if (set -C; : > "$xess_relay.diag") 2>/dev/null; then xess_diag="$xess_relay.diag"; truncate -s 96 "$xess_diag" || { rm -f "$xess_diag"; xess_diag=; }; fi; fi\n'
        '    umask "$original_umask"\n'
        '    [ -n "${relay-}" ] || { rm -f "$xess_relay" "$xess_diag"; exec "$@"; }\n'
        "    trap 'rm -f \"$relay\" \"$xess_relay\" \"$xess_diag\"' EXIT\n"
        '    truncate -s 6160 "$relay" || { rm -f "$relay" "$xess_relay" "$xess_diag"; exec "$@"; }\n'
        '    export CLAW_FRAMEGEN_FILE="$relay"\n'
        '    if [ -n "${xess_relay-}" ] && truncate -s 6160 "$xess_relay"; then export CLAW_XESS_FILE="$xess_relay"; fi\n'
        '    if [ -r ' + shlex.quote(str(native_framegen_hud_path())) + ' ]; then\n'
        '        export MANGOHUD_CONFIGFILE=' + shlex.quote(str(native_framegen_hud_path())) + '\n'
        '    fi\n'
        '    "$@"\n'
        '    exit $?\n'
        'fi\n'
        'exec "$@"\n'
    )


def install_short_launcher():
    """Install only alongside the optional experimental Vulkan renderer."""
    if not native_renderer_available():
        return
    if short_launcher_ready():
        install_home_launcher()
        return
    # Publish a fully executable file atomically, without a 0644 race window.
    write_atomic(short_launcher_path(), short_launcher_script(), mode=0o755)
    install_home_launcher()


def short_launcher_ready():
    try:
        path = short_launcher_path()
        return (native_renderer_available() and path.is_file()
                and bool(path.stat().st_mode & 0o111)
                and experimental_manifest().is_file()
                and native_hud_path().is_file()
                and path.read_text(encoding="utf-8") == short_launcher_script())
    except (OSError, UnicodeError):
        return False


# TDP monitoring is read-only. Never invoke ryzenadj with write flags.
STAPM_LIMIT_RE = re.compile(r"(?im)^\s*\|?\s*STAPM LIMIT\s*\|\s*([0-9]+(?:\.[0-9]+)?)")
TDP_MIN_W, TDP_MAX_W = 3, 100


def tdp_path():
    return BASE / "tdp.txt"


def resolve_ryzenadj(plugin_roots=None):
    """Locate the actual Panel de Control binary without invoking write commands.

    Decky installs it in 'Panel de Control/bin/ryzenadj' (spaces included).
    Other Decky installations mount homebrew either under /homebrew or HOME.
    """
    roots = plugin_roots if plugin_roots is not None else [
        pathlib.Path(__file__).resolve().parent.parent,
        pathlib.Path("/homebrew/plugins"),
        user_home() / "homebrew" / "plugins",
        pathlib.Path("/home/deck/homebrew/plugins"),
        pathlib.Path("/home/gamer/homebrew/plugins"),
    ]
    candidates = [shutil.which("ryzenadj")]
    for root in roots:
        for plugin in ("Panel de Control", "panel-de-control", "Panel-de-Control",
                       "panel_de_control"):
            candidates.append(str(root / plugin / "bin" / "ryzenadj"))
    for name in candidates:
        if name:
            path = pathlib.Path(name)
            if path.is_file() and os.access(path, os.X_OK):
                return str(path)
    return None


def panel_settings_roots():
    """Known Decky settings roots; never scan arbitrary files or game directories."""
    configured = os.environ.get("DECKY_PLUGIN_SETTINGS_DIR", "")
    roots = []
    if configured and pathlib.Path(configured).is_absolute():
        roots.append(pathlib.Path(configured).parent)
    roots.extend([
        pathlib.Path("/homebrew/settings"),
        user_home() / "homebrew/settings",
        pathlib.Path("/home/deck/homebrew/settings"),
        pathlib.Path("/home/gamer/homebrew/settings"),
    ])
    return list(dict.fromkeys(roots))


def read_panel_setpoint(roots=None, appid=None, context_known=False):
    """Read only the PDC PL1 setpoint for the active game, not a claimed HW limit."""
    locations = roots if roots is not None else panel_settings_roots()
    for directory in locations:
        for name in ("Panel de Control", "panel-de-control", "Panel-de-Control",
                     "panel_de_control"):
            plugin = pathlib.Path(directory) / name
            profiles_path = plugin / "tdp_profiles.json"
            try:
                if not profiles_path.is_file() or profiles_path.stat().st_size > 262144:
                    continue
                profiles = json.loads(profiles_path.read_text(encoding="utf-8"))
                state_path = plugin / "state.json"
                if state_path.is_file() and state_path.stat().st_size <= 262144:
                    state = json.loads(state_path.read_text(encoding="utf-8"))
                    if isinstance(state, dict) and state.get("tdp_control_enabled") is False:
                        return None, "PDC: TDP control disabled"
                if not isinstance(profiles, dict):
                    continue
                global_profile = profiles.get("global")
                if not isinstance(global_profile, dict):
                    continue
                games = profiles.get("games", {})
                if not isinstance(games, dict):
                    games = {}
                if not context_known:
                    if any(isinstance(p, dict) and not p.get("follow_global")
                           for p in games.values()):
                        return None, "PDC: separate game profiles; waiting for active game"
                    selected, scope = global_profile, "global"
                elif appid is not None:
                    if not isinstance(appid, str) or not (0 < len(appid) <= 160):
                        return None, "PDC: invalid game identity"
                    ownership_path = plugin / "power_ownership.json"
                    if ownership_path.is_file() and ownership_path.stat().st_size <= 262144:
                        ownership = json.loads(ownership_path.read_text(encoding="utf-8"))
                        if isinstance(ownership, dict):
                            owners = ownership.get("games", {})
                            owner = owners.get(appid, {}) if isinstance(owners, dict) else {}
                            if isinstance(owner, dict) and owner.get("owner") == "steam":
                                return None, "PDC: Steam controls TDP for this game"
                    game_profile = games.get(appid)
                    if isinstance(game_profile, dict) and not game_profile.get("follow_global"):
                        selected, scope = game_profile, "active game profile"
                    else:
                        selected, scope = global_profile, "global profile for active game"
                else:
                    selected, scope = global_profile, "global (no running game)"
                watts = valid_tdp_w(selected.get("pl1", selected.get("watts")))
                if watts is None:
                    return None, "PDC: selected profile has no valid PL1"
                if selected.get("auto_tdp") is True:
                    return None, "PDC: active Auto TDP profile (variable limit)"
                return watts, (f"Panel de Control · {scope} · configured "
                               "(not hardware-verified)")
            except (OSError, ValueError, TypeError, AttributeError):
                continue
    return None, "Unavailable"


def valid_tdp_w(value):
    try:
        watts = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not (TDP_MIN_W <= watts <= TDP_MAX_W):
        return None
    return round(watts)


def read_tdp_limit(root=pathlib.Path("/sys/class/firmware-attributes"),
                   binary=None, runner=None, panel_roots=None,
                   appid=None, context_known=False):
    """Return (readback in watts, source). No cached/setpoint guesses.

    On official SteamOS prefer the same RyzenAdj STAPM readback used by
    Panel de Control. Some newer kernels deny this read; MSI firmware PL1
    is a strictly read-only secondary source if available. The saved PDC
    setpoint is the last fallback and is explicitly tagged unverified.
    """
    executable = resolve_ryzenadj() if binary is None else binary
    if executable:
        try:
            invoke = runner or subprocess.run
            env = dict(os.environ)
            env["LD_LIBRARY_PATH"] = ""
            result = invoke([executable, "-i"], capture_output=True,
                            text=True, timeout=2, env=env)
            # PDC also accepts a valid parsed STAPM row even when RyzenAdj
            # reports a non-zero exit code for an unrelated system probe.
            match = STAPM_LIMIT_RE.search(result.stdout or "")
            watts = valid_tdp_w(match.group(1)) if match else None
            if watts is not None:
                return watts, "RyzenAdj STAPM"
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
    try:
        for attr in sorted(root.glob(
                "msi-wmi-platform*/attributes/ppt_pl1_spl/current_value")):
            watts = valid_tdp_w(attr.read_text(encoding="utf-8").strip())
            if watts is not None:
                return watts, "MSI firmware PL1"
    except (OSError, ValueError):
        pass
    # Intended setpoint remains useful when modern SteamOS blocks HW readback.
    # Do not silently claim it was applied, especially with game overrides.
    return read_panel_setpoint(panel_roots, appid=appid, context_known=context_known)



def tdp_source_diagnostics(firmware_root=pathlib.Path("/sys/class/firmware-attributes"),
                           plugin_roots=None, settings_roots=None, runner=None,
                           appid=None, context_known=False):
    """On-demand read-only TDP source report; never include stored game IDs."""
    notes = []
    nodes = sorted(firmware_root.glob(
        "msi-wmi-platform*/attributes/ppt_pl1_spl/current_value"))
    if not nodes:
        notes.append("MSI firmware PL1: sensor path not found")
    for node in nodes[:3]:
        try:
            watts = valid_tdp_w(node.read_text(encoding="utf-8").strip())
            notes.append("MSI firmware PL1: " +
                         (f"{watts}W" if watts is not None else "unreadable"))
        except OSError as error:
            notes.append("MSI firmware PL1: " + type(error).__name__)
    binary = resolve_ryzenadj(plugin_roots)
    if not binary:
        notes.append("RyzenAdj: executable not found")
    else:
        try:
            env = dict(os.environ)
            env["LD_LIBRARY_PATH"] = ""
            proc = (runner or subprocess.run)([binary, "-i"], capture_output=True,
                                              text=True, timeout=3, env=env)
            match = STAPM_LIMIT_RE.search(proc.stdout or "")
            watts = valid_tdp_w(match.group(1)) if match else None
            reading = f"{watts}W" if watts is not None else "STAPM not readable"
            notes.append(f"RyzenAdj: {reading}, exit code {proc.returncode}")
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            notes.append("RyzenAdj: " + type(error).__name__)
    locations = settings_roots if settings_roots is not None else panel_settings_roots()
    for directory in locations:
        for name in ("Panel de Control", "panel-de-control", "Panel-de-Control",
                     "panel_de_control"):
            plugin = pathlib.Path(directory) / name
            profile_path = plugin / "tdp_profiles.json"
            if not profile_path.is_file():
                continue
            try:
                if profile_path.stat().st_size > 262144:
                    notes.append("PDC: profile data too large")
                    continue
                profiles = json.loads(profile_path.read_text(encoding="utf-8"))
                if not isinstance(profiles, dict):
                    notes.append("PDC: invalid profile format")
                    continue
                global_profile = profiles.get("global")
                if not isinstance(global_profile, dict):
                    notes.append("PDC: missing global profile")
                    continue
                glob = valid_tdp_w(global_profile.get(
                    "pl1", global_profile.get("watts")))
                games = profiles.get("games", {})
                overrides = 0
                if isinstance(games, dict):
                    for game in games.values():
                        if isinstance(game, dict) and not game.get("follow_global"):
                            if (valid_tdp_w(game.get("pl1", game.get("watts"))) != glob
                                    or game.get("auto_tdp") is True):
                                overrides += 1
                enabled = "unknown"
                state_path = plugin / "state.json"
                if state_path.is_file() and state_path.stat().st_size <= 262144:
                    state = json.loads(state_path.read_text(encoding="utf-8"))
                    if isinstance(state, dict):
                        value = state.get("tdp_control_enabled")
                        if isinstance(value, bool):
                            enabled = "yes" if value else "no"
                _, reason = read_panel_setpoint([directory], appid=appid,
                                                 context_known=context_known)
                notes.append(
                    f"PDC: global {glob if glob is not None else '--'}W, "
                    f"control enabled {enabled}, game overrides "
                    f"{overrides}, Auto TDP global "
                    f"{'yes' if global_profile.get('auto_tdp') else 'no'}; "
                    f"fallback: {reason}")
                return " | ".join(notes)
            except (OSError, ValueError, TypeError) as error:
                notes.append("PDC: error " + type(error).__name__)
                return " | ".join(notes)
    notes.append("PDC: no tdp_profiles.json in Decky settings")
    return " | ".join(notes)


def tdp_text(settings, watts):
    label = normalize_custom_labels(settings.get("custom_labels", {})).get("tdp", "TDP")
    return label + (" --" if watts is None else f" {watts}W")


def draw_text(settings):
    reading = battery_draw()
    label = normalize_custom_labels(settings.get("custom_labels", {})).get("draw", "DRAW")
    return label + reading[len("DRAW"):] if reading.startswith("DRAW ") else reading


def draw_path():
    return BASE / "draw.txt"

def battery_draw(root=pathlib.Path('/sys/class/power_supply')):
    try:
        for battery in sorted(root.glob('*')):
            if (battery / 'type').read_text().strip() != 'Battery':
                continue
            # Charging power is not total device consumption.
            if (battery / 'status').read_text().strip() != 'Discharging':
                return 'DRAW --'
            power = battery / 'power_now'
            watts = (abs(int(power.read_text())) / 1_000_000 if power.is_file()
                     else abs(int((battery / 'current_now').read_text()) *
                              int((battery / 'voltage_now').read_text())) / 1_000_000_000_000)
            return f'DRAW {watts:.1f}W'
    except (OSError, ValueError):
        pass
    return 'DRAW --'


def normalize(payload):
    d = copy.deepcopy(DEFAULTS)
    if not isinstance(payload, dict):
        return d
    d["background"] = normalize_background(payload.get("background"))
    if payload.get("modular_layout") is not None:
        from claw_modular import validate_layout
        d["modular_layout"] = validate_layout(payload["modular_layout"])

    for key, default in DEFAULTS.items():
        v = payload.get(key)
        if type(default) is bool and type(v) is bool:
            d[key] = v
    for key, (low, high) in STYLE_LAYOUT_RANGES.items():
        v = payload.get(key)
        if type(v) is int:
            d[key] = min(high, max(low, v))
    if 0 < d["vertical_width"] < 160:
        d["vertical_width"] = 160
    if 0 < d["vertical_graph_width"] < 80:
        d["vertical_graph_width"] = 80
    if not d["modular_layout"]:
        d["modular_enabled"] = False
    if payload.get("renderer_mode") == "advanced" and d["modular_enabled"]:
        d["renderer_mode"] = "advanced"
    # Existing settings do not contain orientation: keep the old horizontal HUD.
    if payload.get("hud_orientation") in HUD_ORIENTATIONS:
        d["hud_orientation"] = payload["hud_orientation"]
    if payload.get("separator_orientation") in SEPARATOR_ORIENTATIONS:
        d["separator_orientation"] = payload["separator_orientation"]
    # Migrate old center_horizontal profiles while making a new anchor authoritative.
    if payload.get("hud_position") in HUD_POSITIONS:
        d["hud_position"] = payload["hud_position"]
    elif d["center_horizontal"]:
        d["hud_position"] = "top-center"
    d["center_horizontal"] = d["hud_position"] in ("top-center", "bottom-center")
    if payload.get("graph_style") in GRAPH_STYLES:
        d["graph_style"] = payload["graph_style"]
    if payload.get("vertical_graph_style") in VERTICAL_GRAPH_STYLES:
        d["vertical_graph_style"] = payload["vertical_graph_style"]
    elif ("vertical_graph_style" not in payload
          and payload.get("hud_orientation") == "vertical"
          and payload.get("graph_style") in GRAPH_STYLES):
        # Backward compatibility: preserve legacy vertical style choices.
        d["vertical_graph_style"] = payload["graph_style"]
    # Preserve the old top-margin preference when upgrading to explicit X/Y.
    if "offset_y" not in payload and type(payload.get("margin")) is int:
        d["offset_y"] = min(1200, max(-1200, payload["margin"]))
    # Migrate v0.1 sensor-power toggle without changing existing preferences.
    if "metrics" not in payload and payload.get("power") is False:
        d["metrics"]["cpu_power"] = False
        d["metrics"]["gpu_power"] = False
    if payload.get("font_weight") in ("light", "regular", "semibold", "bold"):
        d["font_weight"] = payload["font_weight"]
    if payload.get("font_family") in FONT_FAMILIES:
        d["font_family"] = payload["font_family"]
    if d["font_family"] == "barlow":
        d["font_italic"] = False
    if isinstance(payload.get("colors"), dict):
        for key, value in payload["colors"].items():
            if key in COLORS and isinstance(value, str):
                candidate = value.lstrip("#").upper()
                if re.fullmatch(r"[0-9A-F]{6}", candidate):
                    d["colors"][key] = candidate
        # Old saved settings had no independent Clock / DRAW colors.
        for label in ("time", "draw"):
            if label not in payload["colors"]:
                d["colors"][label] = d["colors"]["text"]
    d["custom_labels"] = normalize_custom_labels(payload.get("custom_labels"))
    d["token_weights"] = normalize_token_weights(payload.get("token_weights"))
    d["token_colors"] = normalize_token_colors(payload.get("token_colors"))
    d["style_presets"] = normalize_style_presets(payload.get("style_presets"))
    d["style_names"] = normalize_style_names(payload.get("style_names"))
    active_slot = payload.get("active_style")
    if active_slot in d["style_presets"]:
        d["active_style"] = active_slot
    if isinstance(payload.get("metrics"), dict):
        for key, v in payload["metrics"].items():
            if key in METRICS and type(v) is bool:
                d["metrics"][key] = v
    if isinstance(payload.get("order"), list):
        seen = []
        for key in payload["order"]:
            if isinstance(key, str) and key in ORDER and key not in seen:
                seen.append(key)
        # Put newly introduced TDP immediately before DRAW on upgrades.
        if "tdp" not in seen:
            i = seen.index("draw") if "draw" in seen else len(seen)
            seen.insert(i, "tdp")
        d["order"] = seen + [key for key in ORDER if key not in seen]
    return d

FONT_SHA256 = "507e0aff243abd8cb440c7ed9927d9d554dafddaf8d4526ca9ed2b145f20f699"

def font_path():
    return BASE / "ClawSans.ttf"

# These public OFL fonts are packaged into assets/fonts/ by GitHub Actions.
# No network access is required on the MSI Claw after installation.
# The hashes identify immutable official Google Fonts revision binaries.
BARLOW_BLOBS = {
    "light": ("Light", "f7e0277904b0d7e560d5b178e0ad680d9a096cfd"),
    "regular": ("Regular", "473604976bc07e69c0a8e6dca63e159fac54f5fe"),
    "semibold": ("SemiBold", "082c76327d21d663948c8ccd2271fa527bd0c145"),
    "bold": ("Bold", "ee04b09e31e98d2509354d7003797ec6540e796f"),
}


def bundled_font_path(weight):
    return pathlib.Path(__file__).resolve().parent / "assets" / "fonts" / (
        "BarlowSemiCondensed-" + BARLOW_BLOBS[weight][0] + ".ttf")


def condensed_font_path(weight):
    return BASE / ("BarlowSemiCondensed-" + BARLOW_BLOBS[weight][0] + ".ttf")


def valid_git_font(blob, expected):
    return (len(blob) > 20000
            and blob[:4] in (bytes([0, 1, 0, 0]), b"OTTO")
            and hashlib.sha1(b"blob " + str(len(blob)).encode()
                             + bytes([0]) + blob).hexdigest() == expected)


def install_condensed_fonts():
    """Install validated packaged fonts without any network access."""
    for weight, (_, git_sha) in BARLOW_BLOBS.items():
        src = bundled_font_path(weight)
        dest = condensed_font_path(weight)
        try:
            if dest.is_file() and valid_git_font(dest.read_bytes(), git_sha):
                continue
            if not src.is_file():
                raise FileNotFoundError("Missing bundled font asset: " + src.name)
            blob = src.read_bytes()
            if not valid_git_font(blob, git_sha):
                raise ValueError("Bundled font checksum mismatch: " + src.name)
            write_atomic(dest, blob)
        except (OSError, ValueError) as error:
            print("Claw Metrics: bundled font " + weight + " unavailable: " + str(error))


def condensed_fonts_ready():
    return all(condensed_font_path(w).is_file() and
               valid_git_font(condensed_font_path(w).read_bytes(), sha)
               for w, (_, sha) in BARLOW_BLOBS.items())


def sans_font(weight="regular"):
    if weight not in BARLOW_BLOBS:
        weight = "regular"
    path = condensed_font_path(weight)
    if path.is_file() and valid_git_font(path.read_bytes(), BARLOW_BLOBS[weight][1]):
        return str(path)
    return str(font_path())


def selected_font_paths(family, italic=False):
    """Install only the selected family/style; validate every packaged face.
    Do not load arbitrary paths from settings, and do not synthesize italics.
    """
    if family not in FONT_FAMILIES[1:]:
        return None
    style = "italic" if italic else "normal"
    root = pathlib.Path(__file__).resolve().parent / "assets" / "fonts" / "selected"
    try:
        manifest = json.loads((root / "manifest.json").read_text())
        faces = manifest["families"][family]["faces"][style]
        result = {}
        for weight in FONT_WEIGHTS[1:]:
            name = family + "-" + style + "-" + weight + ".ttf"
            info = faces[weight]
            if info["file"] != name or not re.fullmatch(r"[a-f0-9]{64}", info["sha256"]):
                raise ValueError("Invalid selected font manifest")
            source = root / name
            dest = BASE / ("ClawFont-" + name)
            def valid(blob):
                return blob[:4] in (bytes([0,1,0,0]), b"OTTO") and hashlib.sha256(blob).hexdigest() == info["sha256"]
            if not dest.is_file() or not valid(dest.read_bytes()) or dest.stat().st_mode & 0o777 != 0o644:
                data = source.read_bytes()
                if not valid(data): raise ValueError("Selected font checksum mismatch: " + name)
                write_atomic(dest, data)
            result[weight] = str(dest)
        return result
    except (OSError, ValueError, KeyError, TypeError) as error:
        print("Claw Metrics: selected font unavailable: " + str(error))
        return None


def install_font():
    # Ship a licensed font; host /usr font paths can differ inside a game runtime.
    asset = pathlib.Path(__file__).resolve().parent / "assets" / "ClawSans.ttf.gz.b64"
    data = gzip.decompress(base64.b64decode(asset.read_bytes(), validate=False))
    if hashlib.sha256(data).hexdigest() != FONT_SHA256:
        raise ValueError("Claw Sans font asset failed checksum verification")
    write_atomic(font_path(), data)

def write_atomic(path, content, mode=0o644):
    BASE.mkdir(parents=True, exist_ok=True)
    BASE.chmod(0o755)
    fd, temporary = tempfile.mkstemp(dir=str(BASE), prefix=".tmp-")
    try:
        binary = isinstance(content, bytes)
        with os.fdopen(fd, "wb" if binary else "w", **({} if binary else {"encoding": "utf-8"})) as file:
            file.write(content)
            # Set final permissions before the atomic rename.
            os.fchmod(file.fileno(), mode)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def write_if_changed(path, content):
    expected = content.encode("utf-8")
    try:
        info = path.lstat()
        if (stat.S_ISREG(info.st_mode) and stat.S_IMODE(info.st_mode) == 0o644
                and info.st_size == len(expected)):
            with path.open("rb") as existing:
                if existing.read(len(expected) + 1) == expected:
                    return
    except OSError:
        pass
    write_atomic(path, content)



# The folder library is separate from the renderer. Keep the settings.json
# style fields as a compatibility/recovery mirror for old installations.
OVERLAY_FILE_LIMIT = 1024 * 1024
TEMPLATE_BYTE_LIMIT = 16 * 1024 * 1024
TEMPLATE_FILE_LIMIT = 128
TEMPLATE_ATTEMPT_LIMIT = 512
TEMPLATE_DIRECTORY_LIMIT = 4096
TEMPLATE_ERROR_LIMIT = 32
SAVED_STYLE_KEY = "claw_metrics_saved_style"
_DIRECTORY_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC


class LibraryPathError(ValueError):
    """Safe, path-free diagnostics for an unavailable library directory."""


def library_owner(home):
    # Decky runs as root, but this library belongs to the desktop user.
    if os.geteuid() != 0:
        return os.geteuid(), os.getegid()
    import pwd
    for variable in ("DECKY_USER", "SUDO_USER"):
        username = os.environ.get(variable, "")
        if username and username != "root":
            try:
                account = pwd.getpwnam(username)
                return account.pw_uid, account.pw_gid
            except KeyError:
                pass
    info = home.stat()
    return info.st_uid, info.st_gid


def library_base(base, home, uid):
    """Resolve the configured desktop home, never the library path itself.

    Bazzite and other immutable Linux systems commonly expose /home as an
    alias for /var/home. Only the exact configured desktop home prefix can
    resolve such an alias; .config and all child directories stay no-follow.
    """
    if base != home / ".config" / "ClawMetrics":
        # No verified desktop home prefix: retain strict no-follow behavior.
        return base, None, None
    try:
        home_info = home.stat()
        resolved = home.resolve(strict=True)
    except RuntimeError as error:
        raise LibraryPathError("desktop home alias is invalid") from error
    if not stat.S_ISDIR(home_info.st_mode) or home_info.st_uid != uid:
        raise LibraryPathError("desktop home has unexpected owner or is not a directory")
    if os.geteuid() == 0 and resolved != home:
        # The privileged Decky backend may follow a system-managed home alias,
        # not a user-controlled symlink to a different location. Confirm its
        # target is the home directory registered to the desktop account.
        import pwd
        try:
            registered = pathlib.Path(pwd.getpwuid(uid).pw_dir).resolve(strict=True)
        except (KeyError, OSError, RuntimeError) as error:
            raise LibraryPathError("desktop home alias cannot be verified") from error
        if registered != resolved:
            raise LibraryPathError("desktop home alias does not match the desktop account")
        component = pathlib.Path("/")
        for name in home.parts[1:]:
            parent = component
            component /= name
            info = component.lstat()
            if stat.S_ISLNK(info.st_mode):
                parent_info = parent.stat()
                if info.st_uid != 0 or parent_info.st_uid != 0 or parent_info.st_mode & 0o022:
                    raise LibraryPathError("desktop home alias is not system-managed")
    return resolved / ".config" / "ClawMetrics", resolved, home_info


def library_folder_reason(error):
    # Do not expose absolute paths (including refused symlink targets) or raw
    # filesystem error messages to the gallery. These reasons are sufficient
    # to distinguish an inaccessible home, unsafe link and owner/permission.
    if isinstance(error, LibraryPathError):
        return str(error)
    if isinstance(error, PermissionError):
        return "permission denied or unexpected folder owner"
    if isinstance(error, OSError):
        return {
            errno.ENOENT: "desktop home or folder is missing",
            errno.ELOOP: "folder symlink is not allowed",
            errno.ENOTDIR: "folder is not a directory or is a symlink",
            errno.EROFS: "filesystem is read-only",
            errno.ENOSPC: "filesystem is full",
        }.get(error.errno, "filesystem error")
    return "invalid folder path"


@contextmanager
def library_directory(*parts):
    """Open known directories with no symlink traversal below the desktop home.

    Existing settings directories may be root-owned; the new library trees
    themselves must be writable by the desktop user for drag-and-drop copies.
    """
    home = user_home().absolute()
    uid, gid = library_owner(home)
    base, resolved_home, home_info = library_base(BASE.absolute(), home, uid)
    fd = os.open("/", _DIRECTORY_FLAGS)
    try:
        # Open each canonical ancestor separately; never follow a redirected
        # .config, ClawMetrics, overlays or templates directory in a root service.
        for index, name in enumerate((*base.parts[1:], *parts)):
            if not name or name in (".", "..") or "/" in name:
                raise ValueError("Invalid library directory")
            is_library = index >= len(base.parts) - 1
            owned_parent = base.parts[:index+2]
            # In normal operation this is the user's .config/ClawMetrics.
            # Only take ownership of our new directories (not shared ancestors).
            created = False
            try:
                child = os.open(name, _DIRECTORY_FLAGS, dir_fd=fd)
            except FileNotFoundError:
                if resolved_home is not None and index < len(resolved_home.parts) - 1:
                    raise LibraryPathError("desktop home disappeared during access")
                try:
                    os.mkdir(name, mode=0o755, dir_fd=fd)
                    created = True
                except FileExistsError:
                    pass  # Concurrent refresh can create the same folder.
                child = os.open(name, _DIRECTORY_FLAGS, dir_fd=fd)
            try:
                info = os.fstat(child)
                # Pin the previously verified existing home before opening
                # any library children (including against alias retargeting).
                if resolved_home is not None and pathlib.Path(*owned_parent) == resolved_home:
                    if (info.st_uid, info.st_dev, info.st_ino) != (uid, home_info.st_dev, home_info.st_ino):
                        raise LibraryPathError("desktop home changed during access")
                if is_library and info.st_uid not in (uid, os.geteuid()):
                    raise PermissionError("Library directory has unexpected owner")
                if os.geteuid() == 0 and (is_library or
                        (created and pathlib.Path(*owned_parent) in (base, base.parent))):
                    if info.st_uid != uid or info.st_gid != gid:
                        os.fchown(child, uid, gid)
                if (is_library or created) and info.st_mode & 0o700 != 0o700:
                    # Owner can add/remove JSON files; preserve existing
                    # group/other privacy rather than making it world writable.
                    os.fchmod(child, stat.S_IMODE(info.st_mode) | 0o700)
            except BaseException:
                os.close(child)
                raise
            os.close(fd)
            fd = child
        yield fd, uid, gid
    finally:
        os.close(fd)


def read_library_json(fd, name, uid, limit=OVERLAY_FILE_LIMIT):
    """Read only a bounded, ordinary JSON file through a pinned directory FD."""
    descriptor = os.open(name, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW | os.O_CLOEXEC, dir_fd=fd)
    try:
        info = os.fstat(descriptor)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise ValueError("Choose a regular JSON file")
        if info.st_uid != uid and not info.st_mode & stat.S_IROTH:
            raise PermissionError("JSON file is not readable by the desktop user")
        if info.st_size > limit:
            raise ValueError("JSON file exceeds the size limit")
        with os.fdopen(descriptor, "rb") as source:
            descriptor = -1
            blob = source.read(limit + 1)
        if len(blob) > limit:
            raise ValueError("JSON file exceeds the size limit")
        return blob
    finally:
        if descriptor >= 0:
            os.close(descriptor)


def write_library_json(fd, name, blob, uid, gid, *, replace=True):
    """Atomic replacement within the opened directory; never writes through links."""
    temporary = ".claw-tmp-" + secrets.token_hex(16)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_CLOEXEC, 0o600, dir_fd=fd)
    try:
        with os.fdopen(descriptor, "wb") as target:
            descriptor = -1
            target.write(blob)
            target.flush()
            if os.geteuid() == 0:
                os.fchown(target.fileno(), uid, gid)
            os.fchmod(target.fileno(), 0o644)
            os.fsync(target.fileno())
        if replace:
            os.replace(temporary, name, src_dir_fd=fd, dst_dir_fd=fd)
        else:
            # The migration path must never clobber a file copied into the
            # slot between our missing-file check and the write.
            os.link(temporary, name, src_dir_fd=fd, dst_dir_fd=fd, follow_symlinks=False)
    finally:
        if descriptor >= 0:
            os.close(descriptor)
        try:
            os.unlink(temporary, dir_fd=fd)
        except FileNotFoundError:
            pass


def saved_style_filename(slot):
    if slot not in STYLE_SLOTS:
        raise ValueError("Invalid style slot")
    return "overlay-%02d.json" % int(slot)


def saved_style_blob(slot, preset, name):
    """Portable design + nonlossy legacy style information in one JSON file.

    A modular file can also be opened through the current Import JSON picker;
    the extra metadata is ignored by claw_design. Old appearance-only styles
    have no standalone layout; their complete normalized preset is retained.
    """
    from claw_design import export_design
    fields = copy.deepcopy(preset)
    layout = fields.pop("modular_layout", None)
    metadata = {"version": 1, "slot": slot, "name": name, "preset": fields}
    if layout is not None:
        record = export_design(preset, layout)
        record[SAVED_STYLE_KEY] = metadata
    else:
        record = {"schema": "claw-saved-style", "version": 1, SAVED_STYLE_KEY: metadata}
    blob = (json.dumps(record, ensure_ascii=True, separators=(",", ":"), sort_keys=True) + "\n").encode("utf-8")
    if len(blob) > OVERLAY_FILE_LIMIT:
        raise ValueError("Saved overlay exceeds 1 MiB")
    return blob


def parse_saved_style(slot, blob):
    from claw_design import appearance, validate_design
    try:
        value = json.loads(blob.decode("utf-8"))
        if not isinstance(value, dict):
            raise ValueError("Expected saved overlay")
        metadata = value.get(SAVED_STYLE_KEY)
        legacy = value.get("schema") == "claw-saved-style"
        if legacy:
            if type(value.get("version")) is not int or value["version"] != 1:
                raise ValueError("Unsupported saved style version")
            design = None
        else:
            design = validate_design(value)
        if metadata is not None:
            if (not isinstance(metadata, dict) or type(metadata.get("version")) is not int
                    or metadata["version"] != 1 or metadata.get("slot") not in STYLE_SLOTS
                    or not isinstance(metadata.get("preset"), dict)
                    or (metadata.get("name") is not None and not isinstance(metadata["name"], str))):
                raise ValueError("Invalid saved style metadata")
            # Slot in the destination filename is authoritative; a backup may
            # be restored to another free slot by renaming the JSON.
            payload = {k: v for k, v in metadata["preset"].items() if k != "modular_layout"}
            if design is not None:
                payload["modular_layout"] = design["layout"]
                # Top-level portable appearance is authoritative for changed
                # fields; do not expand default-valued missing legacy fields.
                original = appearance(payload)
                for key, value in design["appearance"].items():
                    if original.get(key) != value:
                        payload[key] = value
            name = metadata.get("name")
        elif design is not None:
            # Also accept an exported overlay as a new saved style when copied
            # to an overlay-NN.json filename.
            payload = {**design["appearance"], "modular_layout": design["layout"], "modular_enabled": True, "version": 3}
            name = design["layout"]["root"]["name"]
        else:
            raise ValueError("Missing saved style metadata")
        preset = normalize_style_presets({slot: payload})[slot]
        if design is not None and "modular_layout" not in preset:
            raise ValueError("Invalid saved layout")
        return preset, normalize_style_names({slot: name}).get(slot)
    except (RecursionError, TypeError, KeyError, AttributeError, OverflowError) as error:
        raise ValueError("Malformed saved overlay") from error


def overlay_style_state(settings, slot):
    return settings["style_presets"].get(slot), settings["style_names"].get(slot)


def use_saved_overlay_files(settings):
    """Migrate old slots and restore file-backed styles.

    Missing files recover from settings.json rather than losing a user's
    existing overlays. Corrupt/conflicting files remain untouched for recovery.
    """
    data = copy.deepcopy(settings)
    try:
        with library_directory("overlays") as (fd, uid, gid):
            for slot in STYLE_SLOTS:
                filename = saved_style_filename(slot)
                before = overlay_style_state(data, slot)
                try:
                    blob = read_library_json(fd, filename, uid)
                except FileNotFoundError:
                    if before[0] is not None:
                        try:
                            write_library_json(fd, filename, saved_style_blob(slot, *before), uid, gid, replace=False)
                        except (OSError, ValueError) as error:
                            print("Claw Metrics: saved style migration failed for " + filename + ": " + str(error))
                    continue
                except (OSError, ValueError) as error:
                    print("Claw Metrics: saved style retained in settings for " + filename + ": " + str(error))
                    continue
                try:
                    preset, name = parse_saved_style(slot, blob)
                except (OSError, ValueError) as error:
                    print("Claw Metrics: saved style retained in settings for " + filename + ": " + str(error))
                    continue
                if before[0] is not None and before != (preset, name):
                    # An older plugin or an external backup may have changed
                    # one copy independently. Retain the former mirror as a
                    # portable recovery file before accepting the folder copy.
                    try:
                        recovery = saved_style_blob(slot, *before)
                        suffix = hashlib.sha256(recovery).hexdigest()[:16]
                        recovery_name = ".recovery-" + filename[:-5] + "-" + suffix + ".json"
                        try:
                            write_library_json(fd, recovery_name, recovery, uid, gid, replace=False)
                        except FileExistsError:
                            if read_library_json(fd, recovery_name, uid) != recovery:
                                raise ValueError("Cannot verify saved style recovery file")
                    except (OSError, ValueError) as error:
                        print("Claw Metrics: conflicting style retained in settings for " + filename + ": " + str(error))
                        continue
                data["style_presets"][slot] = preset
                if name is None:
                    data["style_names"].pop(slot, None)
                else:
                    data["style_names"][slot] = name
    except (OSError, ValueError) as error:
        print("Claw Metrics: overlay folder unavailable; keeping settings mirror: " + library_folder_reason(error))
        return settings
    if data["active_style"] not in data["style_presets"]:
        data["active_style"] = None
    return data


def write_settings_and_overlay_files(current, data, before_mirror=None):
    """Update changed slots and the compatibility settings mirror together.

    Stop rather than overwrite a corrupt or separately-edited library file.
    If the compatibility save fails, restore the original style files; normal
    renderer-only settings updates never rewrite the style library.
    """
    changed = [slot for slot in STYLE_SLOTS if overlay_style_state(current, slot) != overlay_style_state(data, slot)]
    settings_blob = json.dumps(data, indent=2) + "\n"
    if not changed:
        if before_mirror:
            before_mirror()
        write_if_changed(CONFIG, settings_blob)
        return
    with library_directory("overlays") as (fd, uid, gid):
        planned = []
        for slot in changed:
            name = saved_style_filename(slot)
            old = overlay_style_state(current, slot)
            new = overlay_style_state(data, slot)
            try:
                existing = read_library_json(fd, name, uid)
            except FileNotFoundError:
                existing = None
            if existing is not None:
                # A file changed since the UI read its settings: do not
                # silently overwrite the user's own edited/restored design.
                if parse_saved_style(slot, existing) != old:
                    raise ValueError("Saved overlay " + name + " changed outside the editor. Reload the plugin before saving.")
            updated = saved_style_blob(slot, *new) if new[0] is not None else None
            planned.append((name, existing, updated))
        written = []
        try:
            for name, existing, updated in planned:
                if updated == existing:
                    continue
                if updated is None:
                    os.unlink(name, dir_fd=fd)
                else:
                    write_library_json(fd, name, updated, uid, gid, replace=existing is not None)
                written.append((name, existing))
            if before_mirror:
                before_mirror()
            write_if_changed(CONFIG, settings_blob)
        except BaseException:
            for name, existing in reversed(written):
                try:
                    if existing is None:
                        os.unlink(name, dir_fd=fd)
                    else:
                        write_library_json(fd, name, existing, uid, gid)
                except OSError as error:
                    print("Claw Metrics: saved style rollback failed for " + name + ": " + str(error))
            raise


def create_template_directories():
    for category in HUD_ORIENTATIONS:
        try:
            with library_directory("templates", category):
                pass
        except (OSError, ValueError) as error:
            print("Claw Metrics: template directory unavailable: " + library_folder_reason(error))


def scan_overlay_templates():
    """Only registered orientation folders are scanned; never apply designs."""
    from claw_design import load_design
    result = {"horizontal": [], "vertical": [], "errors": []}
    remaining = TEMPLATE_BYTE_LIMIT

    def clean_name(value, maximum=80):
        return re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f]", " ", value)).strip()[:maximum]

    def error(message):
        if len(result["errors"]) < TEMPLATE_ERROR_LIMIT:
            result["errors"].append(message[:180])

    for category in HUD_ORIENTATIONS:
        try:
            with library_directory("templates", category) as (fd, uid, _):
                names = []
                with os.scandir(fd) as entries:
                    for index, item in enumerate(entries):
                        if index >= TEMPLATE_DIRECTORY_LIMIT:
                            error(category + ": folder listing limit reached")
                            break
                        if item.name.startswith(".") or not item.name.lower().endswith(".json"):
                            continue
                        # Do not follow a symlink, FIFO, or directory. The open
                        # itself is also O_NOFOLLOW | O_NONBLOCK.
                        if not item.is_file(follow_symlinks=False):
                            error(category + "/" + clean_name(item.name) + ": not a regular JSON file")
                            continue
                        names.append(item.name)
                names.sort(key=lambda name: (name.casefold(), name))
                if len(names) > TEMPLATE_ATTEMPT_LIMIT:
                    error(category + ": template file scan limit reached")
                for name in names[:TEMPLATE_ATTEMPT_LIMIT]:
                    if len(result[category]) >= TEMPLATE_FILE_LIMIT:
                        error(category + ": showing at most " + str(TEMPLATE_FILE_LIMIT) + " JSON files")
                        break
                    if remaining <= 0:
                        error("Template scan size limit reached")
                        break
                    try:
                        blob = read_library_json(fd, name, uid, min(OVERLAY_FILE_LIMIT, remaining))
                        remaining -= len(blob)
                        design = load_design(blob.decode("utf-8"))
                        title = clean_name(design["layout"]["root"]["name"]) or clean_name(pathlib.PurePath(name).stem) or "Overlay"
                        ident = hashlib.sha256(os.fsencode(category + "/" + name)).hexdigest()[:32]
                        result[category].append({"id": ident, "name": title, "layout": design["layout"], "appearance": design["appearance"]})
                    except (OSError, ValueError, OverflowError):
                        # Keep messages independent of untrusted parser text.
                        error(category + "/" + clean_name(name) + ": invalid or unreadable JSON")
        except (OSError, ValueError) as exc:
            error(category + ": template folder unavailable (" + library_folder_reason(exc) + ")")
    return result

def mango_config(settings, native_spacing=False, show_framegen=False):
    d = normalize(settings)
    if native_spacing and d["modular_enabled"]:
        # The modular tree owns visibility; ensure every visible reading has its source.
        required = set()
        def scan(node):
            if not node["visible"]: return
            if node["kind"] == "metric": required.add(node["token"].removeprefix("indicator."))
            for child in node["children"]: scan(child)
        scan(d["modular_layout"]["root"])
        metric_flags = {"fps.ms":"fps_ms", "fps.average":"fps_average", "fps.low1":"fps_low1",
                        "fps.game":"fps_game", "fps.generated":"fps_generated", "fps.output":"fps_output",
                        "graph.framegen":"framegen_graph",
                        "cpu.temp":"cpu_temp", "cpu.clock":"cpu_mhz", "cpu.power":"cpu_power",
                        "gpu.temp":"gpu_temp", "gpu.clock":"gpu_core_clock", "gpu.power":"gpu_power",
                        "gpu.junction":"gpu_junction_temp", "gpu.fan":"gpu_fan", "gpu.voltage":"gpu_voltage",
                        "vram.temp":"gpu_mem_temp", "vram.clock":"gpu_mem_clock", "battery.time":"battery_time",
                        "ram.game":"ram_game", "ram.swap":"ram_swap", "graph":"graph"}
        for token in required:
            if token == "separator":
                continue  # Decorative element has no sensor source.
            group = {"graph":"frametime", "graph.framegen":"frametime", "battery.power":"draw", "time.value":"time", "tdp.value":"tdp"}.get(token, token.split('.')[0])
            d[group] = True
            if token in metric_flags: d["metrics"][metric_flags[token]] = True
            if token.startswith('vram.'): d['gpu'] = True
            if token == 'fps.ms': d['frametime'] = True
    if native_spacing and show_framegen:
        d["fps"] = d["metrics"]["fps_game"] = d["metrics"]["fps_generated"] = True
    m = d["metrics"]
    c = d["colors"]
    active = lambda key: d["enabled"] and d[key]
    flag = lambda key, value: key + "=" + str(int(bool(value)))
    # Native non-stretched top/bottom-center has an incorrect 64-column offset.
    # Both center anchors use our measured strip width in the patched renderer.
    position = d["hud_position"]
    is_horizontal = d["hud_orientation"] == "horizontal"
    native_position = (
        {"top-center": "top-left", "bottom-center": "bottom-left"}.get(position, position)
        if is_horizontal else position
    )
    native_position={"center-left":"top-left","center-right":"top-right"}.get(native_position,native_position)
    # Offsets are distances IN from the selected corner.
    hud_x = -d["offset_x"] if position.endswith("right") else d["offset_x"]
    hud_y = -d["offset_y"] if position.startswith("bottom") else d["offset_y"]
    lines = [
        "# Claw Metrics v0.2.3 base — generated from QAM settings",
        "legacy_layout=0", flag("horizontal", is_horizontal), "horizontal_stretch=0",
        # Critical: compact battery_time resets the cursor to column zero.
        "hud_compact=0", "hud_no_margin", "position=" + native_position,
        "offset_x=" + str(hud_x), "offset_y=" + str(hud_y),
        # MangoHud multiplies this factor by real_font_size.y = font_size/2.
        "cellpadding_y=" + format(d["padding_y"] / (d["fontsize"] / 2), ".6f"),
        "round_corners=" + str(d["rounding"]),
        "background_color=" + d["background"]["color"],
        "text_color=" + c["text"],
        "cpu_color=" + c["cpu"], "gpu_color=" + c["gpu"],
        "ram_color=" + c["ram"], "vram_color=" + c["vram"],
        "battery_color=" + c["battery"], "engine_color=" + c["fps_label"],
        "frametime_color=" + c["graph"],
        "horizontal_separator_color=" + c["separator"], "fps_color_change=1",
        "fps_value=30,60",
        "fps_color=" + ",".join([c["fps_value"]] * 3),
        "background_alpha=" + str(d["opacity"] / 100),
        "font_size=" + str(d["fontsize"]),
        "font_size_text=" + str(max(10, round(d["fontsize"] * 0.78))),
        # Horizontal needs 64 columns for inline tokens; native vertical
        # MangoHud uses its supported three-column multi-row table.
        "text_outline=0", "table_columns=" + ("64" if is_horizontal else ("2" if native_spacing else "3")),
        flag("no_display", not d["enabled"]),
        'time_format=%H:%M',
        # Set submetrics before the ordered display blocks.
        flag("frametime", active("frametime") and m["fps_ms"]),
        flag("cpu_temp", active("cpu") and m["cpu_temp"]),
        flag("cpu_mhz", active("cpu") and m["cpu_mhz"]),
        flag("cpu_power", active("cpu") and m["cpu_power"]),
        flag("gpu_temp", active("gpu") and m["gpu_temp"]),
        flag("gpu_junction_temp", active("gpu") and m["gpu_junction_temp"]),
        flag("gpu_core_clock", active("gpu") and m["gpu_core_clock"]),
        flag("gpu_power", active("gpu") and m["gpu_power"]),
        flag("gpu_fan", active("gpu") and m["gpu_fan"]),
        flag("gpu_voltage", active("gpu") and m["gpu_voltage"]),
        # MangoHud renders memory clocks/temperature in its VRAM block.
        flag("gpu_mem_clock", active("gpu") and active("vram") and m["gpu_mem_clock"]),
        flag("gpu_mem_temp", active("gpu") and active("vram") and m["gpu_mem_temp"]),
        flag("battery_icon", active("battery") and m["battery_icon"]),
        flag("battery_time", active("battery") and m["battery_time"]),
        "battery_watt=0",
    ]
    # MangoHud v0.8.1 supports native width= in its vertical renderer.
    # Zero keeps its calculated width, and horizontal output is untouched.
    if not is_horizontal:
        # Claw's two-column stack must fit labels and multi-value sensor rows.
        # Stock MangoHud retains its unchanged automatic width.
        vertical_width = d["vertical_width"]
        if native_spacing and not vertical_width:
            vertical_width = min(420, max(260, d["fontsize"] * 15))
        if native_spacing and d["separator_orientation"] in ("auto", "horizontal") and d["separator_length"]:
            vertical_width = max(vertical_width, d["separator_length"] + 2 * d["padding_x"])
        if vertical_width:
            lines.append("width=" + str(vertical_width))
    if native_spacing:
        # Use the normal label; retain intentional custom labels.
        # An ordinary FPS label means the game is still using the stock profile.
        # This marker is temporary and only affects the experimental profile.
        lines.extend([
            "fps_text=" + d["custom_labels"].get("fps", "FPS"),
            "cpu_text=" + d["custom_labels"].get("cpu", "CPU"),
            "gpu_text=" + d["custom_labels"].get("gpu", "GPU"),
            "claw_ram_label=" + d["custom_labels"].get("ram", "RAM"),
            "claw_vram_label=" + d["custom_labels"].get("vram", "VRAM"),
            "claw_battery_label=" + d["custom_labels"].get("battery", "BATT"),
            "claw_outline_enabled=" + str(int(d["background"]["outline_enabled"])),
            "claw_outline_color=" + d["background"]["outline_color"],
            "claw_outline_width=" + str(d["background"]["outline_width"]),
            "claw_outline_opacity=" + str(d["background"]["outline_opacity"]),
            "claw_background_mode=" + str(("solid", "linear", "radial").index(d["background"]["mode"])),
            "claw_background_stops=" + "/".join(str(stop["position"]) + ":" + stop["color"] for stop in d["background"]["stops"]),
            "claw_background_angle=" + str(d["background"]["angle"]),
            "claw_background_center_x=" + str(d["background"]["center_x"]),
            "claw_background_center_y=" + str(d["background"]["center_y"]),
            "claw_background_radius=" + str(d["background"]["radius"]),
            "claw_padding_x=" + str(d["padding_x"]),
            "claw_element_gap=" + str(d["element_gap"]),
            "claw_table_padding_x=" + str(d["table_gap"]),
            "claw_graph_width=" + str(d["graph_width"]),
            "claw_separator_height=" + str(d["separator_height"]),
            "claw_separator_thickness=" + str(d["separator_thickness"]),
            "claw_separator_orientation=" + str(SEPARATOR_ORIENTATIONS.index(d["separator_orientation"])),
            "claw_separator_length=" + str(d["separator_length"]),
            "claw_separator_rounding=" + str(d["separator_rounding"]),
            "claw_separator_opacity=" + str(d["separator_opacity"]),
            # Always register the layout source in the experimental renderer, even
            # while Classic is selected. A companion status flag controls
            # whether the native game reads/draws it, enabling live Apply.
            "claw_modular_file=" + str(BASE / "modular.layout"),
            "claw_unit_superscript=" + str(int(d["unit_superscript"])),
            "claw_center_vertical=" + str(int(position.startswith("center-"))),
            "claw_group_gap_x=" + str(d["group_gap_x"]),
            "claw_graph_style=" + str((GRAPH_STYLES.index(d["graph_style"])
                if d["modular_enabled"] or is_horizontal else VERTICAL_GRAPH_STYLES.index(d["vertical_graph_style"]))),
            "claw_inner_gap=" + str(d["inner_gap"]),
            "claw_vertical_value_gap=" + str(d["vertical_value_gap"]),
            "claw_vertical_graph_width=" + str(d["vertical_graph_width"]),
            "claw_vertical_graph_height=" + str(d["vertical_graph_height"]),
            "claw_inline_metrics=" + str(int(d["inline_metrics"] if is_horizontal else True)),
            flag("claw_fps_average", active("fps") and m["fps_average"]),
            flag("claw_fps_low1", active("fps") and m["fps_low1"]),
            flag("claw_fps_game", active("fps") and m["fps_game"]),
            flag("claw_fps_generated", active("fps") and m["fps_generated"]),
            flag("claw_fps_output", active("fps") and m["fps_output"]),
            flag("claw_framegen_graph", active("frametime") and m["framegen_graph"]),
            flag("claw_ram_game", active("ram") and m["ram_game"]),
            flag("swap", active("ram") and m["ram_swap"]),
            "claw_vertical_stack=" + str(int(not is_horizontal)),
            "claw_fps_bold=" + str(int(d["fps_bold"])),
            "claw_fps_scale=" + str(d["fps_scale"]),
            "claw_center_horizontal=" + str(int(position in ("top-center", "bottom-center"))),
            "claw_align_right=" + str(int(position.endswith("right"))),
            "claw_weight_map=" + "".join(FONT_DIGITS[d["token_weights"].get(slot, "inherit")] for slot in TOKEN_SLOTS),
            "claw_color_map=" + ":".join(
                d["token_colors"].get(slot, c["time"] if slot == "time.value" else
                                      c["draw"] if slot == "battery.power" else
                                      c["tdp"] if slot == "tdp.label" else "------")
                for slot in TOKEN_SLOTS
            ),
        ])
        if not is_horizontal:
            lines.append("claw_vertical_category_gap=" + str(d["vertical_category_gap"]))
    if d["sans"] and native_spacing and d["modular_enabled"]:
        families = set()
        def scan_fonts(node):
            if not node["visible"]: return
            if node.get("fontFamily") or node.get("fontStyle"):
                family = node.get("fontFamily",d["font_family"])
                italic = family != "barlow" and (node["fontStyle"] == "italic" if "fontStyle" in node else d["font_italic"])
                families.add((family,italic))
            for child in node["children"]: scan_fonts(child)
        scan_fonts(d["modular_layout"]["root"])
        entries = []
        for family,italic in sorted(families):
            paths = (dict((w, sans_font(w)) for w in FONT_WEIGHTS[1:]) if family == "barlow"
                     else selected_font_paths(family, italic))
            if paths:
                for index,w in enumerate(FONT_WEIGHTS[1:], 1):
                    path = paths[w]
                    if any(c in path for c in ("|", "\r", "\n")): continue
                    entries.extend((str(native_font_variant(family,italic)*5+index),path))
        if entries:
            lines.append("claw_metric_font_files=" + "|".join(entries))
    if d["sans"]:
        chosen = selected_font_paths(d["font_family"], d["font_italic"])
        primary = chosen[d["font_weight"]] if chosen else sans_font(d["font_weight"])
        lines += ["font_file=" + primary, "font_file_text=" + primary]
        if native_spacing and (chosen or condensed_fonts_ready()):
            for weight in ("bold", "light", "regular", "semibold"):
                lines.append("claw_" + weight + "_font_file=" + (chosen[weight] if chosen else str(condensed_font_path(weight))))
    display = {"fps": "fps", "frametime": "frame_timing", "cpu": "cpu_stats",
               "gpu": "gpu_stats", "ram": "ram", "vram": "vram",
               "battery": "battery", "time": "time"}
    # Preserve group order among remaining metrics; the vertical mode has
    # one FPS header and one frametime graph footer.
    display_order = (["fps"] + [g for g in d["order"] if g not in ("fps", "frametime")]
                     + ["frametime"]) if native_spacing and not is_horizontal else d["order"]
    for group in display_order:
        if group == "tdp":
            if active("tdp"):
                lines.append("exec=cat " + shlex.quote(str(tdp_path())))
        elif group == "draw":
            if active("draw"):
                # Read a host-generated value: no Python/runtime dependency in games.
                lines.append("exec=cat " + shlex.quote(str(draw_path())))
        else:
            on = active(group)
            if group == "frametime":
                on = on and (m["graph"] or (native_spacing and m["framegen_graph"]))
            # Disabled options are still explicit so MangoHud defaults cannot leak in.
            lines.append(flag(display[group], on))
    return "\n".join(lines) + "\n"


def publish_native_hud(settings):
    install_native_manifest()
    write_if_changed(native_hud_path(), mango_config(settings, native_spacing=True))
    write_if_changed(native_framegen_hud_path(), mango_config(settings, native_spacing=True, show_framegen=True))
    install_short_launcher()

def update_error_message(error):
    """Keep a broken optional updater from taking down the entire plugin."""
    try:
        from updates import describe_error
        return describe_error(error)
    except Exception:
        if isinstance(error, ModuleNotFoundError):
            return "Update helper is missing. Reinstall BetterOverlay from its release ZIP."
        return type(error).__name__ + ": " + str(error)[:220]


def read_modular_import(path, loader=None):
    from claw_modular import load_layout
    descriptor = os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_CLOEXEC)
    try:
        info = os.fstat(descriptor)
        if not stat.S_ISREG(info.st_mode) or info.st_size > 1024 * 1024:
            raise ValueError("Choose a regular JSON file up to 1 MiB")
        with os.fdopen(descriptor, 'rb') as source:
            descriptor = -1
            data = source.read(1024 * 1024 + 1)
            if len(data) > 1024 * 1024: raise ValueError("File exceeds 1 MiB")
            return (loader or load_layout)(data.decode('utf-8'))
    finally:
        if descriptor >= 0: os.close(descriptor)


def publish_modular(settings):
    if settings.get("modular_layout") is not None:
        from claw_modular import encode_native
        encoded = encode_native(settings["modular_layout"])
        target = BASE / "modular.layout"
        if not target.is_file() or target.read_text() != encoded:
            write_atomic(target, encoded)
        backup = BASE / "modular-layout-backup.json"
        original = json.dumps(settings["modular_layout"], indent=2) + "\n"
        if not backup.is_file() or backup.read_text() != original:
            write_atomic(backup, original)
    # Independent from saving named styles: this flag changes ONLY when the
    # active layout is applied or the renderer mode is toggled. The native HUD
    # worker monitors it without accessing disk on the frame/render thread.
    state = BASE / "modular.layout.enabled"
    value = "1\n" if settings.get("modular_enabled") and settings.get("modular_layout") else "0\n"
    if not state.is_file() or state.read_text() != value:
        write_atomic(state, value)
    selected = settings.get("renderer_mode") == "advanced" and settings.get("enabled") and settings.get("modular_enabled")
    write_if_changed(BASE / "modular.layout.advanced", "1\n" if selected else "0\n")
    if not selected:
        write_if_changed(BASE / "modular.layout.lease", "0\n")


def renderer_status(appid, proc=pathlib.Path("/proc")):
    """Inspect only processes belonging to the currently selected Steam game."""
    expected = str(experimental_library().resolve())
    expected_gl = str(opengl_library().resolve())
    expected32 = str(vulkan32_library().resolve())
    app_valid = isinstance(appid, str) and re.fullmatch(r"[1-9][0-9]{0,9}", appid) and int(appid) <= 0xffffffff
    from framegen_setup import launch_ids, process_matches
    ids = {key.encode() for key in launch_ids(appid)} if app_valid else set()
    config_env = {b"MANGOHUD_CONFIGFILE=" + os.fsencode(path)
                  for path in (native_hud_path(), native_framegen_hud_path())}
    found_native = 0
    found_opengl = 0
    bits32 = 0
    bits64 = 0
    found_other_hud = 0
    layer_request = 0
    config_request = 0
    path_request = 0
    opengl_request = 0
    process_count = 0
    environment_accessible = 0
    for process in proc.iterdir():
        if not process.name.isdecimal():
            continue
        if not ids or not process_matches(process, ids):
            continue
        process_count += 1
        try:
            with (process / "exe").open("rb") as binary:
                header = binary.read(5)
            if header[:4] == b"\x7fELF":
                bits32 += header[4] == 1
                bits64 += header[4] == 2
        except OSError:
            pass
        try:
            with (process / "maps").open("r", encoding="utf-8", errors="replace") as mapping:
                paths = [line.split(None, 5)[-1].strip() for line in mapping
                         if "libMangoHud.so" in line or "libMangoHud_opengl.so" in line]
                vulkan = any(p.removesuffix(" (deleted)") in (expected, expected32) for p in paths)
                opengl = any(p == expected_gl or p.startswith(expected_gl + " ") for p in paths)
                if vulkan or opengl:
                    found_native += 1
                    found_opengl += int(opengl)
                elif paths:
                    found_other_hud += 1
        except (OSError, PermissionError):
            pass
        try:
            with (process / "environ").open("rb") as env_file:
                raw = env_file.read(262144)
            environment_accessible += 1
            envs = raw.split(bytes([0]))
            if any(x.startswith(b"VK_INSTANCE_LAYERS=") and
                   EXPERIMENTAL_LAYER_NAME.encode() in x for x in envs):
                layer_request += 1
            if config_env.intersection(envs):
                config_request += 1
            if any(x.startswith(b"VK_ADD_LAYER_PATH=") and
                   b"ClawMetrics" in x for x in envs):
                path_request += 1
            if any(x.startswith(b"MANGOHUD_OPENGL_LIBS=") and
                   expected_gl.encode() in x for x in envs):
                opengl_request += 1
        except (OSError, PermissionError):
            pass
    if not ids:
        reason = "Start a game to check its renderer."
    elif not process_count:
        reason = "No readable processes matched the current game. Renderer status is unverified."
    elif found_native:
        reason = "Claw renderer mapped in a process for this game. Overlay drawing is not verified."
    elif bits32 and not vulkan32_library().is_file():
        reason = "This game has 32-bit processes, but the plugin has no 32-bit Vulkan renderer."
    elif opengl_request:
        reason = ("Launch command reached a process, but neither renderer loaded. "
                  "If the game uses OpenGL, check its Steam Runtime and preload access.")
    elif layer_request:
        reason = ("Launch command reached the game, but the Vulkan layer did NOT load. "
                  "Possible causes: Steam Runtime, duplicate layers, or missing library.")
    elif config_request:
        reason = ("Game process sees the Claw configuration but no request "
                  "for the custom Vulkan layer.")
    else:
        reason = ("No evidence that the launch command reached the game. "
                  "Steam Runtime or inaccessible /proc data may be responsible.")
    return {
        "appid": appid if app_valid else None,
        "processes_32bit": bits32,
        "processes_64bit": bits64,
        "vulkan32_available": vulkan32_library().is_file(),
        "native_loaded": found_native > 0,
        "native_processes": found_native,
        "opengl_processes": found_opengl,
        "opengl_requests": opengl_request,
        "stock_processes": found_other_hud,
        "layer_requests": layer_request,
        "config_requests": config_request,
        "path_requests": path_request,
        "processes_seen": process_count,
        "environments_read": environment_accessible,
        "manifest_in_user_location": user_vulkan_manifest().is_file(),
        "reason": reason
    }



class Plugin:
    def _framegen_action_lock(self):
        if not hasattr(self, "_framegen_lock"):
            self._framegen_lock = asyncio.Lock()
        return self._framegen_lock

    def _fresh_external_sources(self, appid):
        if (appid and appid == getattr(self, "_external_fg_game", None)
                and time.monotonic() - getattr(self, "_external_fg_checked", 0) <= EXTERNAL_FG_FRESH_SECONDS):
            return getattr(self, "_external_fg_sources", [])
        return []

    def _external_estimate_policies(self):
        from claw_advanced import estimate_policy
        from framegen_setup import game_id
        if not hasattr(self, "_external_estimates"):
            try:
                path = BASE / "external-fg-estimates.json"
                if path.is_symlink() or path.stat().st_size > 65536:
                    raise ValueError("Invalid estimate settings")
                raw = json.loads(path.read_text(encoding="utf-8"))
                self._external_estimates = {k: estimate_policy(v) for k, v in raw.items()
                                            if game_id(k)} if isinstance(raw, dict) else {}
            except (OSError, ValueError, TypeError):
                self._external_estimates = {}
        return self._external_estimates

    async def get_current_framegen_result(self):
        from claw_advanced import estimate_policy
        result = {key: value for key, value in getattr(self, "_framegen_result", {}).items()
                  if key not in ("folder", "module")}
        appid = result.get("appid")
        sources = self._fresh_external_sources(appid)
        if sources:
            result["external_sources"] = [{k:v for k,v in entry.items() if k not in ("pid","ticks","session")} for entry in sources]
            policy = estimate_policy(self._external_estimate_policies().get(appid))
            available = {s["provider"] for s in sources if s["provider"]!="xess-sr" and s.get("status") in ("active","detected")}
            if policy.get("provider") and available != {policy["provider"]}:
                policy = estimate_policy(None)
            result["estimate_policy"] = policy
        xess=getattr(self,"_xess_result",{})
        if (xess.get("appid")==appid and appid) or xess.get("state")=="waiting":
            result["xess"]={k:v for k,v in xess.items() if k not in ("folder","module")}
        return result

    async def set_external_fg_estimate(self, appid, basis, multiplier):
        from framegen_setup import game_id
        if (not game_id(appid) or appid != getattr(self, "_external_fg_game", None)
                or basis not in ("off", "game", "output")
                or type(multiplier) is not int or not 2 <= multiplier <= 8):
            return await self.get_current_framegen_result()
        policies = dict(self._external_estimate_policies())
        if basis == "off":
            policies.pop(appid, None)
        elif self._fresh_external_sources(appid):
            from claw_advanced import external_estimate_factor
            chosen = external_estimate_factor(self._fresh_external_sources(appid), {"basis":basis,"multiplier":multiplier})
            if not chosen or (appid not in policies and len(policies) >= 512):
                return await self.get_current_framegen_result()
            policies[appid] = {"basis": basis, "multiplier": multiplier, "provider": chosen[0]["provider"]}
        else:
            return await self.get_current_framegen_result()
        write_atomic(BASE / "external-fg-estimates.json", json.dumps(policies, indent=2) + "\n")
        self._external_estimates = policies
        if getattr(self,"_estimated_fps_history",None) is not None:
            self._estimated_fps_history.clear()
        return await self.get_current_framegen_result()

    def _queue_external_framegen(self, appid, *, force=False):
        task = getattr(self, "_external_fg_task", None)
        if appid != getattr(self, "_external_fg_game", None):
            if task and not task.done():
                task.cancel()
            self._external_fg_game = appid
            # Re-check a new gameplay session, but retain the last closed game's
            # explicit setup result for a restore action while it is closed.
            if appid and getattr(self,"_xess_result",{}).get("state")!="waiting":
                self._xess_result={}
            if getattr(self,"_queued_fps_history",None) is not None:
                self._queued_fps_history.clear()
            if getattr(self,"_xess_rate_continuity",None) is not None:
                self._xess_rate_continuity.clear()
            if getattr(self,"_estimated_fps_history",None) is not None:
                self._estimated_fps_history.clear()
            self._external_fg_sources = []
            self._external_fg_checked = 0
            self._external_fg_generation = getattr(self, "_external_fg_generation", 0) + 1
            task = None
        if not appid:
            return
        if task and not task.done():
            return task
        if not force and time.monotonic() - getattr(self, "_external_fg_checked", 0) < EXTERNAL_FG_POLL_SECONDS:
            return
        generation = getattr(self, "_external_fg_generation", 0)
        self._external_fg_task = asyncio.create_task(self._detect_external_framegen(appid, generation))
        return self._external_fg_task

    async def _detect_external_framegen(self, appid, generation):
        try:
            # Use the same user-isolated helper as FSR discovery. No DLL
            # changes, installation scans or inferred FPS from external apps.
            response = await asyncio.to_thread(framegen_command, "external", appid)
            sources = response.get("sources", [])
            if not isinstance(sources, list):
                sources = []
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
            sources = []
        if (appid != getattr(self, "_external_fg_game", None)
                or generation != getattr(self, "_external_fg_generation", 0)):
            return
        # The packaged helper supplies only allowlisted source/status strings.
        self._external_fg_sources = [
            {"provider": source["provider"], "label": source["label"], "status": source["status"]}
            for source in sources[:8] if isinstance(source, dict)
            and source.get("provider") in ("mako", "lsfg-vk", "xess-fg", "xess-sr")
            and source.get("label") in ("MAKO", "MAKO FG", "MAKO LSFG", "MAKO LSFG 3.1", "MAKO LSFG 4.0", "LSFG-VK", "XeSS Frame Generation", "XeSS Super Resolution")
            and source.get("status") in ("active", "inactive", "detected")
        ]
        # Retain only the known nominal-policy metadata; it is not measured
        # FPS and is never sufficient to prove that a generated frame arrived.
        for entry in self._external_fg_sources:
            matching = [source for source in sources if isinstance(source, dict)
                        and source.get("provider") == entry["provider"] and source.get("label") == entry["label"]]
            if len(matching) != 1:
                continue
            source = matching[0]
            if entry["provider"]=="xess-fg":
                from framegen_setup import sanitize_xess_diagnostic
                if source.get("ambiguous") is True:
                    entry["ambiguous"]=True
                else:
                    if type(source.get("pid")) is int and source["pid"]>0 and type(source.get("ticks")) is int and source["ticks"]>0:
                        entry.update(pid=source["pid"],ticks=source["ticks"])
                        session=source.get("session")
                        if (isinstance(session,list) and len(session)==3 and
                                all(type(v) is int and 0<=v<2**64 for v in session) and session[2]>0):
                            entry["session"]=session
                    diagnostic=sanitize_xess_diagnostic(source.get("diagnostic"))
                    if diagnostic is not None:entry["diagnostic"]=diagnostic
                if "session" in entry and source.get("telemetry")=="queued":
                    entry["telemetry"]="queued"
                else:
                    # A loaded DLL or historical diagnostic never proves a
                    # live queued rate; fail closed on incomplete helper data.
                    entry["status"]="detected"
            mode, factor = source.get("estimate_mode"), source.get("estimate_multiplier")
            if mode in ("fixed", "adaptive", "partitioned", "disabled"):
                entry["estimate_mode"] = mode
            if type(factor) is int and 1 <= factor <= 8:
                entry["estimate_multiplier"] = factor
        self._external_fg_checked = time.monotonic()
        # Separate opt-in XeSS setup, discovered only when its module is loaded.
        # FSR and XeSS may both be installed in one game; never select one
        # implicitly or replace a game DLL from a read-only discovery call.
        if any(source["provider"]=="xess-fg" for source in self._external_fg_sources):
            if getattr(self,"_xess_result",{}).get("appid")!=appid and getattr(self,"_xess_result",{}).get("state")!="waiting":
                result=await self._xess_action("check",appid)
                if appid==getattr(self,"_external_fg_game",None) and generation==getattr(self,"_external_fg_generation",0) and getattr(self,"_xess_result",{}).get("appid")!=appid and getattr(self,"_xess_result",{}).get("state")!="waiting":
                    self._xess_result={**result,"appid":appid}

    async def report_current_framegen_game(self, appid=None, name=""):
        """Read-only launch detection, independent of opening the QAM card.

        Steam Router already reports the active game every three seconds.
        Schedule bounded startup retries only on a new app/session, never
        install or restore any file without the separate explicit RPC.
        """
        from framegen_setup import game_id
        if appid is not None and not game_id(appid):
            return {"ok": False}
        label = " ".join(name.split())[:120] if isinstance(name, str) else ""
        # Refresh low-cost runtime evidence while the game stays open, even
        # after the one-time internal module discovery has finished.
        self._queue_external_framegen(appid)
        previous = getattr(self, "_framegen_context_game", None)
        if previous == appid and not getattr(self, "_framegen_scan_deferred", False):
            return {"ok": True}
        async with self._framegen_action_lock():
            self._framegen_context_game = appid
            if (getattr(self, "_framegen_result", {}).get("state") == "waiting"
                    or getattr(self,"_xess_result",{}).get("state")=="waiting"):
                self._framegen_scan_deferred = True
                return {"ok": True}
            self._framegen_scan_deferred = False
            task = getattr(self, "_framegen_scan_task", None)
            if task and not task.done():
                task.cancel()
            if appid is not None:
                self._framegen_result = {"state": "checking", "appid": appid, "name": label or appid}
                self._framegen_scan_task = asyncio.create_task(self._detect_framegen_on_launch(appid, label))
            # Keep the last result after exit so an explicitly checked game can
            # be enabled/restored while closed.
            return {"ok": True}

    async def _detect_framegen_on_launch(self, appid, label):
        for delay in FRAMEGEN_AUTO_RETRY_DELAYS:
            await asyncio.sleep(delay)
            async with self._framegen_action_lock():
                if (self._framegen_context_game != appid or getattr(self, "_framegen_result", {}).get("state") == "waiting"
                        or getattr(self,"_xess_result",{}).get("state")=="waiting"):
                    return
                result = await self._framegen_action("check", appid)
                if self._framegen_context_game != appid:
                    return
                self._framegen_result = {**result, "appid": appid, "name": label or appid}
                # Steam can report a game before Proton loads its modules.
                # A confirmed FG API stops retries immediately. An upscaler
                # may be mapped first, so allow a bounded later FG detection.
                if result["state"] not in ("unavailable", "unsupported"):
                    return

    async def check_current_framegen(self, appid=None, name=""):
        async with self._framegen_action_lock():
            if (getattr(self, "_framegen_result", {}).get("state") == "waiting"
                    or getattr(self,"_xess_result",{}).get("state")=="waiting"):
                return await self.get_current_framegen_result()
            if (not isinstance(appid, str) or not re.fullmatch(r"[1-9][0-9]{0,9}", appid)
                    or int(appid) > 0xffffffff):
                self._framegen_result = {"state": "unavailable", "message": "Start a game in Steam and try again."}
                return await self.get_current_framegen_result()
            label = " ".join(name.split())[:120] if isinstance(name, str) else ""
            if getattr(self, "_framegen_context_game", None) in (None, appid):
                external = self._queue_external_framegen(appid, force=True)
                if external:
                    await asyncio.shield(external)
            task = getattr(self, "_framegen_scan_task", None)
            if task and not task.done():
                task.cancel()
            self._framegen_result = {
                **await self._framegen_action("check", appid),
                "appid": appid, "name": label or appid,
            }
            return await self.get_current_framegen_result()

    async def change_current_framegen(self, enabled, appid):
        async with self._framegen_action_lock():
            if getattr(self,"_xess_result",{}).get("state")=="waiting":
                return await self.get_current_framegen_result()
            status = getattr(self, "_framegen_result", {})
            allowed = ("ready", "setup", "update") if enabled is True else ("enabled", "setup", "update", "restore_only")
            if (type(enabled) is not bool or appid != status.get("appid") or not status.get("folder")
                    or status.get("state") not in allowed):
                return {"state": "unavailable", "message": "Check the current game's compatibility first."}
            action = "enable" if enabled else "disable"
            self._framegen_result = await self._finish_framegen_change(status, action)
            if self._framegen_result["state"] == "waiting":
                self._framegen_waiting = asyncio.create_task(self._wait_for_framegen_change(action))
            return await self.get_current_framegen_result()

    async def cancel_current_framegen(self):
        async with self._framegen_action_lock():
            if getattr(self, "_framegen_result", {}).get("state") == "waiting":
                self._framegen_waiting.cancel()
                self._framegen_result = {"state": "unavailable", "message": "Setup canceled. Check the game again to continue."}
            return await self.get_current_framegen_result()

    async def _finish_framegen_change(self, status, action):
        result = await self._framegen_action(action, status["appid"], status["folder"], status.get("module"))
        return {**status, **result, "pending": action if result["state"] == "waiting" else None}

    async def _wait_for_framegen_change(self, action):
        while True:
            await asyncio.sleep(FRAMEGEN_EXIT_POLL_SECONDS)
            async with self._framegen_action_lock():
                status = self._framegen_result
                if status["state"] != "waiting":
                    return
                self._framegen_result = await self._finish_framegen_change(status, action)
                if self._framegen_result["state"] != "waiting":
                    return

    async def check_current_xess_framegen(self, appid):
        from framegen_setup import game_id
        async with self._framegen_action_lock():
            current=getattr(self,"_framegen_context_game",None)
            if game_id(appid) and current in (None,appid) and getattr(self,"_xess_result",{}).get("state")!="waiting":
                if not getattr(self,"_framegen_result",{}).get("appid"):
                    self._framegen_result={"appid":appid,"state":"unavailable"}
                self._xess_result={**await self._xess_action("check",appid),"appid":appid}
            return await self.get_current_framegen_result()

    async def _xess_action(self, action, appid, folder=None, module=None):
        try:
            from framegen_setup import launch_ids
            games=read_xess_framegen_registry()
            current_folder=games.get(appid)
            result=await asyncio.to_thread(framegen_command,"xess-"+action,appid,folder or current_folder,module)
            if result["state"] in ("unavailable","waiting","unsupported"):
                return result
            folder=result["folder"]
            if action=="enable":
                for key in launch_ids(appid): games[key]=folder
                write_xess_framegen_registry(games)
            elif action=="disable":
                write_xess_framegen_registry({key:value for key,value in games.items() if value!=folder})
            elif result["state"]=="enabled" and current_folder!=folder:
                result["state"]="setup"
            return result
        except (OSError,ValueError,TypeError,KeyError,subprocess.SubprocessError) as error:
            return {"state":"unavailable","message":"XeSS FG setup failed. "+str(error)[:180]}

    async def _finish_xess_change(self,status,action):
        result=await self._xess_action(action,status["appid"],status["folder"],status.get("module"))
        return {**status,**result,"pending":action if result["state"]=="waiting" else None}

    async def change_current_xess_framegen(self,enabled,appid):
        async with self._framegen_action_lock():
            if (getattr(self,"_framegen_result",{}).get("state")=="waiting"
                    or getattr(self,"_framegen_context_game",None) not in (None,appid)):
                return await self.get_current_framegen_result()
            status=getattr(self,"_xess_result",{})
            allowed=("ready","setup","update") if enabled is True else ("enabled","setup","update","restore_only")
            if type(enabled) is not bool or status.get("appid")!=appid or not status.get("folder") or status.get("state") not in allowed:
                return await self.get_current_framegen_result()
            action="enable" if enabled else "disable"
            self._xess_result=await self._finish_xess_change(status,action)
            if self._xess_result["state"]=="waiting":
                self._xess_waiting=asyncio.create_task(self._wait_xess_change(action))
            return await self.get_current_framegen_result()

    async def _wait_xess_change(self,action):
        while True:
            await asyncio.sleep(FRAMEGEN_EXIT_POLL_SECONDS)
            async with self._framegen_action_lock():
                status=getattr(self,"_xess_result",{})
                if status.get("state")!="waiting": return
                self._xess_result=await self._finish_xess_change(status,action)
                if self._xess_result["state"]!="waiting": return

    async def cancel_current_xess_framegen(self):
        async with self._framegen_action_lock():
            if getattr(self,"_xess_result",{}).get("state")=="waiting":
                task=getattr(self,"_xess_waiting",None)
                if task: task.cancel()
                self._xess_result={"state":"unavailable","appid":self._xess_result.get("appid"),"message":"XeSS setup canceled."}
            return await self.get_current_framegen_result()

    async def _framegen_action(self, action, appid, folder=None, module=None):
        try:
            games = read_framegen_registry()
            current_folder = games.get(appid)
            result = await asyncio.to_thread(framegen_command, action, appid, folder or current_folder, module)
            if result["state"] in ("unavailable", "waiting", "unsupported"):
                return result
            legacy = appid == LEGACY_FRAMEGEN_APP_ID and framegen_flag().is_file()
            folder = result["folder"]
            if action == "enable":
                number = int(appid)
                aliases = (appid, str(number - 2**32), str((number << 32) | 0x02000000)) if number >= 2**31 else (appid,)
                for key in aliases:
                    games[key] = folder
                write_framegen_registry(games)
            elif action == "disable":
                write_framegen_registry({key: value for key, value in games.items() if value != folder})
            elif result["state"] == "enabled" and not (current_folder == folder or legacy):
                result["state"] = "setup"
            if action != "check" and legacy:
                framegen_flag().unlink(missing_ok=True)
            return {**result, "provider": "FSR", "message": ""}
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as error:
            return {"state": "unavailable", "message": "Frame Gen setup failed. " + str(error)[:180]}

    async def _main(self):
        install_font()
        install_condensed_fonts()
        if not CONFIG.is_file():
            write_atomic(CONFIG, json.dumps(DEFAULTS, indent=2) + "\n")
        settings = await self.get_settings()
        create_template_directories()
        publish_modular(settings)
        write_atomic(HUD, mango_config(settings))
        if native_renderer_available():
            publish_native_hud(settings)
        self._current_settings = settings
        self._advanced_receiver = None
        self._advanced_revision = time.monotonic_ns()
        write_atomic(BASE / "modular.layout.lease", "0\n")
        self._tdp_last_value = None
        self._tdp_last_source = "Not checked"
        self._tdp_context_game = None
        self._tdp_context_known = False
        self._tdp_context_at = 0.0
        write_atomic(draw_path(), draw_text(settings) + "\n")
        write_atomic(tdp_path(), tdp_text(settings, None) + "\n")
        self._draw_task = asyncio.create_task(self._draw_loop())
        self._tdp_task = asyncio.create_task(self._tdp_loop())
        # Optional diagnostics must never prevent the overlay settings from loading.
        self._recorder = None
        self._diagnostics_error = ""
        try:
            from diagnostics import SessionRecorder, OverlayRecording
            self._recorder = SessionRecorder(
                BASE, (await self.get_installed_version())["version"],
                lambda: copy.deepcopy(getattr(self, "_current_settings", DEFAULTS)),
                lambda: getattr(self, "_tdp_context_game", None))
            self._overlay_recording = OverlayRecording(self._recorder)
            self._diagnostics_task = asyncio.create_task(self._diagnostics_loop())
        except Exception as error:
            self._diagnostics_error = str(error)[:200]

    async def _diagnostics_loop(self):
        from diagnostics import overlay_loaded
        while not getattr(self, "_diagnostics_stopping", False):
            try:
                loaded = await asyncio.to_thread(
                    overlay_loaded, (experimental_library(), vulkan32_library(), opengl_library()))
                await self._overlay_recording.update(loaded)
                self._diagnostics_error = ""
            except Exception as error:
                self._diagnostics_error = str(error)[:200]
            await asyncio.sleep(5)

    async def _draw_loop(self):
        while True:
            await asyncio.sleep(2)
            try:
                value = draw_text(getattr(self, "_current_settings", DEFAULTS))
                # No need to replace the file if its content did not change.
                if not draw_path().is_file() or draw_path().read_text() != value + "\n":
                    write_atomic(draw_path(), value + "\n")
            except OSError:
                # A temporary filesystem failure must not kill the Decky backend.
                pass

    async def _tdp_loop(self):
        while True:
            try:
                current_game = getattr(self, "_tdp_context_game", None)
                context_known = (getattr(self, "_tdp_context_known", False)
                                 and time.monotonic() - getattr(self, "_tdp_context_at", 0.0) < 25)
                watts, source = await asyncio.to_thread(
                    read_tdp_limit, appid=current_game if context_known else None,
                    context_known=context_known)
                if current_game != getattr(self, "_tdp_context_game", None):
                    continue
                self._tdp_last_value = watts
                self._tdp_last_source = source
                settings = getattr(self, "_current_settings", DEFAULTS)
                value = tdp_text(settings, watts) + "\n"
                if not tdp_path().is_file() or tdp_path().read_text() != value:
                    write_atomic(tdp_path(), value)
            except OSError:
                self._tdp_last_value = None
                self._tdp_last_source = "Read error"
                try:
                    write_atomic(tdp_path(), tdp_text(
                        getattr(self, "_current_settings", DEFAULTS), None) + "\n")
                except OSError:
                    pass
            await asyncio.sleep(5)

    async def _unload(self):
        try:
            write_atomic(BASE / "modular.layout.lease", "0\n")
            if getattr(self, "_advanced_receiver", None):
                self._advanced_receiver.close()
        except OSError:
            pass
        async with self._framegen_action_lock():
            waiting = getattr(self, "_framegen_waiting", None)
            if waiting:
                waiting.cancel()
            scan = getattr(self, "_framegen_scan_task", None)
            if scan:
                scan.cancel()
        self._diagnostics_stopping = True
        monitor = getattr(self, "_diagnostics_task", None)
        if monitor:
            await monitor
        recorder = getattr(self, "_recorder", None)
        if recorder:
            await recorder.stop("plugin_unloaded")
        for key in ("_draw_task", "_tdp_task", "_framegen_waiting", "_framegen_scan_task", "_external_fg_task", "_xess_waiting"):
            task = getattr(self, key, None)
            if task is not None:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass

    async def get_session_status(self):
        recorder = getattr(self, "_recorder", None)
        if not recorder:
            return {"recording": False, "sessions": [], "error": getattr(self, "_diagnostics_error", "Diagnostics unavailable")}
        return {**recorder.status(), "automatic": True,
                "paused": self._overlay_recording.paused,
                "detection_error": getattr(self, "_diagnostics_error", "")}

    async def start_session_recording(self):
        if not getattr(self, "_recorder", None):
            raise RuntimeError("Diagnostics unavailable; restart Decky after updating.")
        return await self._overlay_recording.manual(True)

    async def stop_session_recording(self):
        if not getattr(self, "_recorder", None):
            raise RuntimeError("Diagnostics unavailable")
        return await self._overlay_recording.manual(False)

    async def export_crash_report(self, session_id: str):
        if not getattr(self, "_recorder", None):
            raise RuntimeError("Diagnostics unavailable")
        return await asyncio.to_thread(self._recorder.export, session_id)

    async def get_modular_info(self):
        return {"home": str(user_home()), "export_path": str(BASE / "modular-layout-export.json")}

    async def record_ui_event(self, event: str, detail: str = ''):
        from diagnostics import record_ui_event
        await asyncio.to_thread(record_ui_event, BASE, event, detail)
        return {"ok": True}

    async def get_modular_preset(self, name: str):
        if name not in ("horizontal", "vertical"):
            raise ValueError("Unknown modular preset")
        from claw_modular import load_layout
        return load_layout((pathlib.Path(__file__).resolve().parent / "assets/modular" / (name + ".json")).read_text())

    async def import_modular_layout(self, path: str):
        if not isinstance(path, str) or len(path) > 4096:
            raise ValueError("Invalid file path")
        return await asyncio.to_thread(read_modular_import, path)

    async def list_overlay_templates(self):
        return await asyncio.to_thread(scan_overlay_templates)

    async def import_overlay_design(self, path: str):
        if not isinstance(path, str) or len(path) > 4096:
            raise ValueError("Invalid file path")
        from claw_design import load_design
        return await asyncio.to_thread(read_modular_import, path, load_design)

    async def export_overlay_design(self):
        from claw_design import export_design
        current = getattr(self, "_current_settings", None)
        if current is None: current = await self.get_settings()
        value = export_design(current)
        target = BASE / "overlay-design-export.json"
        write_atomic(target, json.dumps(value, indent=2) + "\n")
        return {"path": str(target)}

    async def get_previous_overlay_design(self):
        from claw_design import appearance
        try:
            value = json.loads((BASE / "overlay-design-previous.json").read_text())
            data = normalize(value)
            return {**appearance(data), "modular_layout": data["modular_layout"], "modular_enabled": data["modular_enabled"], "active_style": None}
        except (OSError, ValueError, TypeError):
            raise ValueError("No previous design is available yet")

    async def export_modular_layout(self, layout=None):
        from claw_modular import validate_layout
        current = normalize(getattr(self, "_current_settings", {}))
        value = validate_layout(layout if layout is not None else current["modular_layout"])
        target = BASE / "modular-layout-export.json"
        write_atomic(target, json.dumps(value, indent=2) + "\n")
        return {"path": str(target)}

    async def get_advanced_snapshot(self, appid=None, drawn_source=None, revision=""):
        settings = getattr(self, "_current_settings", DEFAULTS)
        if settings.get("renderer_mode") != "advanced" or not settings.get("enabled") or not settings.get("modular_enabled"):
            return {"active": False}
        if not isinstance(appid, str) or not re.fullmatch(r"[1-9][0-9]{0,9}", appid) or int(appid)>0xffffffff:
            return {"active": False}
        try:
            # Lazy socket allocation: Native-only installations incur no
            # extra sampling or listener overhead.
            if getattr(self, "_advanced_receiver", None) is None:
                from claw_advanced import Receiver
                self._advanced_receiver = Receiver(BASE / "modular.layout.sock", user_home().stat().st_uid)
            sample = self._advanced_receiver.sample(appid)
            if not sample:
                if getattr(self,"_estimated_fps_history",None) is not None:
                    self._estimated_fps_history.clear()
                if getattr(self,"_queued_fps_history",None) is not None:
                    self._queued_fps_history.clear()
                if getattr(self,"_xess_rate_continuity",None) is not None:
                    self._xess_rate_continuity.clear()
                return {"active": False}
            # Only Advanced renders nominal external estimates, when the
            # current game's user explicitly selected the counter's basis.
            sources = self._fresh_external_sources(appid)
            from claw_advanced import apply_xess_queued, QueuedFpsHistory, XeSSRateContinuity
            from framegen_setup import xess_relay_for_pid
            # The Advanced receiver authenticated this sample's PID and app ID.
            # Only trust the same user's bounded launcher-created observer ring.
            eligible=next((s for s in sources if s.get("provider")=="xess-fg" and not s.get("ambiguous")
                           and s.get("pid")==sample["source"] and type(s.get("ticks")) is int
                           and isinstance(s.get("session"),list)),None)
            xess=xess_relay_for_pid(sample["source"],user_home().stat().st_uid,
                                    expected_ticks=eligible["ticks"],expected_session=eligible["session"],
                                    appid=appid,allow_transient=True) if eligible else None
            if getattr(self,"_xess_rate_continuity",None) is None:
                self._xess_rate_continuity=XeSSRateContinuity()
            xess=self._xess_rate_continuity.resolve(appid,sample,eligible,xess)
            if xess is not None:
                sample=apply_xess_queued(sample,xess,sources)
                if "xess_queued" in sample:
                    sources=[{**entry,"status":xess["status"],"telemetry":"queued"} if entry is eligible else entry for entry in sources]
                else:
                    # Internal FSR and another live provider always take
                    # priority. Never resume stale XeSS values after a conflict.
                    self._xess_rate_continuity.clear()
            if getattr(self,"_queued_fps_history",None) is None:
                self._queued_fps_history=QueuedFpsHistory()
            sample=self._queued_fps_history.update(appid,sample)
            if sources:
                from claw_advanced import estimate_external_framegen
                sample = estimate_external_framegen(sample, sources,
                            self._external_estimate_policies().get(appid))
            from claw_advanced import EstimatedFpsHistory
            if getattr(self, "_estimated_fps_history", None) is None:
                self._estimated_fps_history = EstimatedFpsHistory()
            sample = self._estimated_fps_history.update(appid, sample)
            key = str(getattr(self, "_advanced_revision", 0))
            # Suppress native drawing only after UI reports a mounted frame
            # from this exact sender. On crash/unload the lease expires.
            if drawn_source == sample["source"]:
                now = time.monotonic()
                previous = getattr(self, "_advanced_lease", ("", 0))
                if previous[0] != sample["identity"] or now-previous[1] > .8:
                    write_atomic(BASE / "modular.layout.lease", f'{sample["identity"]}\n')
                    self._advanced_lease = (sample["identity"], now)
            return {"active": True, "sample": sample,
                    "revision": key, **({"settings": settings} if revision != key else {})}
        except (OSError, ValueError, ImportError):
            return {"active": False}

    async def get_settings(self):
        mirror_writable = True
        try:
            with CONFIG.open(encoding="utf-8") as f:
                raw = json.load(f)
                if not isinstance(raw, dict):
                    raise ValueError("Invalid settings document")
                settings = normalize(raw)
        except FileNotFoundError:
            settings = copy.deepcopy(DEFAULTS)
        except (OSError, ValueError):
            # A folder restore is read-only with respect to a damaged settings
            # file; leave its original bytes intact for manual recovery.
            mirror_writable = False
            settings = copy.deepcopy(DEFAULTS)
        data = use_saved_overlay_files(settings)
        fields = ("style_presets", "style_names", "active_style")
        if mirror_writable and any(data[field] != settings[field] for field in fields):
            try:
                write_if_changed(CONFIG, json.dumps(data, indent=2) + "\n")
            except OSError as error:
                print("Claw Metrics: could not refresh compatibility settings mirror: " + str(error))
        if getattr(self, "_current_settings", None) is not None:
            self._current_settings = {**self._current_settings, **{field: data[field] for field in fields}}
        return data

    async def save_settings(self, settings: dict):
        data = normalize(settings)
        current = getattr(self, "_current_settings", None)
        if current is None: current = await self.get_settings()
        # A committed editor draft gets a full previous-design snapshot before
        # any live files are replaced. Repeated identical saves keep that backup.
        from claw_design import appearance
        before = {**appearance(current), "modular_layout": current.get("modular_layout"), "modular_enabled": current.get("modular_enabled", False)}
        after = {**appearance(data), "modular_layout": data.get("modular_layout"), "modular_enabled": data.get("modular_enabled", False)}
        def publish():
            if before != after:
                write_atomic(BASE / "overlay-design-previous.json", json.dumps(current, indent=2) + "\n")
            publish_modular(data)
        write_settings_and_overlay_files(current, data, publish)
        self._current_settings = data
        self._advanced_revision = time.monotonic_ns()
        write_if_changed(draw_path(), draw_text(data) + "\n")
        write_if_changed(tdp_path(), tdp_text(data, getattr(self, "_tdp_last_value", None)) + "\n")
        write_if_changed(HUD, mango_config(data))
        if native_renderer_available():
            publish_native_hud(data)
        return {"ok": True, "settings": data, "config_path": str(HUD)}

    async def save_style_settings(self, settings: dict):
        # Saving an editor draft must not republish the live layout or touch
        # renderer config files while the fullscreen modal owns QAM focus.
        current = getattr(self, "_current_settings", None)
        if current is None:
            current = await self.get_settings()
        data = normalize({**current,
            "style_presets": settings.get("style_presets", {}),
            "style_names": settings.get("style_names", {})})
        write_settings_and_overlay_files(current, data)
        self._current_settings = data
        self._advanced_revision = time.monotonic_ns()
        return {"ok": True}

    async def set_tdp_game_context(self, appid=None):
        """Steam Router reports the stable PDC game key, even with QAM closed."""
        if appid is not None:
            if (not isinstance(appid, str) or not (0 < len(appid) <= 160)
                    or any(ord(ch) < 32 for ch in appid)):
                return {"ok": False}
        previous = getattr(self, "_tdp_context_game", None)
        known = getattr(self, "_tdp_context_known", False)
        self._tdp_context_game = appid
        self._tdp_context_known = True
        self._tdp_context_at = time.monotonic()
        if not known or previous != appid:
            self._tdp_last_value = None
            self._tdp_last_source = "Reading active game profile"
            try:
                write_atomic(tdp_path(), tdp_text(
                    getattr(self, "_current_settings", DEFAULTS), None) + "\n")
            except OSError:
                pass
        return {"ok": True}

    async def get_tdp_status(self):
        known = (getattr(self, "_tdp_context_known", False)
                 and time.monotonic() - getattr(self, "_tdp_context_at", 0.0) < 25)
        game = getattr(self, "_tdp_context_game", None) if known else None
        details = await asyncio.to_thread(
            tdp_source_diagnostics, appid=game, context_known=known)
        details = ("Context: " +
                   ("running game" if game else "no running game" if known else "unconfirmed") +
                   " | " + details)
        watts = getattr(self, "_tdp_last_value", None)
        source = getattr(self, "_tdp_last_source", "Not checked")
        is_configured = watts is not None and source.startswith("Panel de Control")
        return {
            "readable": watts is not None,
            "hardware_verified": watts is not None and not is_configured,
            "watts": watts,
            "source": source,
            "description": (
                ("Configured TDP: " if is_configured else "Measured TDP limit: ") +
                str(watts) + "W · " + source
                if watts is not None else
                "TDP -- · " + source + ". No RyzenAdj or MSI firmware reading; "
                "check Panel de Control profiles."
            ) + "\nSources: " + details
        }

    async def get_installed_version(self):
        """Report the actual version of this installed plugin package.

        This endpoint is read-only, local, and independent from GitHub or
        optional updater imports; a missing package reports an error rather
        than a misleading hard-coded UI version.
        """
        try:
            package = pathlib.Path(__file__).with_name("package.json")
            manifest = json.loads(package.read_text(encoding="utf-8"))
            version = manifest.get("version") if isinstance(manifest, dict) else None
            if not isinstance(version, str) or not re.fullmatch(r"[0-9A-Za-z][0-9A-Za-z.+-]{0,63}", version):
                raise ValueError("Invalid package version")
            result = {"version": version}
            # This is presentation metadata only; missing/older manifests must
            # not disable the version or the main plugin. The updater validates
            # the installed identity separately and refuses ambiguous names.
            try:
                plugin_manifest = json.loads(package.with_name("plugin.json").read_text(encoding="utf-8"))
                identity = plugin_manifest.get("name") if isinstance(plugin_manifest, dict) else None
                if identity in ("Claw Metrics", "BetterOverlay"):
                    result["identity"] = identity
            except (OSError, ValueError, TypeError):
                pass
            return result
        except (OSError, ValueError, TypeError) as error:
            raise RuntimeError("Unable to read the installed plugin package version.") from error

    async def _restart_install_identity(self):
        """Stable within one installation; different after reinstall/update.

        Decky extracts package.json anew when installing a ZIP. Its inode and
        modification time change on reinstall, but chmod/chown and restarting
        the plugin or loader do not change these values.
        """
        version = (await self.get_installed_version())["version"]
        package = pathlib.Path(__file__).with_name("package.json")
        info = package.stat()
        identity = f"{version}:{info.st_dev}:{info.st_ino}:{info.st_mtime_ns}"
        return {"version": version, "install_id": hashlib.sha256(identity.encode()).hexdigest()}

    async def get_restart_offer(self):
        """Read-only check; never starts/restarts a service."""
        identity = await self._restart_install_identity()
        try:
            acknowledged = (BASE / "restart-offer.json").read_text(encoding="utf-8").strip()
        except FileNotFoundError:
            acknowledged = ""
        return {**identity, "pending": acknowledged != identity["install_id"]}

    async def acknowledge_restart_offer(self, install_id: str):
        """Persist the user's decision before a loader restart is requested.

        The exact current installation must match, so an old UI instance
        cannot silence a newly installed version or restart during an update.
        There is deliberately no backend shell/systemctl restart command.
        """
        identity = await self._restart_install_identity()
        if not isinstance(install_id, str) or install_id != identity["install_id"]:
            return {"acknowledged": False}
        write_atomic(BASE / "restart-offer.json", install_id + "\n")
        return {"acknowledged": True}

    async def check_updates(self):
        """Optional updater: errors must not affect the plugin's core settings."""
        try:
            from updates import check_github_update
            result = await asyncio.to_thread(
                check_github_update, pathlib.Path(__file__).with_name("package.json"))
            return {"ok": True, **result}
        except Exception as error:
            return {"ok": False, "available": False, "latest": None,
                    "error": update_error_message(error), "source": "Python HTTPS"}

    async def validate_github_releases(self, release_json: str):
        """Decode GitHub data fetched by Decky's own HTTPS client.

        Only fixed-repository official ZIP URLs with real release digests can
        be offered for installation. Invalid JSON returns actionable status.
        """
        try:
            from updates import validate_github_feed
            result = validate_github_feed(
                pathlib.Path(__file__).with_name("package.json"), release_json)
            return {"ok": True, **result}
        except Exception as error:
            return {"ok": False, "available": False, "latest": None,
                    "error": update_error_message(error), "source": "GitHub response"}

    async def get_renderer_status(self, appid=None):
        return await asyncio.to_thread(renderer_status, appid)

    async def get_info(self):
        return {
            "config_path": str(HUD),
            "launch_option": "MANGOHUD_CONFIGFILE=" + shlex.quote(str(HUD)) + " mangohud %command%",
            "config_readable": HUD.is_file() and bool(HUD.stat().st_mode & 0o004),
            "font_path": sans_font(),
            "font_ready": font_path().is_file() and hashlib.sha256(font_path().read_bytes()).hexdigest() == FONT_SHA256,
            "condensed_fonts_ready": condensed_fonts_ready(),
            "layout_spacing_supported": native_renderer_available(),
            # Binary presence does not mean the SteamOS game actually loads it.
            "experimental_config_readable": (
                native_hud_path().is_file()
                and bool(native_hud_path().stat().st_mode & 0o004)
            ),
            "short_launcher_ready": short_launcher_ready(),
            "short_launch_option": short_launch_option(),
            "experimental_launch_option": (
                "env VK_ADD_LAYER_PATH=" + shlex.quote(str(experimental_manifest().parent))
                + " VK_INSTANCE_LAYERS=" + EXPERIMENTAL_LAYER_NAME
                + " DISABLE_MANGOHUD=1"
                + " MANGOHUD_CONFIGFILE=" + shlex.quote(str(native_hud_path()))
                + " %command%" if native_renderer_available() else ""
            ),
            "tdp_note": ("TDP: " + str(getattr(self, "_tdp_last_value", None)) + "W · " +
                         getattr(self, "_tdp_last_source", "") if
                         getattr(self, "_tdp_last_value", None) is not None else
                         "TDP -- · limit reading unavailable."),
            "power_note": "CPU/GPU sensor power is not the same as total system battery draw."
        }
