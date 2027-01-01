"""Actual Vulkan/Advanced lease: load saved overlays while game keeps rendering.

Uses real plugin save_settings, native config publication and live telemetry
on lavapipe/Xvfb. No handheld sensor or physical Steam UI claim.
"""
import asyncio
import copy
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import main
from claw_advanced import Receiver

icds=sorted(Path(os.environ.get('CLAW_TEST_ICD_DIR','/usr/share/vulkan/icd.d')).glob('lvp_icd*.json'))
assert icds
with tempfile.TemporaryDirectory() as d:
    p=Path(d);home=p/'home';home.mkdir()
    main.BASE=home/'.config/ClawMetrics';main.CONFIG=main.BASE/'settings.json';main.HUD=main.BASE/'MangoHud.conf'
    layouts=[]
    for i,name in enumerate(('horizontal','vertical','two-rows','graph-focus')):
        doc=json.loads((ROOT/'assets/modular'/f'{name}.json').read_text())
        doc['root']['id']=f'live-switch-{i}'
        layouts.append(doc)
    sizes=(18,26,28,22)
    presets={str(i+1):{'version':3,'modular_layout':doc,'modular_enabled':True,'fontsize':sizes[i],
                        'font_family':('barlow','quantico','victormono','tomorrow')[i],
                        'font_italic':i==2} for i,doc in enumerate(layouts)}
    settings=main.normalize({'modular_layout':layouts[0],'modular_enabled':True,'renderer_mode':'advanced',
                             'style_presets':presets,'active_style':'1','fontsize':sizes[0]})
    with patch.object(main,'user_home',return_value=home),patch.object(main,'install_native_manifest'),patch.object(main,'install_short_launcher'):
        main.install_font();main.install_condensed_fonts()
        plugin=main.Plugin();plugin._current_settings=settings
        assert asyncio.run(plugin.save_settings(settings))['ok']
        config=main.native_hud_path()
        manifest={'file_format_version':'1.0.0','layer':{'name':'VK_LAYER_CLAW_METRICS_switch_ci',
            'type':'GLOBAL','api_version':'1.3.0','implementation_version':'1','description':'Live saved-overlay switch',
            'library_path':str(ROOT/'native64/libMangoHud.so'),
            'functions':{'vkGetInstanceProcAddr':'overlay_GetInstanceProcAddr','vkGetDeviceProcAddr':'overlay_GetDeviceProcAddr'}}}
        (p/'switch.json').write_text(json.dumps(manifest))
        receiver=Receiver(main.BASE/'modular.layout.sock',os.getuid());plugin._advanced_receiver=receiver
        env={**os.environ,'VK_LAYER_PATH':str(p),'VK_INSTANCE_LAYERS':'VK_LAYER_CLAW_METRICS_switch_ci',
             'VK_ICD_FILENAMES':str(icds[0]),'DISABLE_MANGOHUD':'1','MANGOHUD_CONFIGFILE':str(config),
             'MANGOHUD_CONFIG':'read_cfg,fps_limit=60','CLAW_METRICS_VERIFY':'1','SteamAppId':'723456'}
        log=p/'switch.log'
        with log.open('w') as out:
            proc=subprocess.Popen(['xvfb-run','-a','vkcube','--c','1800','--width','1280','--height','720'],env=env,stdout=out,stderr=out)
            source=None;last_sample=None
            def snapshot(renew=True):
                global source,last_sample
                assert proc.poll() is None, ('Game exited during overlay switch',proc.returncode,log.read_text(errors='replace')[-6000:])
                response=asyncio.run(plugin.get_advanced_snapshot('723456',source if renew else None))
                sample=response.get('sample')
                if sample and sample['readings'].get('fps.value','--')!='--':
                    source=sample['source'];last_sample=response
                return response
            def wait_for(predicate,renew=True,timeout=10):
                end=time.monotonic()+timeout
                while time.monotonic()<end:
                    response=snapshot(renew)
                    text=log.read_text(errors='replace')
                    if predicate(response,text):return text
                    time.sleep(.15)
                raise AssertionError(('Missing live evidence',log.read_text(errors='replace')[-6000:]))
            try:
                # A native frame must have uploaded fonts before the Advanced lease.
                wait_for(lambda r,t:source is not None and 'CLAW_MODULAR' in t,renew=False,timeout=15)
                wait_for(lambda r,t:'CLAW_ADVANCED native_suppressed=1' in t)
                for i,size in enumerate(sizes[1:],1):
                    # Same live config publication as QAM Load, not direct fixture edits.
                    current=plugin._current_settings
                    saved=current['style_presets'][str(i+1)]
                    selected={**current,**{key:saved[key] for key in ('modular_layout','modular_enabled','fontsize','font_family','font_italic')},'active_style':str(i+1)}
                    result=asyncio.run(plugin.save_settings(selected));assert result['ok']
                    sig=rf'CLAW_VK_FONT_RELOAD size={size} old_uploaded=(\d)'
                    text=wait_for(lambda r,t:bool(re.search(sig,t)) and r.get('settings',{}).get('active_style')==str(i+1))
                    advanced=text.split('CLAW_ADVANCED native_suppressed=1',1)[1]
                    assert 'CLAW_ADVANCED native_suppressed=0' not in advanced,advanced[-4000:]
                    match=re.search(sig,advanced);assert match,advanced[-4000:]
                    if i>=2:assert match.group(1)=='0',('Expected atlas rebuild with no intervening native upload',match.group(0))
                    assert last_sample['sample']['readings']['fps.value']!='--'
                    print('PASS live saved overlay',i+1,'font size',size,'game running, Advanced telemetry continues')
                # Stop renewal, ensure fallback uploads the latest atlas and draws.
                wait_for(lambda r,t:'CLAW_ADVANCED native_suppressed=0' in t.split('CLAW_ADVANCED native_suppressed=1',1)[-1]
                         and re.search(r'CLAW_MODULAR .*? root=live-switch-3 ',t.split('CLAW_ADVANCED native_suppressed=1',1)[-1]),renew=False,timeout=10)
                assert proc.wait(timeout=45)==0
            finally:
                if proc.poll() is None:proc.kill();proc.wait()
                receiver.close()
        print('PASS actual Vulkan: three different saved overlays while Advanced owns the HUD, no intermediate native upload, native fallback and clean game exit.')
