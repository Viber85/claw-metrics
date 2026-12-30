"""Cross-language DevLab document -> bounded transport -> native snapshot tests."""
from pathlib import Path
import importlib.util
import os
import subprocess
import tempfile
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('schema', ROOT/'experiments/modular/schema.py')
schema = importlib.util.module_from_spec(spec)
spec.loader.exec_module(schema)
with tempfile.TemporaryDirectory() as directory:
    tmp=Path(directory);binary=tmp/'transport'
    subprocess.run(['g++','-std=c++14','-Wall','-Wextra','-Werror','-O1','-pthread',
                    '-fsanitize=address,undefined','-fno-omit-frame-pointer',
                    '-I',str(ROOT/'experiments/native'),str(ROOT/'tools/modular_transport_probe.cpp'),'-o',str(binary)],check=True)
    for name in ('two-rows','graph-focus','center-left','center-right'):
        source='graph-focus' if name.startswith('center-') else name
        doc=schema.load_layout((ROOT/f'experiments/modular/{source}.json').read_text())
        if name.startswith('center-'):doc.update(anchor=name,y=-22)
        doc.update(paddingX=27,paddingY=13,paddingLeft=0,paddingBottom=21)
        doc['root'].update(id='čćž'*20,background='#112233',opacity=44,outline=True)
        last=doc['root']
        while last['children']:last=last['children'][-1]
        from copy import deepcopy
        # The editor can split a legacy TDP metric into these two tokens.
        # The native decoder must accept both or reject the entire edited HUD.
        icon=deepcopy(last)
        icon.update(id='cpu-icon-v7',token='icon.cpu',width=22,height=22,color='#ABCDEF')
        doc['root']['children'].append(icon)
        for token in ('tdp.label', 'tdp.reading'):
            metric = deepcopy(last)
            metric.update(id=token, token=token, minWidth=72, paddingLeft=6, paddingRight=3)
            doc['root']['children'].append(metric)
        separator=deepcopy(last)
        separator.update(id='separator-v6',token='separator',color='#ABCDEF',axis='column',
                         width=38,height=4,cornerRadius=2,separatorOpacity=37)
        doc['root']['children'].append(separator)
        doc['root']['children'][0].update(selfAlign='end',paddingX=9,paddingY=5,outline=True,outlineColor='#FFAA22',outlineWidth=4,outlineOpacity=35,cornerRadius=1000,fontWeight='semibold')
        encoded=tmp/(name+'.layout');encoded.write_text(schema.encode_native(doc))
        subprocess.run([str(binary),str(encoded)],check=True,env={**os.environ,'ASAN_OPTIONS':'detect_leaks=0'})

    # Keep the older V9 reader working and exercise the exact new V10 records.
    segment_probe=tmp/'segment-transport'
    subprocess.run(['g++','-std=c++14','-Wall','-Wextra','-Werror','-O1','-pthread',
                    '-fsanitize=address,undefined','-fno-omit-frame-pointer',
                    '-I',str(ROOT/'experiments/native'),str(ROOT/'tools/segment_transport_probe.cpp'),'-o',str(segment_probe)],check=True)
    layout=schema.load_layout((ROOT/'experiments/modular/two-rows.json').read_text())
    base=deepcopy(layout['root']['children'][0]['children'][0])
    base.update(id='ring-old',kind='metric',children=[],token='indicator.cpu.load',width=72,height=72,
                indicator=dict(shape='ring',min=0,max=100,thickness=8,rounded=True,fillOpacity=100,trackOpacity=80,trackColor='#50545C',thresholds=[]))
    layout['root']['children']=[base]
    v9=tmp/'v9.layout';v9.write_text(schema.encode_native(layout))
    for shape,count,gap in [('segmented',12,3),('radial-segments',24,2.5)]:
        metric=deepcopy(base);metric.update(id=shape,indicator={**base['indicator'],'shape':shape,'segmentCount':count,'segmentGap':gap})
        layout['root']['children'].append(metric)
    v10=tmp/'v10.layout';v10.write_text(schema.encode_native(layout))
    subprocess.run([str(segment_probe),str(v9),str(v10)],check=True,env={**os.environ,'ASAN_OPTIONS':'detect_leaks=0'})

    # V11 must carry the new group field alongside both older and segmented indicators.
    container=deepcopy(schema.load_layout((ROOT/'experiments/modular/two-rows.json').read_text())['root']['children'][0])
    container.update(id='skew-group',backgroundSkew=-20,children=layout['root']['children'])
    layout['root']['children']=[container]
    v11=tmp/'v11.layout';v11.write_text(schema.encode_native(layout))
    subprocess.run([str(segment_probe),str(v9),str(v10),str(v11)],check=True,env={**os.environ,'ASAN_OPTIONS':'detect_leaks=0'})

    resolution_probe=tmp/'resolution-transport'
    subprocess.run(['g++','-std=c++14','-Wall','-Wextra','-Werror','-O1','-pthread',
                    '-fsanitize=address,undefined','-fno-omit-frame-pointer',
                    '-I',str(ROOT/'experiments/native'),str(ROOT/'tools/resolution_transport_probe.cpp'),'-o',str(resolution_probe)],check=True)
    layout=schema.load_layout((ROOT/'experiments/modular/two-rows.json').read_text())
    legacy=tmp/'resolution-legacy.layout';legacy.write_text(schema.encode_native(layout))
    template=tmp/'resolution-template.layout';template.write_text(schema.encode_native({**layout,'autoScale':True,'referenceWidth':1280,'referenceHeight':800}))
    off=tmp/'resolution-off.layout';off.write_text(schema.encode_native({**layout,'autoScale':False,'referenceWidth':1280,'referenceHeight':800}))
    subprocess.run([str(resolution_probe),str(legacy),str(template),str(off)],check=True,env={**os.environ,'ASAN_OPTIONS':'detect_leaks=0'})

    gradient_probe=tmp/'gradient-transport'
    subprocess.run(['g++','-std=c++14','-Wall','-Wextra','-Werror','-O1','-pthread',
                    '-I',str(ROOT/'experiments/native'),str(ROOT/'tools/gradient_transport_probe.cpp'),'-o',str(gradient_probe)],check=True)
    layout=schema.load_layout((ROOT/'experiments/modular/two-rows.json').read_text())
    base=deepcopy(layout['root']['children'][0]['children'][0])
    icon=deepcopy(base);icon.update(id='oriented-icon',token='icon.cpu',width=22,height=22,iconRotation=90,iconFlipX=True)
    gauge=deepcopy(base);gauge.update(id='gradient-gauge',token='indicator.cpu.load',width=72,height=72,
        indicator=dict(shape='radial-segments',segmentCount=12,segmentGap=2,min=0,max=100,thickness=8,rounded=True,fillOpacity=100,trackOpacity=80,trackColor='#50545C',thresholds=[{'value':90,'color':'#FF0000'}],gradient={'colors':['#FF0000','#00FF00','#0000FF'],'reverse':True}))
    solid=deepcopy(gauge);solid['id']='solid-gauge';del solid['indicator']['gradient']
    layout.update(autoScale=True,referenceWidth=1280,referenceHeight=800)
    layout['root']['children']=[icon,gauge,solid]
    v16=tmp/'v16.layout';v16.write_text(schema.encode_native(layout));assert v16.read_text().startswith('CLAW_MODULAR_V16\n')
    subprocess.run([str(gradient_probe),str(v16)],check=True)
