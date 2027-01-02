"""Discover games and configure their optional FidelityFX frame telemetry."""
import argparse
from contextlib import contextmanager
from dataclasses import dataclass
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import stat
import struct
import tempfile
import time
from itertools import islice

DLL = 'amd_fidelityfx_framegeneration_dx12.dll'
BACKUP = 'amd_fidelityfx_framegeneration_dx12.claw-original.dll'
COMBINED = 'amd_fidelityfx_dx12.dll'
COMBINED_BACKUP = 'amd_fidelityfx_dx12.claw-original.dll'
UPSCALER = 'amd_fidelityfx_upscaler_dx12.dll'
SUPPORTED_DLLS = {DLL, COMBINED}
DETECTABLE_DLLS = SUPPORTED_DLLS | {UPSCALER}
BACKUP_TARGETS = {BACKUP: DLL, COMBINED_BACKUP: COMBINED}
PREVIOUS_PROXIES = {
    'acfa83fa60184e34692d1916deefec5440c59f5284ed2b8ac38d26a5aaa629c9',  # v0.4.38
    '9118433637cdbf218c98b85b379e163b218e4da7ccc1d117c80f4558f893d486',  # v0.4.37
    '9d4c16785ced38306459262c7fb1a4cf7502daa1fc821f7d961f5224d9fc427a',  # v0.4.36
    'c7c2fca5cb1f4439c8acb3a89247221c9745a471302f5dd9dbdf4050c6aba426',  # v0.4.35
    '08b08c73dc7de83bbccce93fb81fd57d0e8cde62334de843759957fbdeb0abf9',  # v0.4.34
    'daca6693d3c500ea7cb36aaacc30b6d1a2b7e9c55d82dd2cc9d90eac19887836',  # v0.4.33
    '250dff78806e1fa4fcdc38e3c9a6d57be9c8717ae31d5eff48f08ee84420e598',  # v0.4.32
    'f4543484c656c117f6ffa349f0234fe7c90e9c2bc19b21320732ba7c0f3863b0',  # v0.4.31
    '72d91b58a8af441ecdeed5374d1977ece621fb638e6ccfa05d018b58fbecbb01',  # v0.4.30
    'd7c5f86b2e2e20e7548b9d2885c9f22d7f93393d028fdba158f4f0eee0430502',  # v0.4.29
    'be385bcc2236f4c7f419e662de6fb08c02947315c96af93426ae1a6c261a401d',  # v0.4.28
    'd4336bb00ddf90bbeea63894fbd9272c8aad11928770d0c6a71df1185e1370d7',  # v0.4.27
    'f0e26599dbca42d8d2b55207d38b6eebd2a157a5995870e7d7db22b94ed46444',  # v0.4.26
    '23951cccc6b80c13bef8068630e9a47f232bc2fe83dbcde6c3b68af403c6cd50',  # v0.4.25
    '82a6d565a0fd136133c992333a21233df24c91196507c0a0cd465a6a48d90f49',
    '72b99cdf02b386d17596c4237b95186863deec21cd8842675d61d22c65fe7126',
    'b82830125193401ed3a9a4b7eb746ed5bfbc125be165d61cff4a59f3fba418bc',
    '1eb61c2bec7d183906add79cd6ca0150d41af670019dc4eef4d25ab875c5575f',
    '1a6db744c15fc10ca0ece88da8f89948da848ff494e24ced8b7f1558d1dfd20f',
    'c6008bf23388711555a954a2a3e33088abe891977218123e474a375e770953cc',
    'b1d6ec2615f336c6074beb4ef71afa5f2c43c1d735eb0b9d02793ec9bf7f0570',
    '53484b853f60d95fa13655759e16427625cfbbc26ffb1a49ad3395647442f49d',
    '89b16b63a934f657fbd8dc8470331a6bd745a1e5f7cfad7d63edc591a948b1f5',
    '0c172ac89404495b3e79459fe217d1ab645cb1e9233323de5141f033705dad53',
    '002948265d0ed95fdb543eed271c2bcb3bfc369ddaa098ff90257a824d25c734',
    '5005f4ea1a2842542aa2f1b9b1d39c2f9c00f1a0d5c7e8296ccb3f6b94a466c2',
}
REQUIRED_EXPORTS = {b'ffxCreateContext', b'ffxDestroyContext', b'ffxConfigure', b'ffxQuery', b'ffxDispatch'}
KV_TOKEN = re.compile(r'//[^\r\n]*|"(?:\\.|[^"\\])*"|[{}]|[^\s{}"]+')


def read_keyvalues(path):
    with path.open(encoding='utf-8-sig') as file:
        content = file.read(2_000_001)
    if len(content) > 2_000_000:
        raise ValueError('Steam library data is too large.')
    tokens = iter(token for token in KV_TOKEN.findall(content) if not token.startswith('//'))

    def decode(token):
        return re.sub(r'\\(["\\])', r'\1', token[1:-1]) if token.startswith('"') else token

    def block(depth):
        if depth > 24:
            raise ValueError('Invalid Steam library data.')
        out = {}
        for key in tokens:
            if key == '}' and depth:
                return out
            if key in ('{', '}'):
                raise ValueError('Invalid Steam library data.')
            value = next(tokens, None)
            if value is None or value == '}':
                raise ValueError('Invalid Steam library data.')
            out[decode(key).lower()] = block(depth + 1) if value == '{' else decode(value)
        if depth:
            raise ValueError('Invalid Steam library data.')
        return out

    return block(0)


def steam_roots(home):
    seen = set()
    for path in ('.local/share/Steam', '.steam/steam', '.steam/root',
                 '.var/app/com.valvesoftware.Steam/.local/share/Steam'):
        root = (home / path).resolve()
        if root.is_dir() and root not in seen:
            seen.add(root)
            yield root


def steam_library_apps(roots):
    for root in roots:
        apps = root / 'steamapps'
        if apps.is_dir():
            yield apps.resolve()
        try:
            libraries = read_keyvalues(apps / 'libraryfolders.vdf').get('libraryfolders', {})
            for key, record in libraries.items():
                if key.isdecimal():
                    path = record.get('path', '') if isinstance(record, dict) else record
                    if Path(path).is_absolute():
                        yield (Path(path) / 'steamapps').resolve()
        except (OSError, ValueError, AttributeError):
            continue


def read_shortcuts(path):
    """Read Steam's binary KeyValues shortcut records without modifying them."""
    with path.open('rb') as file:
        data = file.read(2_000_001)
    if len(data) > 2_000_000:
        raise ValueError('Steam shortcut data is too large.')
    stream = io.BytesIO(data)

    def cstring():
        start = stream.tell()
        end = data.find(b'\0', start)
        if end < 0:
            raise ValueError('Invalid Steam shortcut data.')
        stream.seek(end + 1)
        return data[start:end].decode('utf-8', errors='replace')

    def block(depth=0):
        if depth > 16:
            raise ValueError('Invalid Steam shortcut data.')
        result = {}
        while kind := stream.read(1):
            if kind in (b'\x08', b'\x0b'):
                return result
            key = cstring().lower()
            if kind == b'\x00':
                value = block(depth + 1)
            elif kind == b'\x01':
                value = cstring()
            elif kind == b'\x02':
                raw = stream.read(4)
                if len(raw) != 4:
                    raise ValueError('Truncated Steam shortcut.')
                value = int.from_bytes(raw, 'little')
            else:
                raise ValueError('Unsupported Steam shortcut field.')
            result[key] = value
        if depth:
            raise ValueError('Truncated Steam shortcut.')
        return result

    shortcuts = block().get('shortcuts', {})
    return shortcuts.values() if isinstance(shortcuts, dict) else ()


@dataclass(frozen=True)
class Game:
    appid: str
    name: str
    source: str
    path: Path | None


def game_id(value):
    return (isinstance(value, str) and 1 <= len(value) <= 10 and value.isascii()
            and value.isdecimal() and not value.startswith('0') and int(value) <= 0xffffffff)


def clean_name(name):
    return ' '.join(''.join(c if c.isprintable() else ' ' for c in name).split())[:80]


