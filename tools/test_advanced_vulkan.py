"""Use real Vulkan game render, local telemetry, lease and automatic fallback."""
import asyncio, json, os, subprocess, sys, tempfile, time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import main
from claw_advanced import Receiver
icds=sorted(Path("/usr/share/vulkan/icd.d").glob("lvp_icd*.json"))
assert icds
with tempfile.TemporaryDirectory() as d:
    p=Path(d);main.BASE=p/"profile"
    main.install_font();main.install_condensed_fonts()
    doc=json.loads((ROOT/"assets/modular/horizontal.json").read_text())
    settings=main.normalize({"modular_layout":doc,"modular_enabled":True,"renderer_mode":"advanced"})
    main.publish_modular(settings)
    main.write_atomic(main.tdp_path(),"TDP 20W\n")
    main.write_atomic(main.draw_path(),"DRAW 18W\n")
    config=p/"MangoHud.conf";config.write_text(main.mango_config(settings,native_spacing=True)+"fps_limit=60\n")
    manifest={"file_format_version":"1.0.0","layer":{"name":"VK_LAYER_CLAW_METRICS_advanced_ci","type":"GLOBAL","api_version":"1.3.0","implementation_version":"1","description":"Advanced HUD test","library_path":str(ROOT/"native64/libMangoHud.so"),"functions":{"vkGetInstanceProcAddr":"overlay_GetInstanceProcAddr","vkGetDeviceProcAddr":"overlay_GetDeviceProcAddr"}}}
    (p/"advanced.json").write_text(json.dumps(manifest))
    receiver=Receiver(main.BASE/"modular.layout.sock",os.getuid())
    plugin=main.Plugin();plugin._current_settings=settings;plugin._advanced_receiver=receiver
    env={**os.environ,"VK_LAYER_PATH":str(p),"VK_INSTANCE_LAYERS":"VK_LAYER_CLAW_METRICS_advanced_ci","VK_ICD_FILENAMES":str(icds[0]),"DISABLE_MANGOHUD":"1","MANGOHUD_CONFIGFILE":str(config),"CLAW_METRICS_VERIFY":"1","SteamAppId":"723456"}
    log=p/"vulkan.log"
    with log.open("w") as out:
        proc=subprocess.Popen(["xvfb-run","-a","vkcube","--c","850","--width","1280","--height","720"],env=env,stdout=out,stderr=out)
        try:
            start=time.monotonic();leased=False;lease_at=0;observed=[];source=None
            while proc.poll() is None and time.monotonic()-start<35:
                drawn=source if leased and time.monotonic()-lease_at<4 else None
                response=asyncio.run(plugin.get_advanced_snapshot("723456",drawn))
                sample=response.get("sample")
                if sample and sample["readings"].get("fps.value","--")!="--":
                    observed.append(sample["readings"]["fps.value"])
                    if not leased and time.monotonic()-start>3:
                        leased=True;lease_at=time.monotonic()
                    source=sample["source"]
                time.sleep(.25)
            assert proc.wait(timeout=10)==0
        finally:
            if proc.poll() is None:proc.kill();proc.wait()
            receiver.close()
    text=log.read_text(errors="replace")
    assert len(observed)>5,("No live packets",text[-4000:])
    assert "CLAW_ADVANCED native_suppressed=1" in text,text[-4000:]
    assert "CLAW_ADVANCED native_suppressed=0" in text,text[-4000:]
    assert text.index("native_suppressed=1")<text.index("native_suppressed=0")
    assert "CLAW_MODULAR" in text.split("native_suppressed=0")[-1]
    print("PASS real Vulkan telemetry, credential/app match, native lease suppression and expiry fallback.",len(observed),"samples")
