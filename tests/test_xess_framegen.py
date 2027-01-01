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
from unittest.mock import patch

import claw_advanced as adv
import framegen_setup as setup
import main

APP='314159'
NS=1_800_000_000_000_000_000
FG={'provider':'xess-fg','label':'XeSS Frame Generation','status':'detected'}
SR={'provider':'xess-sr','label':'XeSS Super Resolution','status':'detected'}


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

    def process(self,pid=42,app=APP,libs=(setup.XESS_FG,),relay=True):
        p=self.proc/str(pid);p.mkdir(exist_ok=True)
        (p/'stat').write_text(f'{pid} (game) S '+('0 '*18)+'1234 0')
        (p/'comm').write_text('game\n')
        env=[b'SteamAppId='+app.encode()]
        if relay:env.append(b'CLAW_XESS_FILE='+os.fsencode(self.relay))
        (p/'environ').write_bytes(b'\0'.join(env))
        (p/'maps').write_text(''.join(f'1000-2000 r-xp 0000 01:01 1 /games/{n}\n' for n in libs))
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
        self.process()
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
