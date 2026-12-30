const assert=require('node:assert/strict'),{build}=require('esbuild'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
(async()=>{
 const bundle=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ModularHud,initialData} from './src/modular/Hud';
import {builtInTemplates} from './src/modular/templates';
import {previewFontCSS} from './src/modular/preview-fonts';
import {flatten,group,metric,validate} from './src/modular/model';
import {convertMeasuredFree,readFreeBoxes} from './src/modular/free-layout';
import {adaptiveFreeX} from './src/modular/stable-readings';
const root=createRoot(document.getElementById('root'));
window.templates=builtInTemplates;window.initialData=initialData;window.flatten=flatten;
window.convertMeasuredFree=convertMeasuredFree;window.readFreeBoxes=readFreeBoxes;window.validate=validate;
window.adaptiveFreeX=adaptiveFreeX;
window.show=(layout,appearance,data)=>flushSync(()=>root.render(<><style>{previewFontCSS}</style><ModularHud layout={layout} settings={{colors:{text:'FFFFFF',graph:'FFFFFF'},...appearance,enabled:true}} data={{...initialData,...data}} selected="" onSelect={()=>{}}/></>));
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^\.\.\/controller$/},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({loader:'js',contents:'export const defaultBackground={mode:"solid",color:"14181A",stops:[],outline_enabled:false};'}));}}]});
 if(!process.argv[2])throw Error('Pass actual Chromium executable');
 const probe=async()=>{
  try{
   const settle=()=>new Promise(r=>setTimeout(r,90));
   const render=async(layout,appearance,data={})=>{window.show(layout,appearance,data);await document.fonts.ready;await settle();await settle()};
   const bounds=id=>document.querySelector('[data-node-id="'+id+'"]').getBoundingClientRect();
   const close=(a,b)=>Math.abs(a-b)<.08;
   const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.2;
   const intended=(template,parent,a,b)=>{
     if(a.name==='Panel extent (transparent)'||b.name==='Panel extent (transparent)')return true;
     if(['Caliber','Spectrum','Orbits'].includes(template)&&[a,b].some(n=>['ring','radial-segments'].includes(n.indicator?.shape)))return true;
     if(['Apex','Racing Stripe'].includes(template)&&parent.name===template&&a.kind==='group'&&b.kind==='group')return true;
     if(template==='Ghost Rail'&&parent.name===template&&[a,b].some(n=>['Upper rail','Lower rail','Frame-rate accent'].includes(n.name)))return true;
     return false;
   };
   let checked=0;
   for(const template of window.templates){
     const {layout,appearance}=template.create();
     await render(layout,appearance);
     const legacy=window.convertMeasuredFree(layout,window.readFreeBoxes(document.getElementById('root'),1),true);
     const saved=JSON.stringify(legacy),lo=window.validate(JSON.parse(saved));
     await render(lo,appearance,{fps:84,cpu:36,gpu:72});
     const nodes=window.flatten(lo.root),visible=nodes.filter(n=>n.visible);
     const initial=Object.fromEntries(visible.map(n=>[n.id,bounds(n.id)]));
     const fps=nodes.find(n=>n.token==='fps.value');
     const fpsInk=()=>document.querySelector('[data-node-id="'+fps.id+'"] [data-fps-ink]').getBoundingClientRect();
     const lowInk=fpsInk();
     for(const actual of [{fps:117,cpu:100,gpu:100},{fps:999,cpu:100,gpu:100},{fps:7,cpu:1,gpu:9},{fps:84,cpu:36,gpu:72}]){
       await render(lo,appearance,actual);
       for(const n of visible){
        const b=bounds(n.id),a=initial[n.id];
        if(!close(a.x,b.x)||!close(a.y,b.y)||!close(a.width,b.width)||!close(a.height,b.height))throw Error(template.name+' moved '+n.name+' '+JSON.stringify([a.x,a.y,a.width,a.height,b.x,b.y,b.width,b.height]));
        if(n.kind==='group')for(let i=0;i<n.children.length;i++)for(let j=i+1;j<n.children.length;j++){
         const a=n.children[i],b=n.children[j];if(overlap(bounds(a.id),bounds(b.id))&&!intended(template.name,n,a,b))throw Error(template.name+' overlapping siblings '+a.name+' & '+b.name);
        }
       }
       if(!close(fpsInk().height,lowInk.height))throw Error(template.name+' stretched FPS glyph height');
       if(actual.fps>=100&&!(fpsInk().width>lowInk.width))throw Error(template.name+' squeezed 3 digits');
       checked++;
     }
     if(JSON.stringify(lo)!==JSON.stringify(window.validate(JSON.parse(saved))))throw Error('Runtime changed persisted coordinates');
   }
   const children=[{id:'a',visible:true,freeX:0,freeY:0},{id:'b',visible:true,freeX:8,freeY:0},{id:'c',visible:true,freeX:32,freeY:0}];
   const before={a:{width:12,height:10},b:{width:10,height:10},c:{width:10,height:10}};
   const after={...before,a:{width:30,height:10}};
   const next=window.adaptiveFreeX(children,before,after);
   if(next.b!==8||next.c!==32)throw Error('Existing intentionally overlapping or distant sibling moved');
   if(checked!==48)throw Error('Missing built-in template geometry transitions: '+checked);
   document.body.dataset.result='PASS '+checked+' actual template transitions, stable free geometry and saved/reload';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-reserve-')),html=path.join(dir,'index.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0}.modular-hud{width:max-content}.hud-node{white-space:nowrap;min-width:0;box-sizing:border-box}</style><div id="root" style="position:relative;width:1280px;height:800px"></div><script>'+bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 try{const output=execFileSync(process.argv[2],['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--window-size=1280,800','--virtual-time-budget=18000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',timeout:60000,maxBuffer:16000000,stdio:['ignore','pipe','pipe']});
 const result=output.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