def discover_games(home, app_filter=None):
    roots = list(steam_roots(home))
    games = set()
    for apps in set(steam_library_apps(roots)):
        manifests = [apps / f'appmanifest_{app_filter}.acf'] if app_filter else apps.glob('appmanifest_*.acf')
        for manifest in manifests:
            appid = manifest.stem.removeprefix('appmanifest_')
            if not game_id(appid):
                continue
            try:
                app = read_keyvalues(manifest).get('appstate', {})
                name = app.get('installdir', '')
                if app.get('appid') != appid or not name or Path(name).name != name or name in ('.', '..'):
                    continue
                common = (apps / 'common').resolve(strict=True)
                location = (common / name).resolve(strict=True)
                if location.is_dir() and location.is_relative_to(common):
                    label = app.get('name')
                    games.add(Game(appid, clean_name(label if isinstance(label, str) else name) or appid,
                                   'Steam', location))
            except (OSError, ValueError, AttributeError, TypeError, RuntimeError):
                continue
    for root in roots:
        for path in (root / 'userdata').glob('[0-9]*/config/shortcuts.vdf'):
            try:
                for record in read_shortcuts(path):
                    if not isinstance(record, dict):
                        continue
                    appid = str(record.get('appid', ''))
                    name, exe = record.get('appname'), record.get('exe')
                    if not game_id(appid) or (app_filter and appid != app_filter) or not isinstance(name, str):
                        continue
                    location = Path(exe.strip('"')) if isinstance(exe, str) else None
                    if not location or not location.is_absolute() or location.suffix.lower() != '.exe':
                        location = None
                    games.add(Game(appid, clean_name(name) or appid, 'Non-Steam', location))
            except (OSError, ValueError):
                continue
    return sorted(games, key=lambda game: (game.name.casefold(), game.source, int(game.appid), str(game.path)))


def backup_name(name):
    return name[:-4] + '.claw-original.dll'


def folder_modules(folder, files=None):
    """Recognize the two DX12 API families, not unrelated AMD effects."""
    if files is None:
        files = [entry.name for entry in folder.iterdir()]
    names = {}
    for name in files:
        key = name.casefold()
        if key not in DETECTABLE_DLLS and key not in BACKUP_TARGETS:
            continue
        if key in names:
            raise ValueError('Ambiguous AMD DLL capitalization. Check the game files.')
        names[key] = name
    out = []
    for key in DETECTABLE_DLLS:
        backup_key = backup_name(key)
        name = names.get(key)
        if name is None and backup_key in names:
            name = names[backup_key][:-len('.claw-original.dll')] + '.dll'
        if name is not None:
            out.append(folder / name)
    return out


def choose_module(paths, loaded=False):
    modules = sorted(set(paths))
    framegen = [path for path in modules if path.name.casefold() in SUPPORTED_DLLS]
    # The split upscaler commonly resides beside the split FG DLL. It is not
    # another Frame Generation target and never receives our adapter.
    if len(framegen) == 1:
        return framegen[0]
    if len(framegen) > 1:
        raise ValueError('Multiple AMD FSR Frame Gen DLLs ' + ('are loaded.' if loaded else 'found.')
                         + ' Check again after closing other instances and enabling the intended FSR mode.')
    return modules[0] if len(modules) == 1 else None


def find_dll(path, automatic, home):
    if path.name.casefold() in DETECTABLE_DLLS | BACKUP_TARGETS.keys():
        if path.is_symlink() or not path.is_file():
            raise ValueError('Select a regular AMD Frame Gen DLL.')
        name = path.name if path.name.casefold() in DETECTABLE_DLLS else (
            path.name[:-len('.claw-original.dll')] + '.dll')
        return path.parent.resolve(strict=True) / name
    path = path.resolve(strict=True)
    if path.is_file():
        if path.suffix.lower() != '.exe':
            raise ValueError('Select the game EXE or its AMD Frame Gen DLL.')
        path = path.parent
    # Never search an entire home directory or mount from a wrapper shortcut.
    if not path.is_dir() or (automatic and (path == path.parent or home.is_relative_to(path))):
        raise ValueError('The game folder could not be identified.')
    found = set()
    for index, (directory, subdirs, files) in enumerate(os.walk(path)):
        folder = Path(directory)
        if index >= 512:
            raise ValueError('Turn on FSR Frame Generation in the game and check again to identify the loaded DLL.')
        if len(folder.relative_to(path).parts) >= 5:
            subdirs.clear()
        else:
            subdirs[:] = [sub for sub in subdirs if not sub.startswith('.')]
        found.update(folder_modules(folder, files))
    result = choose_module(found)
    if result:
        return result
    raise ValueError('No AMD FidelityFX DX12 DLL found.')


def find_dll_folder(path, automatic, home):
    return find_dll(path, automatic, home).parent


def launch_ids(appid):
    number = int(appid)
    if number < 2**31:
        return (appid,)
    return (appid, str(number - 2**32), str((number << 32) | 0x02000000))


def steam_processes(proc=Path('/proc')):
    for process in proc.iterdir():
        try:
            if process.name.isdecimal() and process.stat().st_uid == os.geteuid():
                yield process
        except OSError:
            continue


def process_matches(process, ids):
    try:
        with (process / 'environ').open('rb') as file:
            for entry in file.read(131072).split(b'\0'):
                key, _, value = entry.partition(b'=')
                if key in (b'SteamAppId', b'SteamGameId', b'STEAM_COMPAT_APP_ID') and value in ids:
                    return True
    except OSError:
        pass
    return False



# Observation only: the published layer names and Renderer status contract
# below are documented external interfaces, not an FPS counting interface.
# https://git.lsfg-vk.dev/lsfg-vk/tree/lsfg-vk-layer/CMakeLists.txt
# https://github.com/eugeniosegala/MAKO/blob/main/engine/docs/RUNTIME-TRANSITIONS.md#context-records
XESS_FG = 'libxess_fg.dll'
XESS_SR = {'libxess.dll','libxess_dx11.dll'}
XESS_BACKUP = 'libxess_fg.claw-original.dll'
# Official Intel SDK releases (SHA-256 of bin/libxess_fg.dll). Never guess an
# unknown DLL's ABI, or replace a game/mod-provided implementation.
XESS_ORIGINALS = {
    '7fa2116e987a6fcc621e7be791461ca49988490ee3a4bc008ebb9796a057e1db': '211',  # SDK 2.1.0
    'e042a111df5e4d3e5fe9d1779b54890f42a54d3ea47487673b07003b931f2568': '211',  # SDK 2.1.1
    'ec5e0c65e075570c6ede72618bb666d0be0c2e10b2ea9762c0fe8cb8e375ab27': '302',  # SDK 3.0.2
}
# Keep prior *verified, published* observer hashes here on version bumps so
# users can restore or update without an obsolete installer.
PREVIOUS_XESS_PROXIES = {
    '7f22539718f12afe8ba70db38304bb27d5fbe35188686a79b578e85bac9836d2',  # v0.4.38 SDK 2.1
    'c70febeea7c32e4a8498981d41a461f9b57dd324428e271dee5fddb36fa42068',  # v0.4.38 SDK 3.0.2
    '539c7e0d2aa198b9ac165f0f02acdffa8b0d72799ccc1a6ab0855b4095ec8c21',  # v0.4.37 SDK 2.1
    '72d6939b5a2c6652dee1ff861a379d101c4f198780fe0adb66f522f7eaecd2ac',  # v0.4.37 SDK 3.0.2
    'e86c3d74bbf97b619891897aa8bcefb2116faefbaad86ee7fda00c2aabe29dc5',  # v0.4.36 SDK 2.1
    '233cf3ec8eac88e6580622074b6f1ebaeaff346697e0f9cc917a2f0ed9c071aa',  # v0.4.36 SDK 3.0.2
    '27aa8de2676af4148f4a64e7b2f0c89cfdc2c370057cabb4764216bbc9ee0418',  # v0.4.35 SDK 2.1
    'e26531bf2e526e65d3ca49863c50fc627f6f65cf473461cebfeb32ae20f705f6',  # v0.4.35 SDK 3.0.2
    'd860b7bf02926f0dc940aedea8037957d2923d08446dc533fbb76c2c8fa82535',  # v0.4.34 SDK 2.1
    'ed1b66ea9676e5b7162693932bccd858547371384443cde25204f8dfda24d708',  # v0.4.34 SDK 3.0.2
}
XESS_WIRE = struct.Struct('<IIQ')
XESS_EVENT = struct.Struct('<QQII')
XESS_WIRE_SIZE = XESS_WIRE.size + 256 * XESS_EVENT.size

# Independent diagnostics, not telemetry; exact same-user launcher session.
XESS_DIAGNOSTIC=struct.Struct('<24I')
XESS_DIAGNOSTIC_SIZE=XESS_DIAGNOSTIC.size
XESS_DIAGNOSTIC_MAGIC=0x31444758
XESS_ORIGINAL_STATES=('waiting','loaded','path-error','load-failed','wrong-module')
XESS_RELAY_STATES=('waiting','ready','bad-environment','already-owned','open-failed','bad-size','map-failed','view-failed')
XESS_CAPTURE_REASONS=('waiting','no-relay','ambiguous-contexts','no-swapchain','wrong-context',
                      'dxgi-count-failed','baseline','no-new-present','sdk-status-failed','count-mismatch',
                      'invalid-sdk-status','accepted','enable-reset','destroyed','query-interface-failed','swapchain-failed')


