"""Private, read-only local live HUD bridge (GPL-3.0-only)."""
import math
import os
import re
import socket
import stat
import struct
import time
from pathlib import Path

MAX_PACKET = 12000
STALE = 1.5
KEYS = set("fps.label fps.value fps.ms fps.average fps.low1 fps.game fps.generated fps.output cpu.label cpu.load cpu.temp cpu.clock cpu.power gpu.label gpu.load gpu.temp gpu.clock gpu.power gpu.junction gpu.fan gpu.voltage ram.label ram.value ram.game ram.swap vram.label vram.value vram.temp vram.clock battery.label battery.value battery.time battery.power battery.plugged tdp.label tdp.value tdp.reading time.value".split())
GRAPHS = {"graph", "graph.game", "graph.output", "graph.generated"}


def parse_packet(data, now=None):
    if len(data) > MAX_PACKET:
        raise ValueError("Oversized telemetry")
    lines = data.decode("utf-8").splitlines()
    if not lines or lines.pop(0) != "CLAWADV1":
        raise ValueError("Invalid protocol")
    fields = dict(line.split("\t", 1) for line in lines if "\t" in line)
    identity, stamp = fields.pop("identity"), int(fields.pop("at")) / 1000
    age = (time.time() if now is None else now) - stamp
    if not re.fullmatch(r"[1-9][0-9]{0,9}-[0-9]{1,24}", identity) or not -.5 <= age <= STALE:
        raise ValueError("Stale telemetry")
    readings = {k: v for k, v in fields.items() if k in KEYS and len(v) <= 160}
    graphs = {}
    for key in GRAPHS & fields.keys():
        parts = fields[key].split(",") if fields[key] else []
        if len(parts) > 120:
            raise ValueError("Oversized graph")
        points = [float(v) for v in parts]
        if any(not math.isfinite(x) or not 0 <= x <= 1e6 for x in points):
            raise ValueError("Invalid graph")
        graphs[key] = points
    return {"identity": identity, "at": stamp, "readings": readings, "graphs": graphs}


class Receiver:
    def __init__(self, path, uid):
        self.path = Path(path)
        self.uid = uid
        self.samples = {}
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM | socket.SOCK_NONBLOCK)
        try:
            self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_PASSCRED, 1)
            try:
                mode = self.path.lstat().st_mode
                if not stat.S_ISSOCK(mode):
                    raise OSError("Telemetry socket path occupied")
                self.path.unlink()
            except FileNotFoundError:
                pass
            self.sock.bind(str(self.path))
            if os.geteuid() == 0:
                os.chown(self.path, uid, -1)
            self.path.chmod(0o600)
            self.inode = self.path.stat().st_ino
        except Exception:
            self.sock.close()
            raise

    def close(self):
        self.sock.close()
        try:
            if self.path.lstat().st_ino == self.inode:
                self.path.unlink()
        except OSError:
            pass

    def sample(self, appid):
        from framegen_setup import launch_ids, process_matches
        now = time.time()
        ids = {x.encode() for x in launch_ids(appid)}
        for _ in range(64):
            try:
                data, creds, flags, _ = self.sock.recvmsg(MAX_PACKET, socket.CMSG_SPACE(12))
            except BlockingIOError:
                break
            if flags & (socket.MSG_TRUNC | socket.MSG_CTRUNC):
                continue
            identity = next((struct.unpack("3i", c[:12]) for level, kind, c in creds
                             if level == socket.SOL_SOCKET and kind == socket.SCM_CREDENTIALS and len(c) >= 12), None)
            if identity is None or identity[1] != self.uid:
                continue
            pid = identity[0]
            try:
                value = parse_packet(data, now)
                if len(self.samples) >= 32 and pid not in self.samples:
                    self.samples.pop(min(self.samples, key=lambda p: self.samples[p]["at"]))
                self.samples[pid] = value
            except (ValueError, KeyError, UnicodeError, OverflowError):
                continue
        self.samples = {pid: v for pid, v in self.samples.items() if now-v["at"] <= STALE}
        candidates = [(pid, sample) for pid, sample in self.samples.items()
                      if process_matches(Path("/proc") / str(pid), ids)]
        if not candidates:
            return None
        pid, sample = max(candidates, key=lambda x: x[1]["at"])
        return {**sample, "source": pid}


def estimate_policy(value):
    """Per-game explicit, opt-in interpretation of the measured HUD counter."""
    if not isinstance(value, dict):
        return {"basis": "off", "multiplier": 2}
    basis = value.get("basis")
    multiplier = value.get("multiplier")
    if basis not in ("off", "game", "output"):
        basis = "off"
    if type(multiplier) is not int or not 2 <= multiplier <= 8:
        multiplier = 2
    return {"basis": basis, "multiplier": multiplier,
            **({"provider": value["provider"]} if value.get("provider") in ("mako","lsfg-vk","xess-fg") else {})}


