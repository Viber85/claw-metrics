"""Read-only external FG status fixtures and same-game lifecycle tests."""
import asyncio
import fcntl
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

import framegen_setup as setup
import main

APP, OTHER = '314159', '314160'
NOW = 1_800_000_000_000


class ExternalFrameGen(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.proc = self.home / 'proc'
        self.proc.mkdir()
        self.runtime = self.home / '.config/mako-render/runtime-state'
        self.runtime.mkdir(parents=True)
        self.locks = []
        self.addCleanup(lambda: [lock.close() for lock in self.locks])

    def process(self, pid=40, app=APP, ticks=1234, libraries=(), extras=()):
        p = self.proc / str(pid)
        p.mkdir(exist_ok=True)
        (p / 'stat').write_text(f'{pid} (game (spaces)) S ' + ('0 ' * 18) + str(ticks) + ' 0')
        (p / 'comm').write_text('game\n')
        (p / 'environ').write_bytes(b'\0'.join([b'SteamAppId=' + app.encode(), *extras]))
        (p / 'maps').write_text(''.join(f'1000-2000 r-xp 0000 01:01 1 /games/{name}\n' for name in libraries))
        return p

    def state(self, pid=40, ticks=1234, context=1, active=True, model='mako-fg',
              lsfg='lsfg-4.0', updated=NOW - 100, lock=True, **extra):
        path = self.runtime / f'{pid}-{ticks}-frame-generation-{context}.json'
        data = dict(schema_version=5, pid=pid, process_start_ticks=ticks, context=context,
                    role='frame-generation', updated_unix_ms=updated, phase='active',
                    frame_generation_active=active,
                    requested={'frame_generation_model':'mako-fg'},
                    applied={'frame_generation_enabled':active,
                             'frame_generation_model':model,'lsfg_model':lsfg})
        data.update(extra)
        path.write_text(json.dumps(data))
        if lock:
            fd = open(str(path) + '.lock', 'w')
            self.locks.append(fd)
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return path

    def read(self, app=APP):
        return setup.detect_external_framegen(self.home, app, self.proc, NOW)

    def test_active_applied_model_and_standalone_are_separate(self):
        self.process(libraries=('libmako-render.so', 'liblsfg-vk-layer.so'))
        self.state(model='lossless-scaling')  # requested MAKO, actual LSFG
        self.assertEqual(self.read(), [
            {'provider':'mako','label':'MAKO LSFG 4.0','status':'active'},
            {'provider':'lsfg-vk','label':'LSFG-VK','status':'detected'},
        ])
        self.assertEqual(self.read(OTHER), [])

    def test_fixed_mako_factor_from_applied_not_capacity_or_requested(self):
        self.process(libraries=('libmako-render.so',))
        base={'frame_generation_enabled':True,'frame_generation_model':'mako-fg',
              'adaptive':False,'partitioned_real_fps':0,'multiplier':3}
        path=self.state(applied=base, applied_generated_capacity=4,
                        requested={'multiplier':5})
        self.assertEqual(self.read()[0]['estimate_multiplier'],3)
        self.assertEqual(self.read()[0]['estimate_mode'],'fixed')
        data=json.loads(path.read_text())
        data['applied']['adaptive']=True
        path.write_text(json.dumps(data))
        self.assertEqual(self.read()[0]['estimate_mode'],'adaptive')
        self.assertNotIn('estimate_multiplier',self.read()[0])
        data['applied']['adaptive']=False
        data['applied']['partitioned_real_fps']=40
        path.write_text(json.dumps(data))
        self.assertEqual(self.read()[0]['estimate_mode'],'partitioned')
        self.assertNotIn('estimate_multiplier',self.read()[0])

    def test_inactive_mako_and_legacy_lsfg_layer(self):
        self.process(libraries=('libmako-render.so', 'liblsfg-vk.so'))
        self.state(active=False)
        self.assertEqual(self.read()[0], {'provider':'mako','label':'MAKO FG','status':'inactive'})
        self.assertEqual(self.read()[1]['status'], 'detected')

    def test_live_lock_is_liveness_for_transition_based_status(self):
        self.process(libraries=('libmako-render.so',))
        path = self.state(updated=NOW-100000000)
        self.assertEqual(self.read()[0]['status'], 'active')  # stable live transition record
        fcntl.flock(self.locks[-1], fcntl.LOCK_UN)
        self.assertEqual(self.read(), [{'provider':'mako','label':'MAKO','status':'detected'}])
        # Future timestamp cannot be trusted, even with live lock.
        path2 = self.state(context=2, updated=NOW+10001)
        self.assertEqual(self.read(), [{'provider':'mako','label':'MAKO','status':'detected'}])
        self.assertTrue(path.exists() and path2.exists())  # never prune status files

    def test_pid_reuse_wrong_game_and_mako_worker_not_active(self):
        p = self.process(libraries=('libmako-render.so',))
        self.state(ticks=1233)
        self.state(pid=41)
        self.process(pid=41, app=OTHER, libraries=('libmako-render.so',))
        self.assertEqual(self.read(), [{'provider':'mako','label':'MAKO','status':'detected'}])
        (p / 'comm').write_text('mako-fg-host\n')
        self.assertEqual(self.read(), [])

    def test_applied_transition_conflict_and_no_fake_mako_lsfg(self):
        self.process(libraries=('libmako-render.so', 'libmako-render-scaling.so', 'Lossless.dll', 'liblsfg-vk-backend.so'))
        self.state(model='lossless-scaling',lsfg='lsfg-3.1',phase='draining')
        self.assertEqual(self.read(), [{'provider':'mako','label':'MAKO LSFG 3.1','status':'detected'}])
        self.state(context=2, model='lossless-scaling',lsfg='lsfg-3.1')
        self.assertEqual(self.read()[0]['status'], 'detected') # conflicting swapchains
        self.assertEqual(len(self.read()),1)

    def test_symlink_corrupt_record_and_not_loaded(self):
        self.process(libraries=('libmako-render.so',))
        record = self.state()
        saved = self.home / 'outside.json'
        record.rename(saved)
        record.symlink_to(saved)
        self.assertEqual(self.read()[0]['status'], 'detected')
        record.unlink()
        record.write_text('{' + 'x'*70000)
        self.assertEqual(self.read()[0]['status'], 'detected')
        p = self.process(libraries=())
        (p/'environ').write_bytes(b'SteamAppId='+APP.encode()+b'\0ENABLE_MAKO=1\0LSFGVK_PROFILE=game')
        self.assertEqual(self.read(), [])

    def test_umu_shortcut_identity_and_32bit_layer(self):
        unsigned = '4026531852'
        packed = str((int(unsigned)<<32)|0x02000000)
        self.process(app='123', libraries=('liblsfg-vk-layer.x86.so',),
                     extras=(b'UMU_STEAM_GAME_ID='+packed.encode(),))
        self.assertEqual(self.read(unsigned), [{'provider':'lsfg-vk','label':'LSFG-VK','status':'detected'}])
        self.assertEqual(self.read('123'), [])

    def test_external_backend_refresh_and_session_change(self):
        plugin = main.Plugin()
        source = {'provider':'lsfg-vk','label':'LSFG-VK','status':'detected'}
        calls = []
        def external(action, appid):
            calls.append((action, appid))
            return {'sources': [source] if appid == APP else []}
        async def internal(action, appid, *args):
            return {'state':'ready','provider':'FSR','folder':'/not-returned'}
        async def exercise():
            with patch.object(main,'framegen_command',side_effect=external), \
                 patch.object(plugin,'_framegen_action',side_effect=internal), \
                 patch.object(main,'FRAMEGEN_AUTO_RETRY_DELAYS',(0,)), \
                 patch.object(main,'EXTERNAL_FG_POLL_SECONDS',0):
                await plugin.report_current_framegen_game(APP,'First')
                await plugin._framegen_scan_task
                await plugin._external_fg_task
                first = await plugin.get_current_framegen_result()
                self.assertEqual(first['external_sources'],[source])
                self.assertEqual(first['state'],'ready')
                self.assertNotIn('folder',first)
                internal_task = plugin._framegen_scan_task
                await plugin.report_current_framegen_game(APP,'First')
                await plugin._external_fg_task
                self.assertIs(plugin._framegen_scan_task,internal_task)
                self.assertEqual(calls, [('external',APP)] * 2)
                await plugin.report_current_framegen_game(OTHER,'Second')
                self.assertNotIn('external_sources',await plugin.get_current_framegen_result())
                await plugin._external_fg_task
                await plugin._framegen_scan_task
                self.assertNotIn('external_sources',await plugin.get_current_framegen_result())
                await plugin.report_current_framegen_game(None)
                self.assertIsNone(plugin._external_fg_game)
        asyncio.run(exercise())


if __name__ == '__main__':
    unittest.main()