def xess_relay_path(env):
    raw=env.get(b'CLAW_XESS_FILE')
    if not raw:return None
    path=Path(os.fsdecode(raw))
    if (not path.is_absolute() or path.parent.name!='claw-framegen'
            or not re.fullmatch(r'xess\.[A-Za-z0-9]{8}',path.name)):
        return None
    return path


# Linux Wine can map a PE's code into anonymous executable pages while
# retaining the named file only as a read-only data mapping. The session's
# observer is stronger evidence: its actual writable, shared mmap of the
# exact launcher-created relay inode, rather than a path in inherited env.
MAX_XESS_MAPS_BYTES = 16 * 1024 * 1024


def file_identity(st):
    return (os.major(st.st_dev), os.minor(st.st_dev), st.st_ino)


def xess_session_identity(path,uid,size):
    try:
        if path is None:return None
        st=path.lstat()
        if stat.S_ISREG(st.st_mode) and st.st_uid==uid and st.st_size==size:
            return file_identity(st)
    except OSError:
        pass
    return None


def shared_mapping_identity(fields):
    # Compare device + inode, not path spelling (e.g. /home vs /var/home
    # or paths rewritten by Proton's mount namespace). MAP_PRIVATE cannot
    # publish data back to this file.
    if len(fields)!=6 or len(fields[1])!=4 or fields[1][1]!='w' or fields[1][3]!='s' or fields[4]=='0':
        return None
    try:
        major,minor=fields[3].split(':')
        return (int(major,16),int(minor,16),int(fields[4]))
    except ValueError:
        return None


MAX_XESS_MOUNTINFO_BYTES = 2 * 1024 * 1024


def proc_path_unescape(value):
    # procfs mountinfo encodes whitespace and backslashes as octal escapes.
    return re.sub(r'\\([0-7]{3})', lambda m: chr(int(m[1], 8)), value)


def btrfs_mapping_mount(process, mapped, device):
    """Confirm the mapping's superblock matches its process's Btrfs mount.

    Linux reports inode->i_sb->s_dev in both maps and mountinfo, whereas
    btrfs_getattr reports the per-subvolume root->anon_dev in stat(). See
    Linux fs/proc/task_mmu.c, fs/proc_namespace.c and fs/btrfs/inode.c.
    An inode number alone is not unique across Btrfs subvolumes.
    """
    matches=[]
    try:
        with (process/'mountinfo').open(encoding='utf-8',errors='surrogateescape') as file:
            total=0
            for line in file:
                total+=len(line)
                if total>MAX_XESS_MOUNTINFO_BYTES:return False
                before, sep, after=line.partition(' - ')
                fields=before.split()
                types=after.split()
                if not sep or len(fields)<6 or not types:continue
                mount=Path(proc_path_unescape(fields[4]))
                if not mount.is_absolute() or not mapped.is_relative_to(mount):continue
                try:
                    major,minor=map(int,fields[2].split(':'))
                except ValueError:
                    return False
                matches.append((len(mount.parts),types[0],(major,minor)))
        if not matches:return False
        deepest=max(item[0] for item in matches)
        # Multiple stacked mounts at the same path can be ambiguous. Do not
        # attribute a file through a different or conflicting filesystem.
        return all(fs=='btrfs' and dev==device for depth,fs,dev in matches if depth==deepest)
    except (OSError,ValueError):
        return False


def xess_shared_mapping_matches(process,fields,path,uid,size,session):
    """Bind the writable shared mapping to the exact launcher session file."""
    identity=shared_mapping_identity(fields)
    if identity is None or session is None:return False
    if identity==session:return True
    # Unequal device IDs are only recoverable if the mapped inode agrees.
    if identity[2]!=session[2] or path is None:return False
    raw=fields[5]
    if not raw.startswith('/') or raw.endswith(' (deleted)'):return False
    mapped=Path(raw)
    if mapped.name!=path.name or mapped.parent.name!='claw-framegen' or '..' in mapped.parts:return False
    try:
        start,end=map(lambda n:int(n,16),fields[0].split('-'))
        if end-start<size or int(fields[2],16)!=0:return False
    except ValueError:
        return False
    # If procfs permits dereferencing map_files, this is the mapped file itself,
    # including the Btrfs subvolume's stat identity. A mismatching result
    # must never be overridden by a lookup of the current pathname.
    if re.fullmatch(r'[0-9a-fA-F]+-[0-9a-fA-F]+',fields[0]):
        try:
            st=(process/'map_files'/fields[0]).stat()
            return stat.S_ISREG(st.st_mode) and st.st_uid==uid and st.st_size==size and file_identity(st)==session
        except (PermissionError,FileNotFoundError):
            pass
        except OSError:
            return False
    # Unprivileged map_files dereference is often denied. On Btrfs, prove
    # the device discrepancy against that process's mountinfo, then compare
    # the current mapped path *in its mount namespace* to the launcher's
    # regular file (full device, inode, owner, size). No pathname-only,
    # inode-only, deleted file, non-Btrfs or MAP_PRIVATE fallback.
    if not btrfs_mapping_mount(process,mapped,identity[:2]):return False
    namespaced=process/'root'/str(mapped).lstrip('/')
    return xess_session_identity(namespaced,uid,size)==session and xess_session_identity(path,uid,size)==session


def mapped_fields(process):
    with (process/'maps').open(encoding='utf-8',errors='surrogateescape') as file:
        total=0
        for line in file:
            total+=len(line)
            if total>MAX_XESS_MAPS_BYTES:break
            fields=line.rstrip('\n').split(maxsplit=5)
            if len(fields)==6 and fields[4]!='0':
                yield fields


def external_game_environment_matches(env,ids):
    original=env.get(b'UMU_STEAM_GAME_ID')
    if original and original not in (b'0',b'0x0'):
        return original in ids
    return any(env.get(key) in ids for key in
               (b'SteamAppId',b'SteamGameId',b'STEAM_COMPAT_APP_ID'))


def sanitize_xess_diagnostic(value):
    """Only numeric ABI fields and published state names cross the helper RPC."""
    if not isinstance(value,dict):return None
    stage=value.get('stage')
    if stage in ('missing-environment','invalid-environment','missing-file','invalid-file',
                 'reading','waiting-entrypoint','unattributed'):
        return {'stage':stage}
    if stage!='observed':return None
    result={'stage':'observed'}
    for key,states in (('original',XESS_ORIGINAL_STATES),('relay',XESS_RELAY_STATES),
                       ('reason',XESS_CAPTURE_REASONS)):
        state=value.get(key)
        if state not in states:return None
        result[key]=state
    signed=('swapchain_result','present_id_result','enable_result','sdk_return','sdk_interpolation','count_result')
    unsigned=('calls','last_ordinal','original_error','relay_error','swapchain_calls','present_id_calls',
              'enable_calls','accepted','rejected','delta','sdk_frames','sdk_enabled','requested_enabled')
    for key in signed+unsigned:
        number=value.get(key)
        lo,hi=(-2**31,2**31-1) if key in signed else (0,2**32-1)
        if type(number) is not int or not lo<=number<=hi:return None
        result[key]=number
    if result['last_ordinal']>69:return None
    return result