def external_estimate_factor(sources, policy):
    """Only one current source and a nominal fixed factor; never infer activation."""
    possible = [s for s in sources if s.get("provider")!="xess-sr" and s.get("status") in ("active", "detected")]
    if len(possible) != 1:
        return None
    source = possible[0]
    mode = source.get("estimate_mode")
    factor = source.get("estimate_multiplier")
    if source.get("provider") == "mako":
        # Public MAKO state verifies active configuration, not each output.
        if source.get("status") != "active" or mode != "fixed" or type(factor) is not int or not 2 <= factor <= 5:
            return None
    elif source.get("provider") == "lsfg-vk":
        # Loaded only, not verified active. Opting in is the user's explicit
        # assertion of a running Fixed profile; detected legacy factor wins.
        if mode == "disabled":
            return None
        if mode == "fixed" and type(factor) is int and 2 <= factor <= 8:
            pass
        else:
            factor = estimate_policy(policy)["multiplier"]
    elif source.get("provider") == "xess-fg":
        # Explicit user assertion only for a loaded, unobserved Intel runtime.
        # If SDK telemetry exists, prefer counts even when FG is disabled.
        if source.get("status")!="detected" or source.get("telemetry")=="queued" or source.get("ambiguous"):
            return None
        factor=estimate_policy(policy)["multiplier"]
        if not 2<=factor<=4:
            return None
    else:
        return None
    return source, factor


def estimate_external_framegen(sample, sources, policy):
    """Compute nominal FPS estimates, never synthesize per-frame timestamps.

    The native HUD counter may represent source or output depending on layer
    order, so its interpretation must be chosen by the user for this game.
    Classified internal FG always takes priority; do not combine providers.
    """
    policy = estimate_policy(policy)
    if sample.get("xess_queued") or policy["basis"] == "off":
        return sample
    chosen = external_estimate_factor(sources, policy)
    if not chosen:
        return sample
    source, factor = chosen
    if policy.get("provider") and policy["provider"] != source["provider"]:
        return sample  # switching providers changes the layer interpretation
    readings = sample.get("readings", {})
    internal = re.fullmatch(r"FG\s+([0-9]+(?:\.[0-9]+)?)", str(readings.get("fps.generated", "")))
    if internal and float(internal[1]) > 0:
        return sample  # preserve observed classified internal FSR, no merging
    if sample.get("graphs", {}).get("graph.generated"):
        return sample  # real classified history still available
    raw = str(readings.get("fps.value", ""))
    if not re.fullmatch(r"[0-9]{1,4}(?:\.[0-9]{1,2})?", raw):
        return sample
    counter = float(raw)
    if not 0 < counter <= 1000:
        return sample
    # Round totals first, then use subtraction so the displayed numbers add up.
    if policy["basis"] == "game":
        game = round(counter)
        output = round(counter * factor)
        if output > 9999:
            return sample
        game_text, output_text = f"GAME {game}", f"OUT ~{output}"
    else:
        output = round(counter)
        game = round(counter / factor)
        game_text, output_text = f"GAME ~{game}", f"OUT {output}"
    generated = max(0, output - game)
    return {**sample,
            "readings": {**readings, "fps.game": game_text,
                         "fps.generated": f"FG ~{generated}", "fps.output": output_text},
            "graphs": {**sample.get("graphs", {}), "graph.generated": [],
                       "graph.game": [], "graph.output": []},
            "external_estimate": {"provider": source["provider"], "label": source["label"],
                                  "multiplier": factor, "basis": policy["basis"], "generated_fps": generated}}


class EstimatedFpsHistory:
    """One bounded nominal-FPS sample per fresh native telemetry sample.

    Unlike a frametime graph, this is a time series of estimated rates sampled
    by the overlay; it cannot represent generated-frame pacing or stutters.
    """
    def __init__(self):
        self.key = None
        self.points = []

    def clear(self):
        self.key = None
        self.points = []

    def update(self, appid, sample):
        estimate = sample.get("external_estimate")
        if not estimate:
            self.clear()
            return sample
        key = (appid, sample.get("source"), sample.get("identity"),
               estimate["provider"], estimate["label"], estimate["basis"], estimate["multiplier"])
        stamp = sample.get("at")
        if type(stamp) not in (int, float) or not math.isfinite(stamp):
            self.clear()
            return sample
        if key != self.key or (self.points and (stamp < self.points[-1][0] or stamp-self.points[-1][0] > STALE)):
            self.points = []
            self.key = key
        if not self.points or stamp > self.points[-1][0]:
            self.points.append((stamp, estimate["generated_fps"]))
            self.points = self.points[-120:]
        return {**sample, "graphs": {**sample.get("graphs", {}),
                  "graph.estimated_fg": [fps for _, fps in self.points]}}

