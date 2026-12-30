"""Real ImGui text measurement and draw-list fixtures for modular layout v1."""
import argparse
import base64
import gzip
import hashlib
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from check_native_layout import HASHES
spec = importlib.util.spec_from_file_location('schema', ROOT / 'experiments/modular/schema.py')
schema = importlib.util.module_from_spec(spec)
spec.loader.exec_module(schema)

TEXT = {'fps.label':'FPS', 'fps.value':'84', 'fps.ms':'11.9 ms', 'cpu.label':'CPU',
        'cpu.load':'36%', 'cpu.temp':'54°C', 'cpu.clock':'3500 MHz', 'cpu.power':'8.6 W',
        'gpu.label':'GPU', 'gpu.load':'72%', 'gpu.temp':'52°C', 'gpu.clock':'1750 MHz',
        'gpu.power':'12.4 W', 'ram.label':'RAM', 'ram.value':'12.6 GiB',
        'vram.label':'VRAM', 'vram.value':'7.4 GiB', 'tdp.value':'TDP 28 W',
        'battery.value':'75%', 'battery.power':'DRAW 27 W', 'battery.time':'02:15', 'time.value':'22:15'}


def fixture(document):
    nodes = []
    def flatten(n):
        index = len(nodes)
        nodes.append((n, []))
        for child in n['children']:
            nodes[index][1].append(flatten(child))
        return index
    flatten(document['root'])
    lines = ['inline std::vector<claw_modular::Node> fixture(){', f'std::vector<claw_modular::Node> out({len(nodes)});']
    for i, (n, children) in enumerate(nodes):
        for key, value in [('id',json.dumps(n['id'])), ('token',json.dumps(n['token'])),
                           ('group',str(n['kind']=='group').lower()), ('visible',str(n['visible']).lower()),
                           ('axis','claw_modular::Axis::'+n['axis'].title()),
                           ('align','claw_modular::Align::'+n['align'].title()),
                           ('gap',str(n['gap'])), ('padding',str(n['padding'])),
                           ('scale',str(n['scale']/100)), ('width',str(n['width'])),
                           ('height',str(n['height'])), ('children','{'+','.join(map(str,children))+'}')]:
            lines.append(f'out[{i}].{key}={value};')
    lines += ['return out;}', 'inline std::string reading(const std::string& key){']
    for key, text in TEXT.items():
        lines.append('if(key=='+json.dumps(key)+')return '+json.dumps(text, ensure_ascii=False)+';')
    lines += ['return "--";}', 'inline ImU32 color(const std::string& key){',
              'if(key.find("fps")==0||key=="gpu.label")return IM_COL32(48,229,80,255);',
              'if(key=="cpu.label")return IM_COL32(55,201,239,255);',
              'if(key=="tdp.value")return IM_COL32(255,189,69,255);',
              'if(key=="battery.power"||key=="ram.label"||key=="vram.label")return IM_COL32(190,110,220,255);',
              'return IM_COL32(240,242,245,255); }']
    return '\n'.join(lines)