def xess_observer_diagnostic(env,uid,expected_session=None):
    """Expose bounded adapter activity; never derive FPS from this mapping."""
    path=xess_relay_path(env)
    if not path:
        return {'stage':'missing-environment' if not env.get(b'CLAW_XESS_FILE') else 'invalid-environment'}
    path=path.with_name(path.name+'.diag')
    fd=None
    try:
        fd=os.open(path,os.O_RDONLY|os.O_NONBLOCK|os.O_CLOEXEC|os.O_NOFOLLOW)
        st=os.fstat(fd)
        if (not stat.S_ISREG(st.st_mode) or st.st_uid!=uid or st.st_size!=XESS_DIAGNOSTIC_SIZE
                or (expected_session is not None and file_identity(st)!=tuple(expected_session))):
            return {'stage':'invalid-file'}
        for _ in range(3):
            before=os.pread(fd,4,4)
            data=os.pread(fd,XESS_DIAGNOSTIC_SIZE,0)
            after=os.pread(fd,4,4)
            if len(data)!=XESS_DIAGNOSTIC_SIZE or len(before)!=4 or before!=after:continue
            values=XESS_DIAGNOSTIC.unpack(data)
            if values[1]%2 or before!=struct.pack('<I',values[1]):continue
            break
        else:return {'stage':'reading'}
        if not any(values):return {'stage':'waiting-entrypoint'}
        (magic,_,calls,last_ordinal,original,original_error,relay,relay_error,swapchain_calls,
         swapchain_result,present_id_calls,present_id_result,enable_calls,enable_result,accepted,
         rejected,reason,delta,sdk_frames,sdk_return,sdk_interpolation,sdk_enabled,count_result,
         requested_enabled)=values
        if (magic!=XESS_DIAGNOSTIC_MAGIC or last_ordinal>69 or original>=len(XESS_ORIGINAL_STATES)
                or relay>=len(XESS_RELAY_STATES) or reason>=len(XESS_CAPTURE_REASONS)):
            return {'stage':'invalid-file'}
        # Signed SDK/HRESULT values are kept exact; no arbitrary process text or
        # paths enter the frontend. A diagnostic can report rejected groups.
        signed=lambda n:n if n<0x80000000 else n-0x100000000
        return {'stage':'observed','calls':calls,'last_ordinal':last_ordinal,
                'original':XESS_ORIGINAL_STATES[original],'original_error':original_error,
                'relay':XESS_RELAY_STATES[relay],'relay_error':relay_error,
                'swapchain_calls':swapchain_calls,'swapchain_result':signed(swapchain_result),
                'present_id_calls':present_id_calls,'present_id_result':signed(present_id_result),
                'enable_calls':enable_calls,'enable_result':signed(enable_result),
                'accepted':accepted,'rejected':rejected,'reason':XESS_CAPTURE_REASONS[reason],
                'delta':delta,'sdk_frames':sdk_frames,'sdk_return':signed(sdk_return),
                'sdk_interpolation':signed(sdk_interpolation),'sdk_enabled':sdk_enabled,
                'count_result':signed(count_result),'requested_enabled':requested_enabled}
    except FileNotFoundError:
        return {'stage':'missing-file'}
    except (OSError,ValueError,OverflowError,struct.error):
        return {'stage':'invalid-file'}
    finally:
        if fd is not None:os.close(fd)

def xess_relay(env, uid, now_ns=None, expected_session=None):
    """Read an observer ring, scoped to a same-user game's launcher env.
    Each record represents ONE accepted app Present group, not a per-frame time.
    """
    path=xess_relay_path(env)
    if not path:return None
    fd = None
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_CLOEXEC | os.O_NOFOLLOW)
        st = os.fstat(fd)
        if (not stat.S_ISREG(st.st_mode) or st.st_uid!=uid or st.st_size!=XESS_WIRE_SIZE
                or (expected_session is not None and file_identity(st)!=tuple(expected_session))):
            return None
        # A writer may update the guard between reads. Retry a bounded number
        # of times; a torn snapshot must never create a queued FPS reading.
        for _ in range(3):
            before=os.pread(fd,4,4)
            data=os.pread(fd,XESS_WIRE_SIZE,0)
            after=os.pread(fd,4,4)
            if len(data)!=XESS_WIRE_SIZE or len(before)!=4 or before!=after:continue
            magic,guard,last=XESS_WIRE.unpack_from(data)
            if guard%2 or before!=struct.pack('<I',guard):continue
            break
        else:return None
        if magic!=0x31474658 or not last:return None
        # Use full wall-clock precision after capturing the buffer, not the
        # truncated time from before a potentially lengthy /proc scan.
        now_ns=time.time_ns() if now_ns is None else now_ns
        points=[]
        for seq in range(max(1,last-255),last+1):
            stamp,actual,count,enabled=XESS_EVENT.unpack_from(data,16+((seq-1)%256)*24)
            if actual!=seq or not 1<=count<=4 or enabled not in (0,1) or (not enabled and count!=1):
                return None
            if stamp>now_ns or now_ns-stamp>2_000_000_000:
                continue
            if points and stamp<=points[-1][0]:
                return None
            points.append((stamp,count,enabled))
        if not points or now_ns-points[-1][0]>500_000_000:
            return None
        for i in range(len(points)-1,0,-1):
            if points[i][0]-points[i-1][0]>500_000_000 or points[i][2]!=points[i-1][2]:
                points=points[i:]
                break
        points=[p for p in points if points[-1][0]-p[0]<=1_000_000_000]
        state='inactive' if not points[-1][2] else 'active' if any(p[1]>1 for p in points) else 'detected'
        result={'status':state,'at':points[-1][0]/1e9,'enabled':bool(points[-1][2])}
        duration=(points[-1][0]-points[0][0])/1e9
        if duration>=.25:
            game=(len(points)-1)/duration
            output=sum(p[1] for p in points[1:])/duration
            if 0<game<=1000 and game<=output<=4000:
                result.update(game=game,output=output,generated=output-game)
        return result
    except (OSError,ValueError,OverflowError,struct.error):
        return None
    finally:
        if fd is not None: os.close(fd)


# A rejected DXGI/SDK group resets the ring in existing published observers.
# Treat only known transient reasons in an authenticated live session as a
# short interruption. A disabled/destroyed/ambiguous observer is not a gap.
XESS_TRANSIENT_REASONS = frozenset(('baseline','no-new-present','dxgi-count-failed',
    'sdk-status-failed','count-mismatch','invalid-sdk-status','accepted'))


def xess_transient_observation(env,uid):
    diagnostic=xess_observer_diagnostic(env,uid)
    if (diagnostic.get('stage')!='observed' or diagnostic.get('original')!='loaded'
            or diagnostic.get('relay')!='ready' or diagnostic.get('reason') not in XESS_TRANSIENT_REASONS):
        return False
    if diagnostic.get('enable_calls',0) and diagnostic.get('enable_result',-1)>=0 and not diagnostic.get('requested_enabled'):
        return False
    return True


def xess_relay_for_pid(pid, uid, proc=Path('/proc'), now_ns=None, expected_ticks=None, expected_session=None, appid=None, allow_transient=False):
    try:
        if type(pid) is not int or pid<1:return None
        process=proc/str(pid)
        if process.stat().st_uid!=uid:return None
        ticks=process_ticks(process)
        if not ticks or (expected_ticks is not None and ticks!=expected_ticks):return None
        with (process/'environ').open('rb') as file:
            env=dict(x.split(b'=',1) for x in file.read(131072).split(b'\0') if b'=' in x)
        if appid is not None and (not game_id(appid) or
                not external_game_environment_matches(env,{key.encode() for key in launch_ids(appid)})):
            return None
        session=xess_session_identity(xess_relay_path(env),uid,XESS_WIRE_SIZE)
        if session is None:return None
        # The trusted runtime helper already proved this PID/start identity's
        # writable shared mapping. Validate the same inode again on every
        # overlay poll rather than re-scanning lengthy Wine maps ten times/sec.
        if expected_session is not None:
            if expected_ticks is None or session!=tuple(expected_session):return None
        elif not any(xess_shared_mapping_matches(process,fields,xess_relay_path(env),uid,XESS_WIRE_SIZE,session) for fields in mapped_fields(process)):
            return None
        result=xess_relay(env,uid,now_ns,expected_session=session)
        if allow_transient and (result is None or (result.get('enabled') and 'game' not in result)):
            # An authenticated relay can briefly be empty while the observer
            # reacquires a verified contiguous window. Do not treat invalid
            # process/inode identity, observer stop or FG disable as a gap.
            if xess_transient_observation(env,uid):
                if result is None:result={'status':'detected','enabled':True,'waiting':True}
            elif result is not None:
                # A warm-up sample alone is not permission to retain an earlier
                # rate across a confirmed reset or unknown diagnostic state.
                result={**result,'allow_hold':False}
        if (process_ticks(process)!=ticks or process.stat().st_uid!=uid
                or xess_session_identity(xess_relay_path(env),uid,XESS_WIRE_SIZE)!=session):
            return None
        return result
    except (OSError,ValueError,TypeError):
        return None


LSFG_LAYER = re.compile(r'^liblsfg-vk(?:-layer)?(?:\.x86)?\.so(?:\.[0-9]+)*$')
MAKO_LAYER = re.compile(r'^libmako-render\.so(?:\.[0-9]+)*$')
MAKO_RECORD = re.compile(r'([1-9][0-9]*)-([1-9][0-9]*)-frame-generation-([0-9]+)\.json')
MAKO_PHASES = {'active', 'debouncing', 'preparing', 'draining', 'failed',
               'swapchain-recreation', 'process-restart'}
MAX_EXTERNAL_PROCESSES = 64
MAX_EXTERNAL_RECORDS = 256
MAX_EXTERNAL_JSON = 64 * 1024


def process_ticks(process):
    try:
        # Field 2 (comm) may contain spaces and parentheses.
        values = (process / 'stat').read_bytes().rsplit(b')', 1)[1].split()
        ticks = int(values[19])
        return ticks if ticks > 0 else None
    except (OSError, IndexError, ValueError):
        return None


