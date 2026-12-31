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