def raster(path):
    import numpy as np
    from PIL import Image
    data = json.loads(path.read_text())
    atlas = np.asarray(Image.open(path.with_name(path.stem+'-atlas.pgm')), dtype=float)/255
    h,w=data['height'],data['width']; canvas=np.empty((h,w,3),dtype=float);canvas[:]=[25,38,54]
    for draw in data['lists']:
        vertices=np.asarray(draw['v'],dtype=float);indices=draw['idx']
        for command in draw['cmd']:
            start,count,cx,cy,cx2,cy2=command[:6];base=command[6] if len(command)>6 else 0
            for offset in range(int(start),int(start+count),3):
                v=vertices[[indices[offset]+base,indices[offset+1]+base,indices[offset+2]+base]];xy=v[:,:2]
                lo=np.maximum(np.floor(xy.min(0)).astype(int),[max(0,int(cx)),max(0,int(cy))]);hi=np.minimum(np.ceil(xy.max(0)).astype(int),[min(w,int(cx2)),min(h,int(cy2))])
                if np.any(hi<=lo):continue
                a,b,c=xy;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
                if abs(den)<1e-8:continue
                yy,xx=np.mgrid[lo[1]:hi[1],lo[0]:hi[0]];xx=xx+.5;yy=yy+.5
                u=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den
                vv=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;ww=1-u-vv
                mask=(u>=0)&(vv>=0)&(ww>=0);weight=np.stack([u,vv,ww],axis=-1)
                uv=weight@v[:,2:4];tx=np.clip(uv[:,:,0]*atlas.shape[1]-.5,0,atlas.shape[1]-1);ty=np.clip(uv[:,:,1]*atlas.shape[0]-.5,0,atlas.shape[0]-1)
                ix=tx.astype(int);iy=ty.astype(int);jx=np.minimum(ix+1,atlas.shape[1]-1);jy=np.minimum(iy+1,atlas.shape[0]-1);fx=tx-ix;fy=ty-iy
                alpha_tex=(atlas[iy,ix]*(1-fx)+atlas[iy,jx]*fx)*(1-fy)+(atlas[jy,ix]*(1-fx)+atlas[jy,jx]*fx)*fy
                packed=v[:,4].astype(np.uint32);colors=np.stack([(packed>>shift)&255 for shift in (0,8,16,24)],axis=-1).astype(float)
                col=weight@colors;alpha=(col[:,:,3]/255*alpha_tex*mask)[:,:,None];region=canvas[lo[1]:hi[1],lo[0]:hi[0]];region[:]=col[:,:,:3]*alpha+region*(1-alpha)
    Image.fromarray(np.clip(canvas,0,255).astype('uint8')).save(path.with_suffix('.png'))