def external_game_processes(appid, proc):
    ids = {key.encode() for key in launch_ids(appid)}
    # Scope the work to game processes, not the entire system's maps.
    # UMU preserves the original Steam shortcut identity in this variable.
    for process in islice(steam_processes(proc), 4096):
        try:
            with (process / 'environ').open('rb') as file:
                env = dict(item.split(b'=', 1) for item in file.read(131072).split(b'\0') if b'=' in item)
            if not external_game_environment_matches(env,ids):
                continue
            # MAKO's model host inherits Steam variables; do not identify
            # the interpolation worker or helper apps as the game's renderer.
            if (process / 'comm').read_bytes().strip() == b'mako-fg-host':
                continue
            ticks = process_ticks(process)
            if ticks is None:
                continue
            layers=set()
            path=xess_relay_path(env)
            uid=os.geteuid()
            relay=xess_session_identity(path,uid,XESS_WIRE_SIZE)
            diagnostic_path=path.with_name(path.name+'.diag') if path else None
            diagnostic=xess_session_identity(diagnostic_path,uid,XESS_DIAGNOSTIC_SIZE)
            owns_relay=owns_diagnostic=False
            for fields in mapped_fields(process):
                mapped=fields[5].removesuffix(' (deleted)')
                if not mapped.startswith('/'):continue
                name=Path(mapped).name
                # Preserve native layer detection's executable-file rule.
                if 'x' in fields[1]:
                    if MAKO_LAYER.fullmatch(name):layers.add('mako')
                    if LSFG_LAYER.fullmatch(name):layers.add('lsfg-vk')
                # A non-executable named PE mapping in Wine is *detection*,
                # never confirmation of generation by itself.
                if name.casefold()==XESS_FG:layers.add('xess-fg')
                if name.casefold() in XESS_SR:layers.add('xess-sr')
                if not owns_relay and xess_shared_mapping_matches(process,fields,path,uid,XESS_WIRE_SIZE,relay):
                    owns_relay=True
                if not owns_diagnostic and xess_shared_mapping_matches(process,fields,diagnostic_path,uid,XESS_DIAGNOSTIC_SIZE,diagnostic):
                    owns_diagnostic=True
            if owns_relay or owns_diagnostic:layers.add('xess-fg')
            if layers and process_ticks(process)==ticks and process.stat().st_uid==uid:
                yield process,ticks,layers,env,relay if owns_relay else None,diagnostic if owns_diagnostic else None
        except (OSError, RuntimeError, ValueError):
            continue


def mako_status_directory(home, process, env):
    config = env.get(b'MAKO_CONFIG')
    if config:
        path = Path(os.fsdecode(config))
        if not path.is_absolute():
            path = process / 'cwd' / path
        return path.parent / 'runtime-state'
    xdg = env.get(b'XDG_CONFIG_HOME')
    if xdg and Path(os.fsdecode(xdg)).is_absolute():
        return Path(os.fsdecode(xdg)) / 'mako-render' / 'runtime-state'
    # Steam container's HOME may differ from the actual desktop user's HOME.
    selected_home = Path(os.fsdecode(env.get(b'HOME', os.fsencode(home))))
    return (selected_home if selected_home.is_absolute() else home) / '.config/mako-render/runtime-state'


def external_read(path, limit):
    fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_CLOEXEC | os.O_NOFOLLOW)
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode) or st.st_uid != os.geteuid() or st.st_size > limit:
            raise ValueError('Untrusted external status record.')
        data = os.read(fd, limit + 1)
        if len(data) > limit:
            raise ValueError('External status record exceeds limit.')
        return data
    finally:
        os.close(fd)


def mako_live_lock(path):
    # Status is transition-based, not a periodic heartbeat. The writer holds
    # a lifetime exclusive lock, so old *unchanged* records remain current
    # while that exact PID/starttime is alive and its record is still locked.
    # No creation, truncation or changes to status/lock files.
    try:
        fd = os.open(path.with_name(path.name + '.lock'),
                     os.O_RDONLY | os.O_NONBLOCK | os.O_CLOEXEC | os.O_NOFOLLOW)
        try:
            st = os.fstat(fd)
            if not stat.S_ISREG(st.st_mode) or st.st_uid != os.geteuid():
                return False
            try:
                fcntl.flock(fd, fcntl.LOCK_SH | fcntl.LOCK_NB)
            except BlockingIOError:
                return True
            return False
        finally:
            os.close(fd)
    except OSError:
        return False


def mako_contexts(home, process, ticks, env, now_ms):
    directory = mako_status_directory(home, process, env)
    try:
        for path in islice(directory.iterdir(), MAX_EXTERNAL_RECORDS):
            match = MAKO_RECORD.fullmatch(path.name)
            if not match or (int(match[1]), int(match[2])) != (int(process.name), ticks):
                continue
            try:
                data = json.loads(external_read(path, MAX_EXTERNAL_JSON))
                if not isinstance(data, dict) or data.get('schema_version') != 5:
                    continue
                context = int(match[3])
                if (type(data.get('pid')) is not int or data['pid'] != int(process.name)
                        or type(data.get('process_start_ticks')) is not int or data['process_start_ticks'] != ticks
                        or type(data.get('context')) is not int or data['context'] != context
                        or data.get('role') != 'frame-generation'
                        or data.get('phase') not in MAKO_PHASES
                        or type(data.get('frame_generation_active')) is not bool):
                    continue
                updated = data.get('updated_unix_ms')
                if (type(updated) is not int or updated <= 0 or updated > now_ms + 1000
                        or not mako_live_lock(path)):
                    continue
                applied = data.get('applied')
                if not isinstance(applied, dict) or type(applied.get('frame_generation_enabled')) is not bool:
                    continue
                model = applied.get('frame_generation_model')
                if model == 'mako-fg':
                    label = 'MAKO FG'
                elif model == 'lossless-scaling':
                    label = {'lsfg-3.1': 'MAKO LSFG 3.1', 'lsfg-4.0': 'MAKO LSFG 4.0',
                             'lsfg-4': 'MAKO LSFG 4.0'}.get(applied.get('lsfg_model'), 'MAKO LSFG')
                else:
                    label = 'MAKO'
                active = data['frame_generation_active']
                # Transitions can temporarily keep the applied state alive;
                # do not announce a verified active state for a contradictory
                # or failed record.
                status = 'active' if active and applied['frame_generation_enabled'] and data['phase'] == 'active' else (
                    'inactive' if not active else 'detected')
                # Only a steady Fixed applied policy has a nominal integer factor.
                # Allocated capacity, adaptive maximum and partitioned caps are NOT
                # current generation ratios. Never read a requested profile instead.
                mode = None
                factor = None
                if type(applied.get('adaptive')) is bool and type(applied.get('partitioned_real_fps')) in (int,float):
                    mode = ('adaptive' if applied['adaptive'] else
                            'partitioned' if applied['partitioned_real_fps'] > 0 else
                            'fixed' if applied['partitioned_real_fps'] == 0 else None)
                    if mode == 'fixed' and type(applied.get('multiplier')) is int and 2 <= applied['multiplier'] <= 5:
                        factor = applied['multiplier']
                if process_ticks(process) == ticks and process.stat().st_uid == os.geteuid():
                    yield label, status, mode, factor
            except (OSError, TypeError, ValueError, UnicodeError, RuntimeError):
                continue
    except OSError:
        return


def lsfg_nominal_factor(home, env):
    """Read only an explicit environment/profile selection (not actual delivery).

    Legacy Decky writes LSFG_PROCESS and a named game entry; v2 supports
    LSFGVK_PROFILE. Unnamed executable matching, ambiguous profiles and unknown
    config versions require an explicit user factor instead.
    """
    if (b'LSFGVK_ENV' in env and b'LSFG_LEGACY' in env) or (env.get(b'LSFGVK_PROFILE') and env.get(b'LSFG_PROCESS')):
        return None
    for flag, multiplier in ((b'LSFGVK_ENV', b'LSFGVK_MULTIPLIER'),
                             (b'LSFG_LEGACY', b'LSFG_MULTIPLIER')):
        if flag in env:
            raw = env.get(multiplier, b'2')
            return int(raw) if re.fullmatch(rb'[1-8]', raw) else None
    profiles = [(2, b'LSFGVK_PROFILE', b'LSFGVK_CONFIG', 'profile', 'name'),
                (1, b'LSFG_PROCESS', b'LSFG_CONFIG', 'game', 'exe')]
    for schema, selector, config_var, section, field in profiles:
        name = env.get(selector)
        if not name or len(name) > 160:
            continue
        try:
            import tomllib
            config = env.get(config_var)
            if config:
                path = Path(os.fsdecode(config))
                if not path.is_absolute():
                    return None
            else:
                xdg = env.get(b'XDG_CONFIG_HOME')
                process_home = Path(os.fsdecode(env.get(b'HOME', os.fsencode(home))))
                if not process_home.is_absolute():
                    process_home = home
                root = Path(os.fsdecode(xdg)) if xdg and Path(os.fsdecode(xdg)).is_absolute() else process_home / '.config'
                if schema == 2 and b'LSFGVK_FLATPAK' in env:
                    root = process_home / '.config'
                path = root / 'lsfg-vk/conf.toml'
            data = tomllib.loads(external_read(path, MAX_EXTERNAL_JSON).decode('utf-8'))
            if data.get('version') != schema:
                return None
            entries = data.get(section)
            if not isinstance(entries, list):
                return None
            matches = [item for item in entries if isinstance(item, dict) and item.get(field) == os.fsdecode(name)]
            if len(matches) != 1:
                return None
            factor = matches[0].get('multiplier', 2)
            return factor if type(factor) is int and 1 <= factor <= 8 else None
        except (OSError, ValueError, UnicodeError, ImportError, TypeError):
            return None
    return None


