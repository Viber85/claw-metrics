const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {Graph} from './src/modular/Hud';
import {group,metric,graphDefault} from './src/modular/model';
import {defaults} from './src/controller';
const first=metric('graph',{width:300,height:60,freeX:20,freeY:30}),second=metric('graph',{name:'Second graph',width:200,height:45,freeX:20,freeY:120}),framegen=metric('graph.framegen',{width:300,height:44,freeX:20,freeY:200});
window.ids={first:first.id,second:second.id,framegen:framegen.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[first,second,framegen],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={(doc,appearance)=>window.applied={doc,appearance}} onSaveStyle={async(id,doc,a,name)=>{window.saved={id,doc,a,name};return {presets:{[id]:{...a,modular_layout:doc}},names:{[id]:name||'Graph control test'}}}}/>);
const specimen=document.createElement('div');specimen.id='live-graph-specimen';document.body.appendChild(specimen);
const graphRoot=createRoot(specimen);window.renderLive=(graph,live)=>graphRoot.render(<Graph width={300} height={60} kind="line" color="#FF8866" presentation={graph} live={live}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,80)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text||b.getAttribute('aria-label')===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const node=id=>q('.claw-builder-stage [data-node-id="'+id+'"]');
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  const svg=id=>node(id).querySelector('svg');
  const change=async(label,value)=>{
    await click(label);
    const item=[...document.querySelectorAll('[role=menuitem]')].find(e=>e.textContent.trim()===value);check(item,'Missing menu option '+value);item.click();await settle();
  };
  const adjust=async(label,value)=>{
    await click(label+' exact value');
    const el=[...document.querySelectorAll('input')].find(e=>e.getAttribute('aria-label')===label+' exact value');
    check(el,'Missing numeric input '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(value));el.dispatchEvent(new Event('input',{bubbles:true}));await settle();
    await click('Set');
  };
  const details=id=>get(window.applied.doc.root,id);
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const {first,second,framegen}=window.ids,legacy=svg(second).outerHTML,oldBox={width:node(first).offsetWidth,height:node(first).offsetHeight};
   node(first).click();await settle();await click('Style');
   check(q('.cm-scroll').textContent.includes('Advanced renderer'),'Advanced-only label missing');
   await change('Graph style','Line');
   check(svg(first).getAttribute('data-graph-style')==='line','Graph style override not rendered');
   await adjust('Line thickness (px)',1);
   check(svg(first).querySelector('[data-graph-line]').getAttribute('stroke-width')==='1','Line thickness not painted');
   await change('History length','60 frames');
   check(svg(first).querySelector('[data-graph-series]').getAttribute('data-graph-sample-count')==='60','History not cropped');
   const rawPoints=svg(first).querySelector('[data-graph-line]').getAttribute('points');
   await change('Smoothing','Low');
   check(svg(first).querySelector('[data-graph-line]').getAttribute('points')!==rawPoints,'Smoothing did not update line');
   check(svg(first).querySelector('[data-graph-raw-peak-ms]'),'Simulated spike lost');
   await change('Y-axis scale','Fixed');
   await adjust('Maximum (ms)',30);
   check(+svg(first).getAttribute('data-graph-range-ms')===30,'Fixed bounds not rendered');
   await click('Target line');await change('Target','60 FPS · 16.67 ms');
   check(Math.abs(+svg(first).querySelector('[data-graph-target-ms]').getAttribute('data-graph-target-ms')-1000/60)<.001,'Target line not rendered');
   check(svg(second).outerHTML===legacy,'Independent graph changed a sibling');
   check(svg(first).getAttribute('aria-label')==='Simulated frametime graph','Preview mislabeled');
   const size={width:node(first).offsetWidth,height:node(first).offsetHeight};
   check(Math.abs(size.width-oldBox.width)<.1&&Math.abs(size.height-oldBox.height)<.1,'Presentation changed geometry');
   await click('Apply layout');
   const saved=details(first).graphPresentation;
   check(saved.thickness===1&&saved.history===60&&saved.smoothing==='low'&&saved.maxMs===30&&saved.target&&saved.targetFps===60,'Settings not applied '+JSON.stringify(saved));
   check(!details(second).graphPresentation,'Sibling changed in saved layout');
   await click('Undo');check(!svg(first).querySelector('[data-graph-target-ms]'),'Undo did not remove target');
   await click('Redo');check(svg(first).querySelector('[data-graph-target-ms]'),'Redo did not restore target');
   // The generated-only series uses the same independent presentation controls.
   node(framegen).click();await settle();await click('Style');await adjust('Line thickness (px)',.5);
   check(svg(framegen).querySelectorAll('[data-graph-line]').length===1,'Framegen graph must show one series');
   check(svg(framegen).querySelector('[data-graph-series=generated]'),'Generated series missing');
   await change('Graph style','Histogram');
   check(svg(framegen).getAttribute('data-graph-style')==='bars','FG bars style not rendered');
   await change('Graph style','Line');
   check([...svg(framegen).querySelectorAll('[data-graph-line]')].every(line=>line.getAttribute('stroke-width')==='0.5'),'Framegen thickness mismatch');
   await change('History length','30 points');
   check([...svg(framegen).querySelectorAll('[data-graph-series]')].every(line=>line.getAttribute('data-graph-sample-count')==='30'),'Framegen history mismatch');
   await change('Y-axis scale','Fixed');
   await adjust('Estimated max (FPS)',140);
   await click('Save style');await click('Save new style');
   check(get(window.saved.doc.root,first).graphPresentation.target&&get(window.saved.doc.root,framegen).graphPresentation.history===30&&get(window.saved.doc.root,framegen).graphPresentation.maxFps===140,'Saved style lost graph controls');
   const values=Array.from({length:120},(_,i)=>i===103?88:i%2===0?10:20);
   window.renderLive({...saved,history:30},{graph:values});await settle();
   let live=q('#live-graph-specimen svg');
   check(live.getAttribute('aria-label')==='Live frametime graph','Live graph not labeled');
   check(live.querySelector('[data-graph-overflow="true"][data-graph-raw-peak-ms="88"]'),'Real clipped peak not marked');
   check(!/NaN|Infinity/.test(live.outerHTML),'Invalid live geometry');
   window.renderLive(saved,{});await settle();
   live=q('#live-graph-specimen svg');
   check(live.getAttribute('aria-label')==='No frame data'&&!live.querySelector('[data-graph-line]'),'Missing telemetry fabricated data');
   document.body.dataset.result='PASS Graph controls in real Chromium: line, independent history/smoothing/scale/target, Undo/Redo, save, FG generated-only and truthful live/empty data';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-graphs-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Graph controls browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
