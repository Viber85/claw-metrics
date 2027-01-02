"""Compare actual browser preview rectangles with real ImGui and production slots."""
import argparse,copy,hashlib,json,pathlib,re,shutil,subprocess,tempfile,urllib.request,os
from check_modular_imgui import HASHES,ROOT,TEXT,raster,schema


def node(name,children=(),token=None,axis='row',**extra):
    return dict(id=name,name=name,kind='metric' if token else 'group',token=token or 'fps.value',children=list(children),axis=axis,align='start',selfAlign='auto',visible=True,gap=6,padding=0,scale=100,width=180,height=44,color='',background='',opacity=100,outline=False,**extra)


def fixture():
    groups=[]
    for key in ('cpu','gpu'):
        readings=node(key+'-readings',[node(key+'-'+part,token=key+'.'+part) for part in ('load','temp','clock')])
        group=node(key,[node(key+'-label',token=key+'.label'),readings],axis='column',paddingX=12,paddingY=8)
        group.update(background='#152C55',gap=2,cornerRadius=1000 if key=='cpu' else 8)
        if key=='cpu':group.update(outline=True,outlineColor='#00DDBB',outlineWidth=2)
        groups.append(group)
    memory=[]
    for key in ('ram','vram'):
        group=node(key,[node(key+'-label',token=key+'.label'),node(key+'-value',token=key+'.value',paddingX=0,paddingY=3)],paddingX=12,paddingY=4)
        group.update(background='#152C55',gap=8,cornerRadius=0 if key=='ram' else 1000);memory.append(group)
    groups[0]['fontWeight']='semibold';groups[0]['children'][0]['fontWeight']='bold'
    twins=node('twins',[node('ram-light',token='ram.value',fontWeight='light'),node('ram-bold',token='ram.value',fontWeight='bold')],fontWeight='semibold')
    return schema.validate_layout(dict(schema='claw-modular-layout',version=1,anchor='top-left',x=16,y=16,paddingX=13,paddingY=7,root=node('overlay',[node('processors',groups),node('memory',memory),twins],axis='column')))