def detect_external_framegen(home, appid, proc=Path('/proc'), now_ms=None):
    """Separate external activation from measured FPS: no inferred counters."""
    if not game_id(appid):
        return []
    xess_now_ns=None if now_ms is None else now_ms*1_000_000
    now_ms = int(time.time() * 1000) if now_ms is None else now_ms
    mako_loaded = lsfg_loaded = False
    contexts = set()
    lsfg_factors = set()
    xess_sr=False
    xess_states=[]
    for process,ticks,layers,env,relay,diag in islice(external_game_processes(appid,proc),MAX_EXTERNAL_PROCESSES):
        if 'xess-sr' in layers:
            xess_sr=True
        if 'xess-fg' in layers:
            measured=xess_relay(env,os.geteuid(),xess_now_ns,expected_session=relay) if relay else None
            diagnostic=xess_observer_diagnostic(env,os.geteuid(),expected_session=diag)
            # An inherited env can name another process's (or old) diagnostic.
            # Do not attribute its observed counters without that process's
            # exact diagnostic mapping; absence/initialization remains useful.
            if not diag and diagnostic.get('stage')=='observed':
                diagnostic={'stage':'unattributed'}
            try:
                if process_ticks(process)==ticks and process.stat().st_uid==os.geteuid():
                    xess_states.append((int(process.name),ticks,measured,diagnostic,relay))
            except OSError:
                continue
        if 'mako' in layers:
            mako_loaded = True
            contexts.update(mako_contexts(home, process, ticks, env, now_ms))
        if 'lsfg-vk' in layers:
            lsfg_loaded = True
            # Explicit configured profile only; loaded layer is not proof of
            # active generation or that a live reload has finished.
            factor = lsfg_nominal_factor(home, env)
            lsfg_factors.add(factor)
    sources = []
    if mako_loaded:
        # Different live swapchain contexts can still coexist; enumerate
        # applied models rather than conflating MAKO's LSFG with standalone.
        if not contexts:
            contexts.add(('MAKO', 'detected', None, None))
        for label in sorted({label for label, _, _, _ in contexts}):
            entries = {(state, mode, factor) for name, state, mode, factor in contexts if name == label}
            states = {state for state, _, _ in entries}
            state = 'active' if states == {'active'} else 'inactive' if states == {'inactive'} else 'detected'
            source = {'provider': 'mako', 'label': label, 'status': state}
            if len(entries) == 1:
                _, mode, factor = next(iter(entries))
                if mode:
                    source['estimate_mode'] = mode
                if factor is not None:
                    source['estimate_multiplier'] = factor
            sources.append(source)
    if lsfg_loaded:
        source = {'provider': 'lsfg-vk', 'label': 'LSFG-VK', 'status': 'detected'}
        if len(lsfg_factors) == 1:
            factor = next(iter(lsfg_factors))
            if factor is not None:
                source['estimate_mode'] = 'fixed' if factor > 1 else 'disabled'
                source['estimate_multiplier'] = factor
        sources.append(source)
    if xess_sr:
        sources.append({'provider':'xess-sr','label':'XeSS Super Resolution','status':'detected'})
    if xess_states:
        verified_states=[v for _,_,v,_,_ in xess_states if v]
        source={'provider':'xess-fg','label':'XeSS Frame Generation','status':'detected'}
        if len(xess_states)==1:
            pid,ticks,_,diagnostic,relay=xess_states[0]
            source.update(pid=pid,ticks=ticks,diagnostic=diagnostic)
            if relay is not None:source['session']=list(relay)
            if len(verified_states)==1:
                source.update(status=verified_states[0]['status'],telemetry='queued')
        elif len(xess_states)>1:
            source['ambiguous']=True
        sources.append(source)
    return sources


def running_fsr_module(appid, proc=Path('/proc')):
    """Find a same-user live module, including launcher shortcuts."""
    ids = {key.encode() for key in launch_ids(appid)}
    modules = set()
    for process in steam_processes(proc):
        if not process_matches(process, ids):
            continue
        try:
            with (process / 'maps').open(encoding='utf-8', errors='surrogateescape') as file:
                mappings = file.read(4 * 1024 * 1024).splitlines()
            for line in mappings:
                fields = line.split(maxsplit=5)
                if len(fields) != 6:
                    continue
                path = Path(fields[5])
                if (path.name.casefold() in DETECTABLE_DLLS and path.is_absolute()
                        and path.is_file() and not path.is_symlink()):
                    modules.add(path.parent.resolve(strict=True) / path.name)
        except (OSError, RuntimeError):
            continue
    return choose_module(modules, loaded=True)


def running_fsr_folder(appid, proc=Path('/proc')):
    module = running_fsr_module(appid, proc)
    return module.parent if module else None


class GameRunning(ValueError):
    pass


def game_running(folder, appid, proc=Path('/proc')):
    names = {os.fsencode(item.name.lower()) for item in folder.iterdir() if item.suffix.lower() == '.exe'}
    ids = {key.encode() for key in launch_ids(appid)}
    for process in steam_processes(proc):
        if process_matches(process, ids):
            return True
        try:
            with (process / 'comm').open('rb') as file:
                name = file.read(32).strip().lower()
            if any(name == filename[:15] for filename in names):
                return True
        except OSError:
            pass
        try:
            with (process / 'maps').open(encoding='utf-8', errors='surrogateescape') as file:
                for line in file.read(4 * 1024 * 1024).splitlines():
                    fields = line.split(maxsplit=5)
                    if len(fields) != 6:
                        continue
                    mapped = Path(fields[5].removesuffix(' (deleted)'))
                    if (mapped.name.casefold() in DETECTABLE_DLLS | BACKUP_TARGETS.keys() | {XESS_FG,XESS_BACKUP}
                            and mapped.is_absolute() and mapped.parent.resolve() == folder):
                        return True
        except (OSError, RuntimeError):
            continue
    return False