def run(args):
    output=pathlib.Path(args.render_dir);output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as directory:
        tmp=pathlib.Path(directory);imgui=tmp/'imgui';imgui.mkdir()
        for name,expected in HASHES.items():
            if args.imgui_dir:data=(pathlib.Path(args.imgui_dir)/name).read_bytes()
            else:
                with urllib.request.urlopen('https://raw.githubusercontent.com/ocornut/imgui/v1.89.9/'+name,timeout=30) as response:data=response.read()
            data=(data.decode().rstrip()+'\n').encode();assert hashlib.sha256(data).hexdigest()==expected,name
            (imgui/name).write_bytes(data)
        if args.font:
            font=pathlib.Path(args.font)
            import main
            assert main.valid_git_font(font.read_bytes(),main.BARLOW_BLOBS['regular'][1]),'Unexpected Barlow font'
        else:
            font=tmp/'ClawSans.ttf';font.write_bytes(gzip.decompress(base64.b64decode((ROOT/'assets/ClawSans.ttf.gz.b64').read_bytes())))
            import main
            assert hashlib.sha256(font.read_bytes()).hexdigest()==main.FONT_SHA256
        for name in (() if args.classic_only else ('metric-indicators',) if args.indicators_only else ('metric-icons',) if args.icons_only else ('fps-tight',) if args.fps_only else ('element-styles',) if args.elements_only else ('pill-overlay',) if args.pill_only else ('battery-discharging','battery-charging') if args.battery_only else ('group-tight','group-spaced') if args.spacing_only else ('graph-color',) if args.graph_only else ('two-rows','graph-focus','horizontal','vertical','graph-below','separator','superscript','center-left','center-right','graph-color','group-tight','group-spaced','battery-discharging','battery-charging','pill-overlay','element-styles','fps-tight','metric-icons','metric-indicators')):
            source='group-spacing' if name in ('metric-icons','metric-indicators') or name.startswith(('group-','battery-','pill-','element-','fps-')) else 'graph-focus' if name=='graph-color' else 'vertical' if name.startswith('center-') else 'graph-below' if name=='separator' else 'horizontal' if name=='superscript' else name
            preset=ROOT/('tests/fixtures' if source in ('graph-below','group-spacing') else 'assets/modular' if source in ('horizontal','vertical') else 'experiments/modular')/(source+'.json')
            document=schema.load_layout(preset.read_text())
            if name=='metric-icons':
                from copy import deepcopy
                icons=json.loads((ROOT/'src/modular/metric-icons.json').read_text())
                metric=deepcopy(document['root']['children'][0]['children'][0]['children'][0])
                # Keep a real text node so missing-reading rejection remains tested.
                metric.update(id='icon-fixture-fps',token='fps.value',name='FPS',width=180,height=44,scale=100)
                document.update(anchor='top-left',x=10,y=10,paddingX=10,paddingY=10)
                document['root'].update(axis='row',align='center',gap=8,children=[metric])
                for i,(token,icon) in enumerate(icons.items()):
                    n=deepcopy(metric);n.update(id='fixture-'+token,token=token,name=icon['label'],width=24+i*2,height=24+i*2+(12 if i%2 else 0),color='#ABCDEF',scale=100,iconRotation=90*(i%4),iconFlipX=bool(i%2),iconFlipY=bool(i%3))
                    document['root']['children'].append(n)
                document=schema.validate_layout(document)
            if name=='metric-indicators':
                from copy import deepcopy
                metric=deepcopy(document['root']['children'][0]['children'][0]['children'][0])
                metric.update(id='indicator-fixture-fps',token='fps.value',name='FPS',width=180,height=44,scale=100)
                document.update(anchor='top-left',x=10,y=10,paddingX=10,paddingY=10)
                document['root'].update(axis='row',align='center',gap=12,children=[metric])
                for i,(shape,token,w,h) in enumerate([('horizontal','indicator.cpu.load',110,16),('vertical','indicator.gpu.load',16,64),('ring','indicator.ram.value',64,64),('semicircle','indicator.vram.value',88,44),('horizontal','indicator.vram.temp',110,16),('segmented','indicator.cpu.load',128,16),('radial-segments','indicator.battery.value',72,72)]):
                    n=deepcopy(metric)
                    n.update(id='fixture-indicator-'+str(i),token=token,width=w,height=h,color='#00FFFF',indicator=dict(shape=shape,min=0,max=32 if token=='indicator.ram.value' else 16 if token=='indicator.vram.value' else 100,thickness=8,rounded=True,fillOpacity=100,trackOpacity=80,trackColor='#50545C',thresholds=[{'value':16 if token=='indicator.ram.value' else 8 if token=='indicator.vram.value' else 60,'color':'#FFAA00'}]))
                    if shape in ('segmented','radial-segments'):n['indicator'].update(segmentCount=16,segmentGap=2,rounded=shape=='segmented')
                    document['root']['children'].append(n)
                document=schema.validate_layout(document)
            if name=='fps-tight':
                document.update(paddingX=10,paddingY=10)
                readings=document['root']['children'][0]
                fps=readings['children'][0];fps['axis']='row';fps['gap']=6
                fps['children']=fps['children'][:2];fps['children'][1].update(scale=201,background='#303F56',paddingX=0,paddingY=0)
            if name=='element-styles':
                document.update(paddingX=10,paddingY=10)
                readings=document['root']['children'][0];readings['gap']=14
                document['root']['children'][-1].update(paddingX=6,paddingY=4)
                rows=readings['children'][1];rows['axis']='row';rows['gap']=14
                for index,row in enumerate(rows['children']):
                    row.update(paddingX=14,paddingY=9,outline=True,outlineWidth=2 if index==0 else 4,outlineColor='#00DDBB' if index==0 else '#FFAA44',outlineOpacity=100 if index==0 else 35,background='#203046')
                    row['children'][1].update(paddingX=6,paddingY=3)
            if name=='pill-overlay':
                document.update(paddingX=80,paddingY=14)
            if name.startswith('battery-'):
                document['root']['gap']=6
                readings=document['root']['children'][0];readings['gap']=18
                readings['children'][1]['gap']=8
                for row in readings['children'][1]['children']:row['gap']=6
            if name=='group-spaced':
                document['root']['gap']=8
                readings=document['root']['children'][0]
                readings['gap']=28
                readings['children'][1]['gap']=24
            if name=='graph-color':
                def graph_colors(node):
                    if node['token']=='graph':node['color']='#FF00FF'
                    for child in node['children']:graph_colors(child)
                graph_colors(document['root'])
            if name.startswith('center-'):document.update(anchor=name,x=16,y=0)
            if name=='separator':
                from copy import deepcopy
                line=deepcopy(document['root']['children'][-1])
                line.update(id='fixture-separator',token='separator',name='Separator line',axis='column',width=54,height=5,color='#ABCDEF',cornerRadius=2,separatorOpacity=55)
                document['root']['children'].insert(1,line)
                document=schema.validate_layout(document)
            if name=='horizontal':
                document['root']['children'][0]['selfAlign']='end'
            (tmp/'modular_fixture.h').write_text(fixture(document))
            transport=tmp/'input.layout';transport.write_text(schema.encode_native(document))
            binary=tmp/'probe'
            subprocess.run(['g++','-std=c++14','-O1','-I',str(imgui),'-I',str(tmp),'-I',str(ROOT/'experiments/native'),
                            str(ROOT/'tools/modular_imgui_probe.cpp'),*[str(imgui/n) for n in HASHES if n.endswith('.cpp')],'-o',str(binary)],check=True)
            for width,height in (((1280,800),) if name=='superscript' else ((1280,800),(1920,1080))):
                for style in (range(1) if name in ('superscript','metric-icons','metric-indicators') or name.startswith(('center-','group-','battery-','pill-','element-','fps-')) else range(6)):
                    target=output/f'{name}-{width}x{height}-style{style}'
                    subprocess.run([str(binary),str(font),str(width),str(height),str(target),str(transport),str(style),*(['pill'] if name=='pill-overlay' else ['charging' if name=='battery-charging' else '1'] if name in ('superscript','fps-tight') or name.startswith('battery-') else [])],check=True)
                    raster(target.with_suffix('.json'))

        if args.graph_only or args.spacing_only or args.battery_only or args.pill_only or args.elements_only or args.fps_only or args.icons_only or args.indicators_only:return

        binary=tmp/'classic-probe'
        subprocess.run(['g++','-std=c++14','-O1','-I',str(imgui),'-I',str(ROOT/'experiments/native'),str(ROOT/'tools/classic_units_probe.cpp'),*[str(imgui/n) for n in HASHES if n.endswith('.cpp')],'-o',str(binary)],check=True)
        target=output/'classic-units'
        subprocess.run([str(binary),str(font),str(target)],check=True)
        raster(target.with_suffix('.json'))

        binary=tmp/'classic-row-probe'
        subprocess.run(['g++','-std=c++14','-O1','-I',str(imgui),'-I',str(ROOT/'experiments/native'),str(ROOT/'tools/classic_row_probe.cpp'),*[str(imgui/n) for n in HASHES if n.endswith('.cpp')],'-o',str(binary)],check=True)
        target=output/'classic-row'
        subprocess.run([str(binary),str(font),str(target)],check=True)
        raster(target.with_suffix('.json'))


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--imgui-dir');parser.add_argument('--font');parser.add_argument('--classic-only',action='store_true');parser.add_argument('--graph-only',action='store_true');parser.add_argument('--spacing-only',action='store_true');parser.add_argument('--battery-only',action='store_true');parser.add_argument('--pill-only',action='store_true');parser.add_argument('--elements-only',action='store_true');parser.add_argument('--fps-only',action='store_true');parser.add_argument('--icons-only',action='store_true');parser.add_argument('--indicators-only',action='store_true');parser.add_argument('--render-dir',required=True);run(parser.parse_args())