def run(args):
    output=pathlib.Path(args.output).resolve();output.mkdir(parents=True,exist_ok=True)
    # Use the actual production reservation strings, not shorter sample readings.
    adapter=(ROOT/'experiments/modular/mangohud_adapter.inc').read_text()
    def strings(pattern):return re.findall(r'"([^"]*)"',re.search(pattern,adapter).group(1))
    keys=strings(r'keys\[\]=\{([^}]+)\}')
    slots=strings(r'slots\[\]=\{([^}]+)\}')
    assert len(keys)==len(slots)==32
    with tempfile.TemporaryDirectory() as directory:
        tmp=pathlib.Path(directory);imgui=tmp/'imgui';imgui.mkdir()
        for name,digest in HASHES.items():
            raw=(pathlib.Path(args.imgui_dir)/name).read_bytes() if args.imgui_dir else urllib.request.urlopen('https://raw.githubusercontent.com/ocornut/imgui/v1.89.9/'+name,timeout=30).read()
            raw=(raw.decode().rstrip()+'\n').encode();assert hashlib.sha256(raw).hexdigest()==digest
            (imgui/name).write_bytes(raw)
        probe=tmp/'probe'
        subprocess.run(['g++','-std=c++14','-O1','-I',str(imgui),'-I',str(ROOT/'experiments/native'),str(ROOT/'tools/preview_parity_probe.cpp'),*[str(imgui/name) for name in HASHES if name.endswith('.cpp')],'-o',str(probe)],check=True)
        snapshot=tmp/'snapshot.tsv';snapshot.write_text(''.join(f'{key}\t{TEXT[key]}\t{slot}\n' for key,slot in zip(keys,slots) if key in TEXT))
        cases=[]
        for size in (18,12,28):
            for units in (True,False):
                for weight in ('Regular','Light','SemiBold','Bold'):
                    doc=fixture();doc['root']['scale']={12:85,18:100,28:125}[size]
                    name=f'{size}-{int(units)}-{weight.lower()}'
                    transport=tmp/'layout';target=output/name
                    def native():
                        transport.write_text(schema.encode_native(doc))
                        font=pathlib.Path(args.font_dir)/f'BarlowSemiCondensed-{weight}.ttf'
                        subprocess.run([str(probe),str(font),str(transport),str(snapshot),str(target),str(size),str(int(units))],check=True)
                        return json.loads(target.with_suffix('.json').read_text())['boxes']
                    boxes=native()
                    # Reproduce the user's padded RAM/VRAM values: align each
                    # lower card with its processor card to the nearest pixel.
                    for index,key in enumerate(('ram','vram')):
                        target_width=boxes[('cpu','gpu')[index]][2]
                        delta=target_width-boxes[key][2]
                        assert delta>=0
                        doc['root']['children'][1]['children'][index]['children'][1]['paddingX']=round(delta/2)
                    boxes=native()
                    for upper,lower in (('cpu','ram'),('gpu','vram')):assert abs(boxes[upper][2]-boxes[lower][2])<=1.001
                    cases.append(dict(layout=doc,size=size,units=units,weight=weight.lower(),boxes=boxes))
                    if size==18 and units and weight=='Regular':raster(target.with_suffix('.json'))
                    doc=copy.deepcopy(doc)
                    doc.update(paddingLeft=0,paddingRight=24,paddingTop=3,paddingBottom=12)
                    cpu=doc['root']['children'][0]['children'][0]
                    cpu.update(paddingLeft=2,paddingRight=19,paddingTop=14,paddingBottom=5)
                    load=cpu['children'][1]['children'][0]
                    load.update(minWidth=95,paddingLeft=7,paddingRight=2,paddingTop=3,paddingBottom=1)
                    target=output/(name+'-independent-edges')
                    cases.append(dict(layout=doc,size=size,units=units,weight=weight.lower(),boxes=native()))
                    if size==18 and units and weight=='Regular':raster(target.with_suffix('.json'))
        for size in (12,18,28):
            for units in (True,False):
                weight='Regular'
                doc=fixture()
                doc['root']['free']=True
                for child,x,y in zip(doc['root']['children'],[20,120,530],[30,280,450]):
                    child.update(freeX=x,freeY=y)
                processors=doc['root']['children'][0]
                processors['free']=True
                for child,x,y in zip(processors['children'],[0,310],[0,88]):
                    child.update(freeX=x,freeY=y)
                target=output/f'free-{size}-{int(units)}'
                cases.append(dict(layout=doc,size=size,units=units,weight=weight.lower(),boxes=native()))
                if size==18 and units:raster(target.with_suffix('.json'))
        # Icons are explicit device-pixel boxes. Verify them in the same
        # real-browser/native comparison with inherited font scale, padding,
        # rectangular boxes, and nested structured/free layout.
        for free in (False,True):
            size=18;units=True;weight='Regular'
            doc=fixture()
            group=doc['root']['children'][0]['children'][0]
            icon=node('cpu-icon',token='icon.cpu')
            icon.update(width=30,height=24,paddingLeft=3,paddingRight=8,paddingTop=2,paddingBottom=4,color='#ABCDEF')
            group['children'].insert(0,icon)
            gauge=node('gpu-ring',token='indicator.gpu.load')
            gauge.update(width=56,height=56,paddingLeft=4,paddingRight=2,paddingTop=6,indicator=dict(shape='ring',min=0,max=100,thickness=7,rounded=True,fillOpacity=100,trackOpacity=80,trackColor='#50545C',thresholds=[{'value':60,'color':'#FFBA00'}]))
            group['children'].insert(1,gauge)
            for i,shape in enumerate(('segmented','radial-segments')):
                segment=node('segment-'+shape,token='indicator.cpu.load')
                segment.update(width=128 if i==0 else 72,height=16 if i==0 else 72,paddingLeft=4,paddingRight=2,paddingTop=6,indicator={**gauge['indicator'],'shape':shape,'segmentCount':16,'segmentGap':2,'rounded':i==0})
                group['children'].insert(2+i,segment)
            doc['root']['scale']=125
            if free:
                doc['root']['free']=True
                for child,x,y in zip(doc['root']['children'],[20,120,530],[30,280,450]):
                    child.update(freeX=x,freeY=y)
                group['free']=True
                for child,x,y in zip(group['children'],[6,50,120,255,340,5],[2,4,12,4,12,92]):
                    child.update(freeX=x,freeY=y)
            target=output/f'icons-{int(free)}'
            original=native()
            cases.append(dict(layout=doc,size=size,units=units,weight=weight.lower(),boxes=original))
            for angle in (-20, 20):
                doc=copy.deepcopy(doc)
                doc['root']['children'][0]['children'][0]['backgroundSkew']=angle
                target=output/f'skew-{int(free)}-{angle}'
                actual=native()
                assert actual==original,'Background skew must not change native layout geometry'
                cases.append(dict(layout=doc,size=size,units=units,weight=weight.lower(),boxes=actual))
                if free and angle==20:raster(target.with_suffix('.json'))
        # Regression for the reported full-overlay scaling overlap: drive the
        # exact editor resize operation, compare all boxes relative to the root,
        # and rasterize both sizes for visual review. Negative coordinates are
        # independently checked with one-pixel graphical geometry.
        size=18;units=True;weight='Regular'
        fps=node('scaled-fps',token='fps.value')
        fps.update(scale=200,freeX=5,freeY=6)
        graph=node('scaled-graph',token='graph')
        graph.update(width=80,height=10,freeX=5,freeY=60)
        gauge=node('scaled-gauge',token='indicator.cpu.load')
        gauge.update(width=45,height=6,freeX=110,freeY=20,
                     indicator=dict(shape='horizontal',min=0,max=100,thickness=4,rounded=False,fillOpacity=100,trackOpacity=80,trackColor='#50545C',thresholds=[]))
        icon=node('scaled-icon',token='icon.cpu')
        icon.update(width=12,height=12,freeX=95,freeY=20)
        reading=node('scaled-reading',token='cpu.temp')
        reading.update(freeX=110,freeY=30)
        group=node('scaled-group',[fps,graph,gauge,icon,reading],free=True,freeX=8,freeY=10,paddingX=4,paddingY=3)
        doc=dict(schema='claw-modular-layout',version=1,anchor='top-left',x=45,y=45,paddingX=4,paddingY=2,root=node('scaled-overlay',[group],free=True))
        target=output/'overlay-base'
        base_boxes=native()
        cases.append(dict(layout=copy.deepcopy(doc),size=size,units=units,weight=weight.lower(),boxes=base_boxes))
        raster(target.with_suffix('.json'))
        js="""import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
const b=await build({entryPoints:['src/modular/resize.ts'],bundle:true,format:'esm',write:false,platform:'node'});
const {resizeElement}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const doc=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify(resizeElement(doc,doc.root.id,{x:2,y:2})));"""
        doc=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],input=json.dumps(doc),text=True,cwd=ROOT))
        target=output/'overlay-scaled'
        scaled=native()
        for key,box in base_boxes.items():
            root_box=base_boxes['scaled-overlay'];scaled_root=scaled['scaled-overlay']
            expected=[scaled_root[0]+2*(box[0]-root_box[0]),scaled_root[1]+2*(box[1]-root_box[1]),2*box[2],2*box[3]]
            assert all(abs(a-b)<=1 for a,b in zip(scaled[key],expected)),(key,scaled[key],expected)
        cases.append(dict(layout=copy.deepcopy(doc),size=size,units=units,weight=weight.lower(),boxes=scaled))
        raster(target.with_suffix('.json'))
        group=doc['root']['children'][0]
        group.update(freeX=-11,freeY=-7)
        group['children'][0].update(freeX=-10,freeY=-6)
        for child in group['children'][1:4]:
            child.update(width=1,height=1)
        group['children'][1].update(freeX=-12,freeY=15)
        target=output/'negative-and-one-pixel'
        boxes=native()
        assert boxes['scaled-group'][0]<boxes['scaled-overlay'][0]
        assert boxes['scaled-fps'][0]<boxes['scaled-group'][0]+group['paddingX']
        for key in ('scaled-graph','scaled-gauge','scaled-icon'):
            assert boxes[key][2:]==[1,1],(key,boxes[key])
        cases.append(dict(layout=copy.deepcopy(doc),size=size,units=units,weight=weight.lower(),boxes=boxes))
        raster(target.with_suffix('.json'))
        # Barlow was previously the only family using unquantized outline
        # metrics. Check its actual atlas envelope at every supported weight
        # and representative global sizes, with a large per-metric scale.
        for size in (12,18,28):
            for weight in ('Light','Regular','SemiBold','Bold'):
                fps=node('barlow-fps',token='fps.value')
                fps.update(scale=200)
                units=True
                doc=dict(schema='claw-modular-layout',version=1,anchor='top-left',x=16,y=16,root=node('barlow-overlay',[fps]))
                target=output/f'barlow-fps-{size}-{weight.lower()}'
                cases.append(dict(layout=doc,size=size,units=units,weight=weight.lower(),boxes=native()))
        # Test all thirteen selected families and both actual orientations, using
        # the same static bytes that the game loads and the browser WOFF2 derives from.
        selected_dir=pathlib.Path(args.font_dir)/'selected'
        selected_manifest=selected_dir/'manifest.json'
        if selected_manifest.is_file():
            fonts=json.loads(selected_manifest.read_text())['families']
            for family,entry in fonts.items():
                for style,face in entry['faces'].items():
                    aliases=tmp/(family+'-'+style);aliases.mkdir()
                    for key,label in (('light','Light'),('regular','Regular'),('semibold','SemiBold'),('bold','Bold')):
                        src=selected_dir/face[key]['file']
                        assert hashlib.sha256(src.read_bytes()).hexdigest()==face[key]['sha256']
                        shutil.copyfile(src,aliases/('BarlowSemiCondensed-'+label+'.ttf'))
                    doc=fixture()
                    # Keep font-scaled text, units, inherited and override weights,
                    # and an FPS reading using true selected-family digit ink.
                    doc['root']['children'].append(node('selected-fps',token='fps.value'))
                    name=f'font-{family}-{style}'
                    transport=tmp/'layout';transport.write_text(schema.encode_native(doc))
                    target=output/name
                    subprocess.run([str(probe),str(aliases/'BarlowSemiCondensed-Regular.ttf'),str(transport),str(snapshot),str(target),'18','1','selected'],check=True)
                    boxes=json.loads(target.with_suffix('.json').read_text())['boxes']
                    cases.append(dict(layout=doc,size=18,units=True,weight='regular',family=family,italic=style=='italic',boxes=boxes))
                    if family=='sciencegothic' and style=='italic':raster(target.with_suffix('.json'))
            # Same token, two distinct typefaces at once, plus automatic FPS
            # weight, independent group weight and old global Barlow baseline.
            doc=fixture()
            twins=doc['root']['children'][2]
            twins['children'][0]['fontFamily']='quantico'
            twins['children'][1]['fontFamily']='victormono'
            doc['root']['children'].append(node('mixed-fps',token='fps.value',fontFamily='sciencegothic'))
            transport=tmp/'layout';transport.write_text(schema.encode_native(doc))
            target=output/'mixed-families'
            subprocess.run([str(probe),str(pathlib.Path(args.font_dir)/'BarlowSemiCondensed-Regular.ttf'),str(transport),str(snapshot),str(target),'18','1','mixed',str(selected_dir)],check=True)
            cases.append(dict(layout=doc,size=18,units=True,weight='regular',boxes=json.loads(target.with_suffix('.json').read_text())['boxes']))
            raster(target.with_suffix('.json'))
            # A single family with different real cuts on two instances of
            # one reading plus Science Gothic's actual slant. Keep the
            # preceding browser case immutable; its native geometry is already captured.
            doc=copy.deepcopy(doc)
            twins=doc['root']['children'][2]
            twins['children'][0].update(fontFamily='victormono',fontStyle='normal')
            twins['children'][1].update(fontFamily='victormono',fontStyle='italic')
            doc['root']['children'][-1]['fontStyle']='italic'
            transport.write_text(schema.encode_native(doc))
            target=output/'mixed-orientations'
            subprocess.run([str(probe),str(pathlib.Path(args.font_dir)/'BarlowSemiCondensed-Regular.ttf'),str(transport),str(snapshot),str(target),'18','1','mixed',str(selected_dir)],check=True)
            cases.append(dict(layout=doc,size=18,units=True,weight='regular',boxes=json.loads(target.with_suffix('.json').read_text())['boxes']))
            raster(target.with_suffix('.json'))
            # Every newly appended family has independent regular, italic and
            # weight routing. This also exercises its non-overlapping native
            # atlas variant indices alongside font transport and preview geometry.
            for family in ('chakrapetch','kanit','redhatdisplay','atkinsonhyperlegiblenext','urbanist'):
                mixed_doc=copy.deepcopy(doc)
                twins=mixed_doc['root']['children'][2]
                twins['children'][0].update(fontFamily=family,fontStyle='normal')
                twins['children'][1].update(fontFamily=family,fontStyle='italic')
                mixed_doc['root']['children'][-1].update(fontFamily=family,fontStyle='italic')
                transport.write_text(schema.encode_native(mixed_doc))
                target=output/('mixed-selected-'+family)
                subprocess.run([str(probe),str(pathlib.Path(args.font_dir)/'BarlowSemiCondensed-Regular.ttf'),str(transport),str(snapshot),str(target),'18','1','mixed',str(selected_dir)],check=True)
                cases.append(dict(layout=mixed_doc,size=18,units=True,weight='regular',boxes=json.loads(target.with_suffix('.json').read_text())['boxes']))
            # Render the exact new built-in designs, not mock coordinates.
            # Importing controller is unnecessary for this geometry test;
            # only its default background object is substituted.
            template_js="""import {build} from 'esbuild';
const b=await build({entryPoints:['src/modular/templates.ts'],bundle:true,format:'esm',write:false,platform:'node',plugins:[{name:'background-only',setup(b){b.onResolve({filter:/controller$/},()=>({path:'controller',namespace:'background-only'}));b.onLoad({filter:/.*/,namespace:'background-only'},()=>({contents:'export const defaultBackground={mode:"solid",color:"161820",stops:[],outline_enabled:false};'}));}}]});
const {builtInTemplates}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
console.log(JSON.stringify(builtInTemplates.map(t=>({name:t.name,id:t.id,...t.create()}))));"""
            templates=json.loads(subprocess.check_output(['node','--input-type=module','-e',template_js],text=True,cwd=ROOT))
            assert [t['name'] for t in templates]==['Signal Strip','Precision Column','Pulse','Apex','Ivory','Ghost Rail','Caliber','Spectrum','Whisper','Racing Stripe','Wave','Orbits']
            # The battery label was not present in the prior parity cases.
            template_snapshot=snapshot.read_text()+'battery.label\tBATT\tBATT\n'+'fps.average\tAVG 81\tAVG 8888.8\n'+'fps.low1\t1% LOW 62\t1% LOW 8888.8\n'
            for template in templates:
                doc=template['layout'];appearance=template['appearance']
                custom=appearance.get('custom_labels',{})
                # Use the same template-defined real metric labels as the browser.
                snapshot.write_text(''.join(f'{key}\t{custom.get(key.split(".")[0],value) if key.endswith(".label") else value}\t{slot}\n'
                    for key,value,slot in (line.split('\t') for line in template_snapshot.splitlines())))
                transport.write_text(schema.encode_native(doc))
                target=output/('template-'+template['id'])
                subprocess.run([str(probe),str(pathlib.Path(args.font_dir)/'BarlowSemiCondensed-Regular.ttf'),str(transport),str(snapshot),str(target),str(appearance['fontsize']),'0','mixed',str(selected_dir)],check=True,env={**os.environ,'CLAW_PROBE_GRAPH_STYLE':'2' if appearance['graph_style']=='bars' else '0'})
                boxes=json.loads(target.with_suffix('.json').read_text())['boxes']
                root=doc['root'];root_box=boxes[root['id']]
                assert root_box[0]>=0 and root_box[1]>=0 and root_box[0]+root_box[2]<=1280 and root_box[1]+root_box[3]<=800,(template['name'],root_box)
                if template['id'] not in ('precision-column','ghost-rail','caliber'):
                    assert root['axis']=='row' and root_box[3]<(150 if template['id'] in ('apex','ivory','spectrum') else 65),(template['name'],root_box)
                    def all_rows(n):return n['kind']=='metric' or n['axis']=='row' and all(all_rows(c) for c in n['children'])
                    if template['id'] in ('signal-strip','pulse'): assert all_rows(root),'Original horizontal template must have no stacked secondary rows'
                else:
                    assert root['axis']=='column' and root_box[2]<270,(template['name'],root_box)
                cases.append(dict(layout=doc,size=appearance['fontsize'],units=False,weight=appearance['font_weight'],family=appearance['font_family'],italic=appearance['font_italic'],labels=custom,boxes=boxes))
                raster(target.with_suffix('.json'))
                # Compare the real native scaled geometry and actual browser
                # transform at different aspect ratios. Keep the saved author
                # document unmodified, including its paired reference size.
                for w,h,enabled in ((1920,1200,True),(1920,1080,True),(800,600,True),(1920,1200,False)):
                    if template['id'] not in ('signal-strip','precision-column'):continue
                    scaled_doc=copy.deepcopy(doc);scaled_doc['autoScale']=enabled
                    transport.write_text(schema.encode_native(scaled_doc))
                    destination=output/f"template-{template['id']}-{w}x{h}-{'auto' if enabled else 'fixed'}"
                    subprocess.run([str(probe),str(pathlib.Path(args.font_dir)/'BarlowSemiCondensed-Regular.ttf'),str(transport),str(snapshot),str(destination),str(appearance['fontsize']),'0','mixed',str(selected_dir)],check=True,env={**os.environ,'CLAW_PROBE_RESOLUTION':f'{w} {h}','CLAW_PROBE_GRAPH_STYLE':'2' if appearance['graph_style']=='bars' else '0'})
                    scaled_boxes=json.loads(destination.with_suffix('.json').read_text())['boxes']
                    scale=min(w/1280,h/800) if enabled else 1
                    for k,box in boxes.items():
                        assert max(abs(a-b*scale) for a,b in zip(scaled_boxes[k],box))<.003,(template['id'],w,h,k,scaled_boxes[k],box,scale)
                    if enabled:
                        scaled_root=scaled_boxes[root['id']]
                        assert scaled_root[0]+scaled_root[2]<=w and scaled_root[1]+scaled_root[3]<=h
                    cases.append(dict(layout=scaled_doc,size=appearance['fontsize'],units=False,weight=appearance['font_weight'],family=appearance['font_family'],italic=appearance['font_italic'],labels=custom,boxes=scaled_boxes,viewport=dict(width=w,height=h)))
        else:
            print('Selected font pack absent; legacy parity only.',flush=True)
        manifest=output/'cases.json';manifest.write_text(json.dumps(cases))
        print(f'PASS real ImGui: {len(cases)} padded CPU/GPU/RAM/VRAM cases, matching card widths, nested scale, 4 font weights and both unit modes.',flush=True)
        if not args.native_only:
            browser=args.browser or shutil.which('google-chrome') or shutil.which('chromium')
            if not browser:raise RuntimeError('A real Chrome/Chromium is required; no mock geometry fallback')
            subprocess.run(['node','tools/check_preview_parity.mjs',str(manifest),str(output/'preview.html'),browser],cwd=ROOT,check=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--imgui-dir');parser.add_argument('--font-dir',required=True);parser.add_argument('--output',required=True);parser.add_argument('--browser');parser.add_argument('--native-only',action='store_true');run(parser.parse_args())