def dll_digest(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return None
    if not stat.S_ISREG(info.st_mode) or not 2 <= info.st_size <= 128 * 1024 * 1024:
        raise ValueError('The game DLL or backup is not a supported regular file.')
    with path.open('rb') as file:
        if file.read(2) != b'MZ':
            raise ValueError('The game DLL or backup is not a Windows DLL.')
        file.seek(0)
        return hashlib.file_digest(file, 'sha256').hexdigest()


def looks_like_proxy(path):
    data = path.read_bytes()
    return (b'C\0L\0A\0W\0_\0F\0R\0A\0M\0E\0G\0E\0N\0_\0F\0I\0L\0E\0' in data
            and '.claw-original.dll'.encode('utf-16le') in data)


def verify_fsr_exports(path):
    """Return all named exports and ordinal bindings of a regular PE64 DLL.

    AMD's public 1.1.3 combined DX12 library and split SDK use five generic
    API entry points. Names alone are insufficient to replace a DLL safely:
    reject additional exports, unnamed ordinals or ambiguous bindings.
    """
    if not dll_digest(path):
        raise ValueError('The AMD DX12 DLL is missing.')
    data = path.read_bytes()
    try:
        def unpack(fmt, offset):
            return struct.unpack_from('<' + fmt, data, offset)

        pe, = unpack('I', 60)
        if data[pe:pe + 4] != b'PE\0\0':
            raise ValueError
        machine, sections = unpack('HH', pe + 4)
        optional_size, characteristics = unpack('HH', pe + 20)
        optional = pe + 24
        if (machine != 0x8664 or not characteristics & 0x2000 or not 1 <= sections <= 96
                or optional_size < 120 or unpack('H', optional)[0] != 0x20b):
            raise ValueError
        mappings = [unpack('IIII', optional + optional_size + 40 * i + 8) for i in range(sections)]

        def locate(rva, size):
            for _, address, raw_size, raw in mappings:
                delta = rva - address
                if 0 <= delta and delta + size <= raw_size and raw + delta + size <= len(data):
                    return raw + delta
            raise ValueError

        export_rva, export_size = unpack('II', optional + 112)
        if not export_rva or export_size < 40:
            raise ValueError
        directory = locate(export_rva, 40)
        base, functions, count, function_rva, names_rva, ordinal_rva = unpack('IIIIII', directory + 16)
        if not (functions == count == len(REQUIRED_EXPORTS)):
            raise ValueError
        names = unpack(f'{count}I', locate(names_rva, count * 4))
        ordinals = unpack(f'{count}H', locate(ordinal_rva, count * 2))
        addresses = unpack(f'{functions}I', locate(function_rva, functions * 4))
        if (sorted(ordinals) != list(range(functions)) or base + functions > 65536
                or any(not rva for rva in addresses)):
            raise ValueError
        found = {}
        for rva, ordinal in zip(names, ordinals):
            offset = locate(rva, 1)
            end = data.find(b'\0', offset, offset + 80)
            if end < 0:
                raise ValueError
            found[data[offset:end]] = base + ordinal
        if set(found) != REQUIRED_EXPORTS:
            raise ValueError
        return found
    except (struct.error, ValueError) as error:
        raise ValueError('The DLL does not expose exactly the supported AMD DX12 Frame Generation API.') from error


def stage_dll(source, destination):
    fd, name = tempfile.mkstemp(prefix='.claw-fsr-', dir=destination.parent)
    pending = Path(name)
    try:
        with os.fdopen(fd, 'wb') as file:
            with source.open('rb') as dll:
                shutil.copyfileobj(dll, file)
            os.fchmod(file.fileno(), stat.S_IMODE(source.stat().st_mode) & 0o777)
        return pending
    except BaseException:
        pending.unlink(missing_ok=True)
        raise


def game_bridge(folder, adapter, action, appid, module=DLL):
    if module.casefold() not in SUPPORTED_DLLS or Path(module).name != module:
        raise ValueError('Select a supported AMD Frame Gen DLL.')
    target = folder / module
    backup = folder / backup_name(module)
    # A backup can retain mixed case from a previous installation.
    for entry in folder.iterdir():
        if entry.name.casefold() == backup.name.casefold():
            if backup != entry and backup.exists():
                raise ValueError('Ambiguous AMD backup capitalization.')
            backup = entry
    with directory_lock(folder):
        if action != 'status' and game_running(folder, appid):
            raise GameRunning('Close the game to finish Frame Gen setup.')
        adapter_hash = dll_digest(adapter)
        if adapter_hash is None:
            raise ValueError('The Frame Gen adapter is missing from this installation.')
        proxies = PREVIOUS_PROXIES | {adapter_hash}
        active_hash, backup_hash = dll_digest(target), dll_digest(backup)
        active_proxy = active_hash in proxies
        for path, digest in ((target, active_hash), (backup, backup_hash)):
            if digest and digest not in proxies and looks_like_proxy(path):
                raise ValueError('Unrecognized Claw adapter detected. Repair the game files; no files were changed.')
        if active_proxy and (not backup_hash or backup_hash in proxies):
            raise ValueError('The original AMD DLL is missing. Repair or reinstall the game files.')
        if action in ('status', 'enable'):
            original = backup if active_proxy or not active_hash else target
            if (active_hash and not active_proxy) or (backup_hash and backup_hash not in proxies):
                try:
                    original_exports = verify_fsr_exports(original)
                    adapter_exports = verify_fsr_exports(adapter)
                    if original_exports != adapter_exports:
                        raise ValueError('Detected AMD FSR API uses incompatible export ordinals; no files were changed.')
                except ValueError:
                    # Older releases could accept a less strictly verified
                    # original. Do not trap an installed adapter in place.
                    if action == 'status' and (active_proxy or (not active_hash and backup_hash not in proxies)):
                        return 'restore_only'
                    raise
        if action == 'enable' and active_hash != adapter_hash:
            if not active_hash and (not backup_hash or backup_hash in proxies):
                raise ValueError('The AMD Frame Gen DLL is missing. Repair or reinstall the game files.')
            pending = stage_dll(adapter, target)
            try:
                if active_hash and not active_proxy:
                    # Advance the backup to the Steam-installed DLL, atomically.
                    # If the adapter rename fails, Steam's DLL is still live.
                    preserved = stage_dll(target, backup)
                    try:
                        os.replace(preserved, backup)
                    finally:
                        preserved.unlink(missing_ok=True)
                os.replace(pending, target)
            finally:
                pending.unlink(missing_ok=True)
            return 'enabled'
        if not active_hash and not backup_hash:
            raise ValueError('The AMD Frame Gen DLL was not found in this folder.')
        if action == 'disable':
            if active_proxy or (not active_hash and backup_hash and backup_hash not in proxies):
                os.replace(backup, target)
            return 'ready'
        if active_proxy:
            return 'enabled'
        return 'update' if backup_hash else 'ready'


def verify_xess_exports(path):
    """Complete PE64 export signature: named and ordinal-only bindings.
    Intel 2.1.x exposes 69 named functions; 3.0.2 has 26 noname entries.
    The original is independently pinned by official SDK hash.
    """
    if not dll_digest(path):
        raise ValueError('XeSS FG DLL missing.')
    data=path.read_bytes()
    try:
        def unpack(fmt, off):
            return struct.unpack_from('<'+fmt,data,off)
        pe,=unpack('I',60)
        if data[pe:pe+4]!=b'PE\0\0': raise ValueError
        machine,sections=unpack('HH',pe+4)
        optional_size,characteristics=unpack('HH',pe+20)
        optional=pe+24
        if machine!=0x8664 or not characteristics&0x2000 or not 1<=sections<=96 or optional_size<120 or unpack('H',optional)[0]!=0x20b:
            raise ValueError
        mappings=[unpack('IIII',optional+optional_size+40*i+8) for i in range(sections)]
        def locate(rva,size):
            for _,address,raw_size,raw in mappings:
                offset=rva-address
                if 0<=offset and offset+size<=raw_size and raw+offset+size<=len(data):
                    return raw+offset
            raise ValueError
        export_rva,export_size=unpack('II',optional+112)
        if not export_rva or export_size<40: raise ValueError
        base,functions,count,func_rva,names_rva,ordinal_rva=unpack('IIIIII',locate(export_rva,40)+16)
        if base!=1 or (functions,count) not in ((69,69),(57,31)): raise ValueError
        addresses=unpack(f'{functions}I',locate(func_rva,functions*4))
        names=unpack(f'{count}I',locate(names_rva,count*4))
        ordinals=unpack(f'{count}H',locate(ordinal_rva,count*2))
        if len(set(ordinals))!=count or max(ordinals)>=functions or any(not rva for rva in addresses):
            raise ValueError
        result={i+base:None for i in range(functions)}
        for rva,ordinal in zip(names,ordinals):
            offset=locate(rva,1)
            end=data.find(b'\0',offset,offset+160)
            if end<0: raise ValueError
            result[base+ordinal]=data[offset:end]
        if len(set(x for x in result.values() if x))!=count:
            raise ValueError
        if not {b'xefgSwapChainSetPresentId',b'xefgSwapChainGetLastPresentStatus',
                b'xefgSwapChainD3D12GetSwapChainPtr',b'xefgSwapChainDestroy'}<=set(result.values()):
            raise ValueError
        return result
    except (struct.error,ValueError) as error:
        raise ValueError('XeSS FG DLL export signature is not recognized.') from error


def xess_module_at(folder):
    matches=[]
    for entry in folder.iterdir():
        name=entry.name.casefold()
        if name in {XESS_FG,XESS_BACKUP}:
            if entry.is_symlink() or not entry.is_file():
                raise ValueError('XeSS FG module is not a regular file.')
            matches.append(entry)
    targets=[p for p in matches if p.name.casefold()==XESS_FG]
    backups=[p for p in matches if p.name.casefold()==XESS_BACKUP]
    if len(targets)>1 or len(backups)>1:
        raise ValueError('Ambiguous XeSS FG DLL capitalization.')
    if targets: return targets[0]
    return folder / (backups[0].name[:-len('.claw-original.dll')]+'.dll') if backups else None


def find_xess_module(home,appid,path=None,proc=Path('/proc')):
    ids={key.encode() for key in launch_ids(appid)}
    loaded=set()
    for process in islice(steam_processes(proc),4096):
        if not process_matches(process,ids): continue
        try:
            for fields in mapped_fields(process):
                mapped=Path(fields[5])
                if mapped.name.casefold()==XESS_FG and mapped.is_absolute() and mapped.is_file() and not mapped.is_symlink():
                    loaded.add(mapped.parent.resolve(strict=True)/mapped.name)
        except (OSError,RuntimeError): continue
    if len(loaded)>1: raise ValueError('Multiple XeSS FG DLLs loaded; close other instances.')
    if loaded: return loaded.pop(), True
    if path:
        root=path.resolve(strict=True)
        if root!=path: raise ValueError('Game folder changed. Check again.')
    else:
        locations={game.path for game in discover_games(home,appid)}
        if len(locations)!=1 or None in locations: return None,False
        root=locations.pop().resolve(strict=True)
    if root.is_file(): root=root.parent
    if not root.is_dir() or root==root.parent or home.is_relative_to(root):
        return None,False
    found=set()
    for index,(directory,subdirs,_) in enumerate(os.walk(root)):
        folder=Path(directory)
        if index>=512: raise ValueError('XeSS search exceeded safe bound; launch the intended game first.')
        if len(folder.relative_to(root).parts)>=5: subdirs.clear()
        else: subdirs[:]=[d for d in subdirs if not d.startswith('.')]
        module=xess_module_at(folder)
        if module: found.add(module)
    if len(found)>1: raise ValueError('Multiple XeSS FG DLLs found; launch the intended game to identify the loaded module.')
    return (found.pop() if found else None),False


def xess_game_bridge(folder, adapter_dir, action, appid, module=XESS_FG):
    if module.casefold()!=XESS_FG or Path(module).name!=module:
        raise ValueError('Select a supported XeSS FG DLL.')
    target=folder/module
    backup=folder/backup_name(module)
    real_module=xess_module_at(folder)
    if real_module and real_module!=target:
        raise ValueError('XeSS FG DLL changed. Check again.')
    for entry in folder.iterdir():
        if entry.name.casefold()==XESS_BACKUP:
            backup=entry
    with directory_lock(folder):
        if action!='status' and game_running(folder,appid):
            raise GameRunning('Close the game to finish XeSS FG telemetry setup.')
        adapter_paths={version:adapter_dir/f'libxess_fg_{version}.dll' for version in set(XESS_ORIGINALS.values())}
        adapters={digest:path for path in adapter_paths.values() if (digest:=dll_digest(path))}
        active, saved=dll_digest(target),dll_digest(backup)
        active_proxy=active in adapters or active in PREVIOUS_XESS_PROXIES
        # A known installed proxy can always be restored from a known SDK
        # original, even if a future package cannot instrument that SDK.
        if active_proxy and saved not in XESS_ORIGINALS:
            raise ValueError('Original Intel XeSS FG DLL missing or unrecognized. Repair the game files.')
        if active_proxy or active is None:
            original=backup
            original_hash=saved
        else:
            original=target
            original_hash=active
        version=XESS_ORIGINALS.get(original_hash)
        if not version:
            raise ValueError('This Intel XeSS FG DLL version is not verified for telemetry; files unchanged.')
        if action=='disable':
            if active_proxy or active is None:
                os.replace(backup,target)
            return 'ready'
        adapter=adapter_paths[version]
        if not dll_digest(adapter):
            if action=='status' and active_proxy:return 'restore_only'
            raise ValueError('XeSS telemetry adapter is missing from this installation.')
        if active_proxy and active==dll_digest(adapter):
            return 'enabled'
        # Distinct exact names and ordinals, including SDK3 private nonames.
        if verify_xess_exports(original)!=verify_xess_exports(adapter):
            if action=='status' and active_proxy:return 'restore_only'
            raise ValueError('Incompatible XeSS export signature; files unchanged.')
        if action=='enable':
            pending=stage_dll(adapter,target)
            try:
                if active and not active_proxy:
                    if saved and saved!=active:
                        raise ValueError('A different XeSS backup already exists; files unchanged.')
                    preserved=stage_dll(target,backup)
                    try: os.replace(preserved,backup)
                    finally: preserved.unlink(missing_ok=True)
                os.replace(pending,target)
            finally: pending.unlink(missing_ok=True)
            return 'enabled'
        return 'update' if saved else 'ready'


def xess_command(action,home,adapter_dir,appid,path=None,module=None):
    try:
        if action=='check':
            target,loaded=find_xess_module(home,appid,path)
        else:
            if not path or not path.is_absolute(): raise ValueError('Check current game first.')
            folder=path.resolve(strict=True)
            if folder!=path or not module or Path(module).name!=module or module.casefold()!=XESS_FG:
                raise ValueError('XeSS FG game folder changed. Check again.')
            target,loaded=folder/module,False
        if not target:
            return {'state':'unavailable','message':'No XeSS Frame Generation DLL found.'}
        try:
            state=xess_game_bridge(target.parent,adapter_dir,'status' if action=='check' else action,appid,target.name)
            return {'state':state,'folder':str(target.parent),'module':target.name,'loaded':loaded,
                    'provider':'XeSS FG'}
        except GameRunning: raise
        except (OSError,ValueError,RuntimeError) as error:
            if action!='check': raise
            return {'state':'unsupported','loaded':loaded,'provider':'XeSS FG','message':str(error)[:240]}
    except GameRunning as error:
        return {'state':'waiting','message':str(error)}
    except (OSError,ValueError,RuntimeError) as error:
        return {'state':'unavailable','message':str(error)[:240]}


@contextmanager
def directory_lock(folder):
    fd = os.open(folder, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=('check', 'enable', 'disable', 'external', 'xess-check', 'xess-enable', 'xess-disable'))
    parser.add_argument('home', type=Path)
    parser.add_argument('adapter', type=Path)
    parser.add_argument('--appid')
    parser.add_argument('--path', type=Path)
    parser.add_argument('--module')
    args = parser.parse_args()
    try:
        if not game_id(args.appid):
            raise ValueError('Launch a game from Steam or a Non-Steam shortcut first.')
        if args.action.startswith('xess-'):
            print(json.dumps(xess_command(args.action[5:],args.home,args.adapter.parent,args.appid,args.path,args.module)))
            return
        if args.action == 'external':
            print(json.dumps({'sources': detect_external_framegen(args.home, args.appid)}))
            return
        module = None
        loaded = False
        if args.action == 'check':
            module = running_fsr_module(args.appid)
            loaded = module is not None
            # The upscaler can be loaded before the user turns FG on. If an
            # FG-capable DLL is installed, report that (not yet loaded).
            if module is None or module.name.casefold() == UPSCALER:
                try:
                    if args.path:
                        location = args.path.resolve(strict=True)
                        if location != args.path:
                            raise ValueError('The game folder changed. Check the current game again.')
                        installed = choose_module(folder_modules(location))
                    else:
                        locations = {game.path for game in discover_games(args.home, args.appid)}
                        if len(locations) != 1 or None in locations:
                            raise ValueError('No FSR DX12 Frame Gen DLL found. Turn on FSR Frame Generation in the game and check again.')
                        installed = find_dll(locations.pop(), True, args.home)
                    if installed and (module is None or installed.name.casefold() in SUPPORTED_DLLS):
                        module, loaded = installed, False
                except (OSError, ValueError, RuntimeError):
                    if module is None:
                        raise
        if module is None:
            if args.path is None or not args.path.is_absolute():
                raise ValueError('Check the current game first.')
            folder = args.path.resolve(strict=True)
            if folder != args.path:
                raise ValueError('The game folder changed. Check the current game again.')
            if args.module:
                if Path(args.module).name != args.module or args.module.casefold() not in SUPPORTED_DLLS:
                    raise ValueError('Check the current game first.')
                module = folder / args.module
            else:
                module = choose_module(folder_modules(folder))
                if module is None:
                    raise ValueError('No AMD FidelityFX DX12 DLL found.')
        family = ('combined' if module.name.casefold() == COMBINED else
                  'upscaler' if module.name.casefold() == UPSCALER else 'split')
        if family == 'upscaler':
            if args.action != 'check':
                raise ValueError('The AMD upscaler DLL must not be modified.')
            result = {'state': 'unsupported', 'family': family, 'loaded': loaded,
                      'message': 'FSR upscaler DLL detected. It is not the Frame Generation API.'}
        else:
            action = 'status' if args.action == 'check' else args.action
            try:
                state = game_bridge(module.parent, args.adapter, action, args.appid, module.name)
                result = {'state': state, 'folder': str(module.parent), 'module': module.name,
                          'family': family, 'loaded': loaded}
            except GameRunning:
                raise
            except (OSError, ValueError, RuntimeError) as error:
                if args.action != 'check':
                    raise
                result = {'state': 'unsupported', 'family': family, 'loaded': loaded,
                          'message': ('AMD FidelityFX DLL detected, but telemetry setup is not compatible. '
                                      + str(error))[:240]}
    except GameRunning as error:
        result = {'state': 'waiting', 'message': str(error)}
    except (OSError, ValueError, RuntimeError) as error:
        result = {'state': 'unavailable', 'message': str(error)[:240]}
    print(json.dumps(result))


if __name__ == '__main__':
    main()
