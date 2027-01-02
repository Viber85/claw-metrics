"""Intel XeSS FG read-only detection, reversible install and SDK count fixtures."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import Mock, patch

import claw_advanced as adv
import framegen_setup as setup
import main

APP='314159'
NS=1_800_000_000_000_000_000
FG={'provider':'xess-fg','label':'XeSS Frame Generation','status':'detected'}
SR={'provider':'xess-sr','label':'XeSS Super Resolution','status':'detected'}
# The actual Jan 2 BLOODKILL / Proton diagnostic from the handheld: the
# observer was alive, loaded the original and accepted 1651 queued groups,
# but no executable named PE mapping was visible to v0.4.35 discovery.
BLOODKILL_DIAG=[826558296,56340,22097,0,1,0,1,0,1,0,3034,0,1,0,1651,654,7,0,0,0,0,0,0,1]


def export_map(version):
    lines=(Path(__file__).resolve().parents[1]/'experiments/framegen'/f'xess_{version}.def').read_text().splitlines()[1:]
    result={}
    for line in lines:
        if line.endswith('NONAME'):
            result[int(re.search(r'@(\d+) NONAME$',line)[1])]=None
        else:
            match=re.fullmatch(r'\s+"([^"]+)"=\w+ @(\d+)',line)
            result[int(match[2])]=match[1].encode()
    return result


def pe_fixture(version,marker=b'fixture',wrong=False):
    exports=export_map(version)
    if wrong:
        exports[1],exports[2]=exports[2],exports[1]  # 211 named ordinals mismatch
    data=bytearray(8192)
    data[:2]=b'MZ';struct.pack_into('<I',data,60,128)
    data[128:132]=b'PE\0\0'
    struct.pack_into('<HH',data,132,0x8664,1)
    struct.pack_into('<HH',data,148,240,0x2000)
    struct.pack_into('<H',data,152,0x20b)
    struct.pack_into('<II',data,264,0x1000,40)
    struct.pack_into('<IIII',data,400,7680,0x1000,7680,512)
    named=[(i,n) for i,n in exports.items() if n is not None]
    struct.pack_into('<IIIIII',data,528,1,len(exports),len(named),0x1030,0x1200,0x1400)
    for i in range(len(exports)): struct.pack_into('<I',data,560+4*i,0x1100)
    offset=0x1500
    for j,(ordinal,name) in enumerate(named):
        struct.pack_into('<I',data,512+0x200+4*j,offset)
        struct.pack_into('<H',data,512+0x400+2*j,ordinal-1)
        start=512+offset-0x1000
        data[start:start+len(name)]=name
        offset+=len(name)+1
    return bytes(data)+marker


def wire(events,guard=2,magic=0x31474658):
    data=bytearray(setup.XESS_WIRE_SIZE)
    setup.XESS_WIRE.pack_into(data,0,magic,guard,len(events))
    for seq,(at,count,enabled) in enumerate(events,1):
        setup.XESS_EVENT.pack_into(data,16+((seq-1)%256)*24,at,seq,count,enabled)
    return bytes(data)


class XeSSFrameGen(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.proc=self.root/'proc';self.proc.mkdir()
        self.cache=self.root/'claw-framegen';self.cache.mkdir()
        self.relay=self.cache/'xess.ABC12345'
        self.env={b'CLAW_XESS_FILE':os.fsencode(self.relay)}
        self.relay.write_bytes(bytes(setup.XESS_WIRE_SIZE))

    def add_mapping(self,process,path,permission='rw-s'):
        st=path.stat()
        major,minor,ino=setup.file_identity(st)
        with (process/'maps').open('a') as file:
            file.write(f'9000-a000 {permission} 0000 {major:02x}:{minor:02x} {ino} {path}\n')

    def process(self,pid=42,app=APP,libs=(setup.XESS_FG,),relay=True,mapped=None,permissions='r-xp'):
        p=self.proc/str(pid);p.mkdir(exist_ok=True)
        (p/'stat').write_text(f'{pid} (game) S '+('0 '*18)+'1234 0')
        (p/'comm').write_text('game\n')
        env=[b'SteamAppId='+app.encode()]
        if relay:env.append(b'CLAW_XESS_FILE='+os.fsencode(self.relay))
        (p/'environ').write_bytes(b'\0'.join(env))
        (p/'maps').write_text(''.join(f'1000-2000 {permissions} 0000 01:01 1 /games/{n}\n' for n in libs))
        if (mapped if mapped is not None else relay):
            self.add_mapping(p,self.relay)
        return p

    def rates(self,count=2,enabled=1):
        events=[(NS-500_000_000+i*10_000_000,count,enabled) for i in range(50)]
        self.relay.write_bytes(wire(events))
        return setup.xess_relay(self.env,os.geteuid(),NS)

    def test_loaded_fg_is_not_active_and_sr_is_not_fg(self):
        self.process(libs=('LIBXESS.DLL','libxess_fg.dll'),relay=False)
        self.assertEqual(setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000),[SR,{**FG,"pid":42,"ticks":1234,"diagnostic":{"stage":"missing-environment"}}])
        self.assertIsNone(adv.external_estimate_factor([SR],{'basis':'output','multiplier':2}))
        self.assertEqual(adv.external_estimate_factor([SR,FG],{'basis':'output','multiplier':2})[1],2)
        self.assertIsNone(adv.external_estimate_factor([FG],{'basis':'output','multiplier':8}))
        self.assertEqual(setup.detect_external_framegen(self.root,'999',self.proc,NS//1_000_000),[])

    def test_sdk_ring_counts_group_rates_and_toggle(self):
        self.process(libs=('libxess.dll','libxess_fg.dll'))
        active=self.rates()
        self.assertEqual(active['status'],'active')
        self.assertAlmostEqual(active['game'],100)
        self.assertAlmostEqual(active['generated'],100)
        self.assertAlmostEqual(active['output'],200)
        self.assertEqual(setup.xess_relay_for_pid(42,os.geteuid(),self.proc,NS),active)
        sources=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)
        self.assertEqual(sources[-1]['status'],'active')
        self.assertEqual(sources[-1]['telemetry'],'queued')
        raw={'source':42,'identity':'42-1234','at':NS/1e9,'readings':{'fps.value':'200'},'graphs':{}}
        observed=adv.apply_xess_queued(raw,active,sources)
        self.assertEqual(observed['readings']['fps.generated'],'FG 100')
        self.assertEqual(observed['graphs']['graph.generated'],[])
        history=adv.QueuedFpsHistory()
        self.assertEqual(history.update(APP,observed)['graphs']['graph.queued_fg'],[100])
        # repeated telemetry sample does not append another graph point
        self.assertEqual(history.update(APP,observed)['graphs']['graph.queued_fg'],[100])
        inactive=self.rates(1,0)
        self.assertEqual(inactive['status'],'inactive')
        off=adv.apply_xess_queued(raw,inactive,sources)
        self.assertEqual(off['readings']['fps.generated'],'FG 0')
        self.assertNotIn('graph.queued_fg',history.update(APP,off)['graphs'])
        self.assertIsNone(adv.external_estimate_factor(sources,{'basis':'output','multiplier':2}))

    def test_invalid_stale_and_conflicting_relay_rejected(self):
        self.process()
        self.rates()
        self.assertIsNone(setup.xess_relay(self.env,os.geteuid(),NS+1_000_000_000))
        self.relay.write_bytes(wire([(NS-1,2,1)],guard=3))
        self.assertIsNone(setup.xess_relay(self.env,os.geteuid(),NS))
        self.relay.write_bytes(wire([(NS-1,3,0)]))
        self.assertIsNone(setup.xess_relay(self.env,os.geteuid(),NS))
        self.rates()
        self.process(pid=43)
        src=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]
        self.assertTrue(src['ambiguous'])
        self.assertEqual(src['status'],'detected')
        self.assertIsNone(adv.external_estimate_factor([src],{'basis':'output','multiplier':2}))

    def test_observer_diagnostic_is_bounded_and_never_telemetry(self):
        process=self.process()
        diagnostic=self.relay.with_name(self.relay.name+'.diag')
        self.assertEqual(setup.xess_observer_diagnostic({},os.geteuid()),{'stage':'missing-environment'})
        self.assertEqual(setup.xess_observer_diagnostic({b'CLAW_XESS_FILE':b'/tmp/evil'},os.geteuid()),{'stage':'invalid-environment'})
        self.assertEqual(setup.xess_observer_diagnostic(self.env,os.geteuid()),{'stage':'missing-file'})
        diagnostic.write_bytes(bytes(setup.XESS_DIAGNOSTIC_SIZE))
        self.assertEqual(setup.xess_observer_diagnostic(self.env,os.geteuid()),{'stage':'waiting-entrypoint'})
        # Original DLL could not be loaded (Win32 ERROR_MOD_NOT_FOUND=126),
        # exported APIs were reached but no frame metrics may be synthesized.
        values=[setup.XESS_DIAGNOSTIC_MAGIC,2,8,31,3,126,0,0,2,0xfffffc18,4,0xfffffc18,1,0xfffffc18,0,0,15,0,0,0,0,0,0,1]
        diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*values))
        self.add_mapping(process,diagnostic)
        result=setup.xess_observer_diagnostic(self.env,os.geteuid())
        self.assertEqual(result['stage'],'observed')
        self.assertEqual(result['original'],'load-failed')
        self.assertEqual(result['original_error'],126)
        self.assertEqual(result['present_id_result'],-1000)
        self.assertEqual(result['reason'],'swapchain-failed')
        source=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]
        self.assertEqual(source['diagnostic'],result)
        self.assertNotIn('telemetry',source)
        self.assertIsNone(setup.xess_relay(self.env,os.geteuid(),NS))
        # Torn/unrecognized snapshots are never surfaced as numeric state.
        values[1]=3;diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*values))
        self.assertEqual(setup.xess_observer_diagnostic(self.env,os.geteuid()),{'stage':'reading'})
        values[1]=4;values[16]=100;diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*values))
        self.assertEqual(setup.xess_observer_diagnostic(self.env,os.geteuid()),{'stage':'invalid-file'})
        diagnostic.unlink();outside=self.root/'outside';outside.write_bytes(bytes(96));diagnostic.symlink_to(outside)
        self.assertEqual(setup.xess_observer_diagnostic(self.env,os.geteuid()),{'stage':'invalid-file'})

    def test_bloodkill_nonexec_pe_and_exact_session_mappings(self):
        process=self.process(libs=(setup.XESS_FG,),permissions='r--p',mapped=False)
        self.rates()
        diagnostic=self.relay.with_name(self.relay.name+'.diag')
        diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*BLOODKILL_DIAG))
        # DLL mapping alone is only detection; same inherited environment and
        # a fresh file cannot attribute another process's queued counts.
        source=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]
        self.assertEqual(source['status'],'detected')
        self.assertEqual(source['diagnostic'],{'stage':'unattributed'})
        self.assertNotIn('telemetry',source)
        self.assertIsNone(setup.xess_relay_for_pid(42,os.geteuid(),self.proc,NS))
        self.add_mapping(process,diagnostic)
        # Diag-only attribution makes all actual Jan 2 values visible, even
        # when the rate relay isn't readable/mapped. No counts inferred.
        source=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]
        self.assertEqual(source['diagnostic']['accepted'],1651)
        self.assertEqual(source['diagnostic']['rejected'],654)
        self.assertEqual(source['diagnostic']['original'],'loaded')
        self.assertEqual(source['diagnostic']['relay'],'ready')
        self.assertEqual(source['diagnostic']['reason'],'no-new-present')
        self.assertNotIn('telemetry',source)
        # Linux MAP_PRIVATE cannot send writes back to the mapped relay.
        self.add_mapping(process,self.relay,'rw-p')
        self.assertNotIn('telemetry',setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1])
        self.add_mapping(process,self.relay)
        sources=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)
        source=sources[-1]
        self.assertEqual(source['status'],'active')
        self.assertEqual(source['telemetry'],'queued')
        self.assertEqual(source['session'],list(setup.file_identity(self.relay.stat())))
        # Even if Wine has no file-named XeSS PE mapping at all, its exact
        # shared observer mappings still establish live process ownership.
        maps=process/'maps'
        maps.write_text(''.join(line for line in maps.read_text().splitlines(True) if setup.XESS_FG not in line))
        self.assertEqual(setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000),sources)
        self.assertEqual(setup.detect_external_framegen(self.root,'999',self.proc,NS//1_000_000),[])
        # Duplicate writer candidates must refuse both queued data and nominal
        # estimates; mere descendants sharing env without mappings are ignored.
        self.process(pid=43,libs=(),mapped=False)
        self.assertEqual(setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000),sources)
        self.process(pid=43,libs=(),mapped=True)
        ambiguous=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]
        self.assertTrue(ambiguous['ambiguous'])
        self.assertNotIn('session',ambiguous)
        self.assertNotIn('diagnostic',ambiguous)
        self.assertIsNone(adv.external_estimate_factor([ambiguous],{'basis':'output','multiplier':2}))

    def btrfs_fixture(self):
        # Jan 2 screenshot: two rw-s mappings, both on superblock 00:25,
        # nonexec named PE mappings, one Linux game PID. Simulate the Btrfs
        # differing stat device using a real file and synthetic procfs.
        process=self.process(permissions='r--p',mapped=False)
        self.rates()
        diagnostic=self.relay.with_name(self.relay.name+'.diag')
        diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*BLOODKILL_DIAG))
        fake_root=process/'root'
        target=fake_root/'var/home/claw/.cache/claw-framegen'
        target.mkdir(parents=True)
        for file in (self.relay,diagnostic):
            os.link(file,target/file.name)
        mountinfo='20 1 0:37 /home /var/home rw - btrfs /dev/nvme0n1p3 rw,subvol=/home\n'
        (process/'mountinfo').write_text(mountinfo)
        # Ensure fixture superblock differs from the stat device in CI.
        self.assertNotEqual(setup.file_identity(self.relay.stat())[:2],(0,37))
        rows=[]
        for file,range_ in ((diagnostic,'03280000-03281000'),(self.relay,'032b0000-032b2000')):
            rows.append(f'{range_} rw-s 00000000 00:25 {file.stat().st_ino} /var/home/claw/.cache/claw-framegen/{file.name}\n')
        mappings=process/'maps'
        pe=mappings.read_text()
        mappings.write_text(pe+''.join(rows))
        return process,diagnostic,target,rows,pe,mountinfo

    def test_btrfs_superblock_and_subvolume_ids_use_full_file_identity(self):
        process,diagnostic,target,rows,pe,mountinfo=self.btrfs_fixture()
        source=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]
        self.assertEqual(source['telemetry'],'queued')
        self.assertEqual(source['status'],'active')
        self.assertEqual(source['diagnostic']['accepted'],1651)
        self.assertEqual(source['session'],list(setup.file_identity(self.relay.stat())))
        result=setup.xess_relay_for_pid(42,os.geteuid(),self.proc,NS)
        self.assertAlmostEqual(result['generated'],100)
        self.assertAlmostEqual(setup.xess_relay_for_pid(42,os.geteuid(),self.proc,NS,
            expected_ticks=source['ticks'],expected_session=source['session'],appid=APP)['output'],200)
        # Real stat-equivalent magic links (fixture symlinks) supply stronger
        # proof even when mountinfo is missing. A wrong map_files identity wins
        # over a valid current path and cannot be bypassed.
        mapped=process/'map_files';mapped.mkdir()
        (mapped/'032b0000-032b2000').symlink_to(self.relay)
        (mapped/'03280000-03281000').symlink_to(diagnostic)
        (process/'mountinfo').unlink()
        self.assertEqual(setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]['telemetry'],'queued')
        (mapped/'032b0000-032b2000').unlink()
        (mapped/'032b0000-032b2000').symlink_to(diagnostic)
        (process/'mountinfo').write_text(mountinfo)
        self.assertNotIn('telemetry',setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1])

    def test_btrfs_rejects_unproven_mount_deleted_private_other_file(self):
        process,diagnostic,target,rows,pe,mountinfo=self.btrfs_fixture()
        maps=process/'maps';mounts=process/'mountinfo'
        for info in (mountinfo.replace('btrfs','ext4'),mountinfo.replace('0:37','0:38'),
                     mountinfo+'21 20 0:38 / /var/home/claw rw - ext4 /dev/other rw\n',
                     mountinfo+'21 1 0:38 / /var/home rw - ext4 /dev/other rw\n'):
            mounts.write_text(info)
            source=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]
            self.assertNotIn('telemetry',source)
            self.assertEqual(source['diagnostic'],{'stage':'unattributed'})
        mounts.write_text(mountinfo)
        for altered in (rows[1].replace('rw-s','rw-p'), rows[1].rstrip()+' (deleted)\n',
                        rows[1].replace('00000000','00001000'), rows[1].replace(self.relay.name,'xess.WRONG000'),
                        rows[1].replace(str(self.relay.stat().st_ino),str(self.relay.stat().st_ino+1),1)):
            maps.write_text(pe+rows[0]+altered)
            self.assertNotIn('telemetry',setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1])
        maps.write_text(pe+''.join(rows))
        # Path in game's mount namespace no longer denotes the host relay.
        alien=target/self.relay.name
        alien.unlink();alien.write_bytes(self.relay.read_bytes())
        self.assertIsNone(setup.xess_relay_for_pid(42,os.geteuid(),self.proc,NS))
        self.assertNotIn('telemetry',setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1])

    def test_actual_linux_mmap_without_named_pe_and_pid_reverification(self):
        self.rates()
        # Real /proc and a file-backed shared Python mmap exercise the same
        # kernel evidence that a Wine MapViewOfFile provides, no PE path.
        probe="import mmap,os,sys; f=open(os.environ['CLAW_XESS_FILE'],'r+b'); m=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_WRITE); print('mapped',flush=True); sys.stdin.buffer.read(1)"
        env={**os.environ,'SteamAppId':APP,'SteamGameId':APP,'STEAM_COMPAT_APP_ID':APP,
             'UMU_STEAM_GAME_ID':'0','CLAW_XESS_FILE':str(self.relay)}
        child=subprocess.Popen([sys.executable,'-c',probe],env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE)
        try:
            self.assertEqual(child.stdout.readline(),b'mapped\n')
            sources=setup.detect_external_framegen(self.root,APP,Path('/proc'),NS//1_000_000)
            src=next(s for s in sources if s['provider']=='xess-fg')
            self.assertEqual(src['pid'],child.pid)
            self.assertEqual(src['telemetry'],'queued')
            args={'expected_ticks':src['ticks'],'expected_session':src['session'],'appid':APP,'now_ns':NS}
            result=setup.xess_relay_for_pid(child.pid,os.geteuid(),**args)
            self.assertAlmostEqual(result['generated'],100)
            self.assertIsNone(setup.xess_relay_for_pid(child.pid,os.geteuid(),**{**args,'appid':'999'}))
            self.assertIsNone(setup.xess_relay_for_pid(child.pid,os.geteuid(),**{**args,'expected_ticks':src['ticks']+1}))
            # Same path replaced with a fresh valid file is not the mapped
            # inode that the helper authenticated.
            replacement=self.cache/'replacement'
            replacement.write_bytes(self.relay.read_bytes())
            replacement.replace(self.relay)
            self.assertIsNone(setup.xess_relay_for_pid(child.pid,os.geteuid(),**args))
        finally:
            child.communicate(input=b'x',timeout=5)
        self.assertIsNone(setup.xess_relay_for_pid(child.pid,os.geteuid(),**args))

    def test_bloodkill_rpc_diagnostic_and_advanced_queue(self):
        process=self.process(libs=(),mapped=True)
        self.rates()
        diagnostic=self.relay.with_name(self.relay.name+'.diag')
        diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*BLOODKILL_DIAG))
        self.add_mapping(process,diagnostic)
        sources=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)
        trusted=sources[-1]
        trusted['diagnostic']['private_path']='/do/not/disclose'
        plugin=main.Plugin()
        plugin._external_fg_game=APP
        plugin._external_fg_generation=1
        plugin._framegen_context_game=APP
        plugin._framegen_result={'appid':APP,'state':'unavailable'}
        plugin._current_settings={'enabled':True,'renderer_mode':'advanced','modular_enabled':True}
        plugin._advanced_receiver=Mock()
        plugin._advanced_receiver.sample.return_value={'source':42,'identity':'42-1','at':NS/1e9,'readings':{'fps.value':'200'},'graphs':{}}
        read=setup.xess_relay_for_pid
        def relay_for_pid(pid,uid,**kw):
            return read(pid,uid,proc=self.proc,now_ns=NS,**kw)
        async def exercise():
            with patch.object(main,'framegen_command',return_value={'sources':sources}), \
                 patch.object(plugin,'_xess_action',return_value={'state':'enabled','folder':str(self.root),'module':setup.XESS_FG,'loaded':True}), \
                 patch.object(main,'user_home',return_value=self.root), \
                 patch.object(setup,'xess_relay_for_pid',side_effect=relay_for_pid), \
                 patch.object(adv.time,'time',return_value=NS/1e9) as wall_clock:
                await plugin._detect_external_framegen(APP,1)
                result=await plugin.get_current_framegen_result()
                public=result['external_sources'][0]
                self.assertEqual(public['diagnostic']['accepted'],1651)
                self.assertEqual(public['diagnostic']['reason'],'no-new-present')
                self.assertNotIn('private_path',public['diagnostic'])
                for field in ('pid','ticks','session'): self.assertNotIn(field,public)
                result=await plugin.get_advanced_snapshot(APP,revision='0')
                self.assertTrue(result['active'])
                self.assertEqual(result['sample']['readings']['fps.generated'],'FG 100')
                self.assertEqual(result['sample']['graphs']['graph.queued_fg'],[100])
                self.assertEqual(result['sample']['graphs']['graph.generated'],[])
                # Missing/stale rate data does not turn diagnostic counters
                # into FPS; still forward diagnostic on the next helper poll.
                self.relay.write_bytes(bytes(setup.XESS_WIRE_SIZE))
                next_sources=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)
                self.assertNotIn('telemetry',next_sources[0])
                with patch.object(main,'framegen_command',return_value={'sources':next_sources}):
                    await plugin._detect_external_framegen(APP,1)
                result=await plugin.get_current_framegen_result()
                self.assertEqual(result['external_sources'][0]['diagnostic']['accepted'],1651)
                result=await plugin.get_advanced_snapshot(APP,revision='0')
                self.assertEqual(result['sample']['readings']['fps.generated'],'FG 100')
                self.assertTrue(result['sample']['xess_queued']['held'])
                self.assertEqual(result['sample']['graphs']['graph.queued_fg'],[100])
                wall_clock.return_value=NS/1e9+2
                result=await plugin.get_advanced_snapshot(APP,revision='0')
                self.assertNotIn('fps.generated',result['sample']['readings'])
                self.assertNotIn('graph.queued_fg',result['sample']['graphs'])
                self.assertEqual(result['sample']['readings']['fps.value'],'200')
        asyncio.run(exercise())

    def test_transient_ring_gap_only_for_verified_session_and_running_observer(self):
        process=self.process()
        self.rates()
        diagnostic=self.relay.with_name(self.relay.name+'.diag')
        values=BLOODKILL_DIAG.copy()
        diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*values))
        self.add_mapping(process,diagnostic)
        source=setup.detect_external_framegen(self.root,APP,self.proc,NS//1_000_000)[-1]
        args={'expected_session':source['session'],'expected_ticks':source['ticks'],'appid':APP,'now_ns':NS,'proc':self.proc}
        fresh=setup.xess_relay_for_pid(42,os.geteuid(),**args,allow_transient=True)
        self.assertAlmostEqual(fresh['generated'],100)
        self.relay.write_bytes(bytes(setup.XESS_WIRE_SIZE))
        self.assertIsNone(setup.xess_relay_for_pid(42,os.geteuid(),**args))
        waiting={'status':'detected','enabled':True,'waiting':True}
        self.assertEqual(setup.xess_relay_for_pid(42,os.geteuid(),**args,allow_transient=True),waiting)
        # Reported disable, hard reset/destroy and incorrect app never allow hold.
        for change in ({23:0},{16:12},{16:13},{16:2},{16:3},{6:4},{4:3}):
            changed=values.copy()
            for index,value in change.items():changed[index]=value
            diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*changed))
            self.assertIsNone(setup.xess_relay_for_pid(42,os.geteuid(),**args,allow_transient=True))
        diagnostic.write_bytes(setup.XESS_DIAGNOSTIC.pack(*values))
        self.assertIsNone(setup.xess_relay_for_pid(42,os.geteuid(),**{**args,'appid':'999'},allow_transient=True))
        self.assertIsNone(setup.xess_relay_for_pid(42,os.geteuid(),**{**args,'expected_ticks':source['ticks']+1},allow_transient=True))
        replacement=self.cache/'replacement'
        replacement.write_bytes(self.relay.read_bytes());replacement.replace(self.relay)
        self.assertIsNone(setup.xess_relay_for_pid(42,os.geteuid(),**args,allow_transient=True))

    def test_queued_rate_hold_retains_exact_measured_fps_without_new_graph_points(self):
        observer=adv.XeSSRateContinuity();history=adv.QueuedFpsHistory()
        key={'pid':42,'ticks':1234,'session':[0,37,42],**FG}
        raw={'source':42,'identity':'42-1','at':NS/1e9,'readings':{'fps.value':'117'},'graphs':{}}
        fresh={'status':'active','enabled':True,'at':NS/1e9,'game':58.5,'output':117,'generated':58.5}
        wait={'status':'detected','enabled':True,'waiting':True}
        def sample(observed,at,app=APP,src=key,packet=raw):
            resolved=observer.resolve(app,packet,src,observed,now=at)
            return history.update(app,adv.apply_xess_queued(packet,resolved,[FG]) if resolved else packet)
        start=NS/1e9
        initial=sample(fresh,start+.01)
        self.assertEqual(initial['readings']['fps.value'],'117')
        self.assertEqual(initial['graphs']['graph.queued_fg'],[59])
        for gap in (.2,.6,1.0,1.49):
            held=sample(wait,start+gap)
            self.assertTrue(held['xess_queued']['held'])
            self.assertEqual(held['xess_queued']['at'],start)
            self.assertEqual(held['readings'],initial['readings'])
            self.assertEqual(held['graphs']['graph.queued_fg'],[59])
        expired=sample(wait,start+1.51)
        self.assertNotIn('fps.generated',expired['readings'])
        self.assertNotIn('graph.queued_fg',expired['graphs'])
        self.assertEqual(expired['readings']['fps.value'],'117')
        self.assertNotIn('fps.generated',adv.estimate_external_framegen(expired,[FG],{'basis':'output','multiplier':2})['readings'])
        # A new valid window replaces held data and advances the graph once.
        new={**fresh,'at':start+1.6,'game':60,'output':120,'generated':60}
        recovered=sample(new,start+1.61)
        self.assertFalse(recovered['xess_queued'].get('held'))
        self.assertEqual(recovered['readings']['fps.generated'],'FG 60')
        self.assertEqual(recovered['graphs']['graph.queued_fg'],[60])
        for observed,app,src,packet in (
            (wait,'999',key,raw),(wait,APP,{**key,'ticks':1235},raw),
            (wait,APP,{**key,'session':[0,37,43]},raw),(wait,APP,key,{**raw,'identity':'42-2'}),
            (None,APP,key,raw),(wait,APP,None,raw),({**wait,'allow_hold':False},APP,key,raw),
            ({**fresh,'enabled':False,'status':'inactive','game':60,'output':60,'generated':0},APP,key,raw)):
            observer.resolve(APP,raw,key,fresh,now=start+.01)
            check=observer.resolve(app,packet,src,observed,now=start+.2)
            self.assertFalse(isinstance(check,dict) and check.get('held'))

    def test_real_fsr_or_other_provider_never_merged(self):
        active=self.rates()
        raw={'readings':{'fps.generated':'FG 31'},'graphs':{}}
        self.assertEqual(adv.apply_xess_queued(raw,active,[FG]),raw)
        raw={'readings':{'fps.value':'60'},'graphs':{}}
        self.assertEqual(adv.apply_xess_queued(raw,active,[FG,{'provider':'mako','status':'active'}]),raw)
        est=adv.estimate_external_framegen(raw,[FG],{'basis':'output','multiplier':2})
        self.assertEqual(est['readings']['fps.generated'],'FG ~30')
        self.assertEqual(est['graphs']['graph.generated'],[])

    def test_exact_pe_parity_and_reversible_explicit_enable(self):
        folder=self.root/'game';folder.mkdir()
        target=folder/setup.XESS_FG
        original=pe_fixture('211',b'original')
        target.write_bytes(original)
        adapters=self.root/'adapters';adapters.mkdir()
        adapter=adapters/'libxess_fg_211.dll';adapter.write_bytes(pe_fixture('211',b'proxy'))
        (adapters/'libxess_fg_302.dll').write_bytes(pe_fixture('302',b'proxy'))
        self.assertEqual(setup.verify_xess_exports(adapter),export_map('211'))
        self.assertEqual(setup.verify_xess_exports(adapters/'libxess_fg_302.dll'),export_map('302'))
        digest=hashlib.sha256(original).hexdigest()
        with patch.dict(setup.XESS_ORIGINALS,{digest:'211'}),patch.object(setup,'game_running',return_value=False):
            self.assertEqual(setup.xess_game_bridge(folder,adapters,'status',APP),'ready')
            self.assertEqual(target.read_bytes(),original)
            self.assertFalse((folder/setup.XESS_BACKUP).exists())
            adapter.write_bytes(pe_fixture('211',b'bad',True))
            with self.assertRaises(ValueError):setup.xess_game_bridge(folder,adapters,'enable',APP)
            self.assertEqual(target.read_bytes(),original)
            adapter.write_bytes(pe_fixture('211',b'proxy'))
            self.assertEqual(setup.xess_game_bridge(folder,adapters,'enable',APP),'enabled')
            self.assertEqual((folder/setup.XESS_BACKUP).read_bytes(),original)
            self.assertEqual(target.read_bytes(),adapter.read_bytes())
            with patch.object(setup,'game_running',return_value=True):
                with self.assertRaises(setup.GameRunning):setup.xess_game_bridge(folder,adapters,'disable',APP)
            self.assertEqual(setup.xess_game_bridge(folder,adapters,'disable',APP),'ready')
            self.assertEqual(target.read_bytes(),original)
        prior=adapter.read_bytes()+b'prior release'
        target.write_bytes(prior)
        (folder/setup.XESS_BACKUP).write_bytes(original)
        prior_digest=hashlib.sha256(prior).hexdigest()
        with patch.dict(setup.XESS_ORIGINALS,{digest:'211'}),patch.object(setup,'game_running',return_value=False), \
             patch.object(setup,'PREVIOUS_XESS_PROXIES',{prior_digest}):
            self.assertEqual(setup.xess_game_bridge(folder,adapters,'status',APP),'update')
            self.assertEqual(setup.xess_game_bridge(folder,adapters,'disable',APP),'ready')
            self.assertEqual(target.read_bytes(),original)
        with patch.object(setup,'game_running',return_value=False):
            with self.assertRaises(ValueError):setup.xess_game_bridge(folder,adapters,'enable',APP)
        self.assertEqual(target.read_bytes(),original)

    def test_auto_discovery_rpc_and_cross_provider_pending_safety(self):
        plugin=main.Plugin()
        plugin._external_fg_game=APP
        plugin._external_fg_generation=1
        plugin._framegen_context_game=APP
        plugin._framegen_result={"appid":APP,"state":"unavailable"}
        async def exercise():
            # Only executable FG detection triggers the compatibility probe;
            # loaded-only status never becomes active from file presence.
            with patch.object(main,'framegen_command',return_value={'sources':[SR,{**FG,'pid':42,'ticks':1234}]}), \
                 patch.object(plugin,'_xess_action',return_value={'state':'ready','folder':str(self.root),'module':setup.XESS_FG,'loaded':True}) as check:
                await plugin._detect_external_framegen(APP,1)
                result=await plugin.get_current_framegen_result()
                self.assertEqual(result['xess']['state'],'ready')
                self.assertNotIn('folder',result['xess'])
                self.assertNotIn('pid',result['external_sources'][1])
                check.assert_awaited_once_with('check',APP)
                # No mutation from stale current-game calls or simultaneous pending.
                await plugin.check_current_xess_framegen('999')
                check.assert_awaited_once()
                await plugin.change_current_xess_framegen(True,'999')
                check.assert_awaited_once()
                plugin._framegen_result={'appid':APP,'state':'waiting'}
                await plugin.change_current_xess_framegen(True,APP)
                check.assert_awaited_once()
                plugin._framegen_result={'appid':APP,'state':'unavailable'}
                plugin._xess_result['state']='waiting'
                with patch.object(plugin,'_finish_framegen_change') as fsr:
                    await plugin.change_current_framegen(True,APP)
                    fsr.assert_not_called()
        asyncio.run(exercise())

    def test_relay_launcher_and_same_user_read(self):
        self.process()
        self.rates()
        (self.proc/'42'/'maps').write_text('1000-2000 r-xp 0000 01:01 1 /games/libxess.dll\n')
        self.assertIsNone(setup.xess_relay_for_pid(42,os.geteuid(),self.proc,NS))
        with patch.object(main,'BASE',self.root/'config'),patch.object(main,'user_home',return_value=self.root), \
             patch.object(main,'experimental_library',return_value=self.relay),patch.object(main,'opengl_library',return_value=self.root/'missing'):
            main.experimental_manifest().parent.mkdir(parents=True)
            main.experimental_manifest().touch()
            main.native_hud_path().touch()
            main.native_framegen_hud_path().touch()
            main.write_xess_framegen_registry({APP:str(self.root)})
            script=self.root/'claw-launch';script.write_text(main.short_launcher_script());script.chmod(0o755)
            probe="import os,pathlib,json; p=pathlib.Path(os.environ['CLAW_XESS_FILE']); assert p.stat().st_size==6160; d=p.with_name(p.name+'.diag'); assert d.stat().st_size==96 and d.stat().st_mode & 0o777==0o600; print(json.dumps(str(p)))"
            path=Path(json.loads(subprocess.check_output([str(script),sys.executable,'-c',probe],env={'PATH':'/usr/bin:/bin','SteamAppId':APP,'HOME':str(self.root)},text=True)))
            self.assertFalse(path.exists())
            self.assertFalse(path.with_name(path.name+'.diag').exists())
            self.assertEqual(path.parent.name,'claw-framegen')

if __name__=='__main__':unittest.main()