XESS_RATE_HOLD_SECONDS = 1.5


class XeSSRateContinuity:
    """Bounded sample-and-hold of an actual verified SDK rate, not an estimate.

    Rejected groups clear the observer ring and require a complete new rate
    window. Preserve the last measured rate only while the same authenticated
    session has a known transient interruption, for at most 1.5 seconds from
    the original sample timestamp. Never refresh the timestamp during a hold.
    """
    def __init__(self):
        self.clear()
    def clear(self):
        self.key=None
        self.last=None
    def resolve(self,appid,sample,eligible,observed,now=None):
        if not eligible or observed is None:
            self.clear()
            return observed
        key=(appid,sample.get('source'),sample.get('identity'),eligible.get('ticks'),tuple(eligible.get('session',())))
        if key!=self.key:
            self.clear()
            self.key=key
        if not observed.get('enabled') or observed.get('allow_hold') is False:
            self.last=None
            return observed
        now=time.time() if now is None else now
        stamp=observed.get('at')
        if all(k in observed for k in ('game','output','generated')):
            # Store only real fresh rates, never an already-held observation.
            if type(stamp) in (int,float) and math.isfinite(stamp) and 0<=now-stamp<=XESS_RATE_HOLD_SECONDS and not observed.get('held'):
                self.last={**observed}
            else:self.last=None
            return observed
        if self.last is not None and 0<=now-self.last['at']<=XESS_RATE_HOLD_SECONDS:
            return {**self.last,'held':True}
        self.last=None
        return observed


def apply_xess_queued(sample, observed, sources):
    """Use actual SDK/DXGI corroborated queued groups, not displayed timings.
    Group timestamps only delimit a rate sampling window; generated frametime
    data is intentionally empty. Real classified FSR has strict priority.
    """
    readings=sample.get("readings",{})
    internal=re.fullmatch(r"FG\s+([0-9]+(?:\.[0-9]+)?)",str(readings.get("fps.generated","")))
    if (internal and float(internal[1])>0) or sample.get("graphs",{}).get("graph.generated"):
        return sample
    other=[s for s in sources if s.get("provider") not in ("xess-sr","xess-fg")
           and s.get("status") in ("active","detected")]
    xess=[s for s in sources if s.get("provider")=="xess-fg"]
    if other or len(xess)!=1 or xess[0].get("ambiguous"):
        return sample
    # In warm-up, an observed SDK status still blocks a stale nominal estimate.
    if not all(key in observed for key in ("game","output","generated")):
        flags={"enabled":observed["enabled"]}
        if "at" in observed:flags["at"]=observed["at"]
        if observed.get("waiting"):flags["waiting"]=True
        return {**sample,"xess_queued":flags}
    game,output=round(observed["game"]),round(observed["output"])
    generated=max(0,output-game)
    return {**sample,
            "readings":{**readings,"fps.game":f"GAME {game}","fps.generated":f"FG {generated}",
                        "fps.output":f"OUT {output}"},
            "graphs":{**sample.get("graphs",{}),"graph.generated":[],"graph.game":[],"graph.output":[]},
            "xess_queued":{"at":observed["at"],"enabled":observed["enabled"],"generated_fps":generated,
                           **({"held":True} if observed.get("held") else {})}}


class QueuedFpsHistory:
    """Rate history based on validated SDK group counts (not an estimate
    and not timestamps of individual generated display frames)."""
    def __init__(self):
        self.clear()
    def clear(self):
        self.key=None
        self.points=[]
    def update(self,appid,sample):
        queued=sample.get("xess_queued")
        if not queued or not queued.get("enabled") or "generated_fps" not in queued:
            self.clear()
            return sample
        key=(appid,sample.get("source"),sample.get("identity"))
        stamp=queued.get("at")
        if type(stamp) not in (int,float) or not math.isfinite(stamp):
            self.clear()
            return sample
        if key!=self.key or (self.points and (stamp<self.points[-1][0] or stamp-self.points[-1][0]>STALE)):
            self.points=[]
            self.key=key
        if not self.points or stamp>self.points[-1][0]:
            self.points.append((stamp,queued["generated_fps"]))
            self.points=self.points[-120:]
        return {**sample,"graphs":{**sample.get("graphs",{}),"graph.queued_fg":[n for _,n in self.points]}}
