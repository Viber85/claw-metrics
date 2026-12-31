const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {Graph} from './src/modular/Hud';
import {group,metric,graphDefault} from './src/modular/model';
import {defaults} from './src/controller';
const base=metric('custom.shape',{name:'Base plate',width:300,height:140,freeX:15,freeY:20}),text=metric('custom.text',{name:'Title',width:200,height:45,freeX:30,freeY:30}),fps=metric('fps.value',{freeX:45,freeY:65});
window.ids={base:base.id,text:text.id,fps:fps.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[base,text,fps],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={(doc,appearance)=>window.applied={doc,appearance}} onSaveStyle={async(id,doc,a,name)=>{window.saved={id,doc,a,name};return {presets:{[id]:{...a,modular_layout:doc}},names:{[id]:name||'Vector test'}}}}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});

 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,80)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text||b.getAttribute('aria-label')===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const node=id=>q('.claw-builder-stage [data-node-id="'+id+'"]');
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  const change=async(label,value)=>{await click(label);const item=[...document.querySelectorAll('[role=menuitem]')].find(e=>e.textContent.trim()===value);check(item,'Missing menu option '+value);item.click();await settle()};
  const adjust=async(label,value)=>{await click(label+' exact value');const el=[...document.querySelectorAll('input')].find(e=>e.getAttribute('aria-label')===label+' exact value');check(el,'Missing numeric input '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(value));el.dispatchEvent(new Event('input',{bubbles:true}));await settle();await click('Set')};
  const textSet=async(label,value)=>{await click(label);const el=[...document.querySelectorAll('input')].find(e=>e.getAttribute('aria-label')===label+' text');check(el,'Missing text input '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));await settle();await click('Set')};
  const point=async(x,y,xx=x,yy=y)=>{const s=q('.cm-path-drawing svg'),r=s.getBoundingClientRect();check(r.width>100&&r.height>20,'Path canvas collapsed');const emit=(type,a,b)=>s.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,button:0,clientX:r.left+r.width*a/1000,clientY:r.top+r.height*b/1000}));emit('pointerdown',x,y);await settle();if(xx!==x||yy!==y){emit('pointermove',xx,yy);await settle()}emit('pointerup',xx,yy);await settle()};
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const {base,text,fps}=window.ids;
   check(q('.cm-list .cm-name').textContent==='FPS value','Frontmost free layer must be first');
   node(base).click();await settle();await click('Style');
   await adjust('Corner radius (px)',20);await adjust('Skew (°)',15);
   check(node(base).querySelector('[data-custom-shape] path').getAttribute('d').includes(' C '),'Rectangle radius not rendered');
   check(node(base).querySelector('[data-custom-shape]').parentElement.style.transform.includes('skewX(15deg)'),'Shape skew not rendered');
   await change('Fill','Gradient');
   check(node(base).querySelector('linearGradient'),'Gradient not rendered');
   await click('Edit fill gradient');check(q('.cm-gradient-editor'),'Advanced gradient editor missing');
   await click('Diamond');await click('Add color stop');await click('Add opacity stop');
   await adjust('Opacity (%)',35);await adjust('Midpoint to next (%)',62);await click('Done');
   check(node(base).querySelector('pattern image'),'Advanced gradient is not rendered as shape fill');
   await click('Apply layout');
   let gradient=get(window.applied.doc.root,base).fillGradient;
   check(gradient?.type==='diamond'&&gradient.colors.length===3&&gradient.opacity.length===3&&gradient.opacity[1].opacity===35&&gradient.opacity[1].midpoint===62,'Advanced gradient not persisted');
   await click('Edit fill gradient');await click('Radial');await click('Cancel');
   await click('Apply layout');check(get(window.applied.doc.root,base).fillGradient.type==='diamond','Cancel modified applied gradient');
   await click('Edit nodes');
   check(q('.cm-path-editor'),'Path editor absent');
   await click('Add node');await point(500,0);
   check(q('.cm-path-editor').textContent.includes('5/64 nodes'),'Node insertion failed');
   await click('Snap to grid'); // Toggle from initial state (default off or on checked below)
   if(q('button[aria-label="Snap to grid"]').getAttribute('aria-pressed')!=='true')await click('Snap to grid');
   await adjust('Grid spacing (px)',20);await point(500,0,500,425);
   await change('Node type','Smooth');
   const d=q('.cm-path-drawing svg > path').getAttribute('d');
   check(d.includes('C '),'Smooth node did not create a curve');
   await click('Done editing');await click('Apply layout');
   let saved=get(window.applied.doc.root,base);
   check(saved.shape.kind==='path'&&saved.shape.cornerRadius===20&&saved.skew===15&&saved.shape.nodes.length===5&&saved.shape.nodes.some(n=>n.mode==='smooth'),'Edited shape not saved');
   check(Math.abs(saved.shape.nodes[1].x*300/1000-160)<.001&&Math.abs(saved.shape.nodes[1].y*140/1000-60)<.001,'Node did not snap to 20 px grid');
   check(node(base).querySelector('[data-custom-shape="path"] path').getAttribute('d').includes('C '),'Live path not painted');
   await click('Edit nodes');await click('Delete node');
   // Node index 1 after insert, dragged (snapped) to x=160, y=60.
   const n=saved.shape.nodes[1];await point(n.x,n.y);
   await click('Done editing');await click('Apply layout');check(get(window.applied.doc.root,base).shape.nodes.length===4,'Node deletion not applied');
   await click('Edit nodes');await click('Bend segment');await point(500,0,500,260);await click('Done editing');await click('Apply layout');
   check(get(window.applied.doc.root,base).shape.nodes[0].outgoing,'Bend segment did not generate handles');
   node(text).click();await settle();await click('Style');await textSet('Text content','CUSTOM <LABEL>');await adjust('Font size (px)',30);await adjust('Skew (°)',-25);
   check(node(text).querySelector('[data-custom-text]').textContent==='CUSTOM <LABEL>','Text missing or interpreted as markup');
   check(node(text).querySelector('[data-custom-text]').style.fontSize==='30px','Text size missing');
   check(node(text).querySelector('[data-custom-text]').style.transform.includes('skewX(-25deg)'),'Text skew missing');
   await change('Text fill','Gradient');await click('Edit text gradient');await click('Reflected');await click('Done');
   check(node(text).querySelector('[data-custom-text]').style.backgroundImage.includes('data:image/'),'Custom text gradient was not rendered');
   await click('Apply layout');check(get(window.applied.doc.root,text).fillGradient.type==='reflected','Text gradient was not persisted');
   await click('More');await click('Bring to front');await click('Apply layout');check(window.applied.doc.root.children.at(-1).id===text,'Layer order not applied');
   await click('Elements');await click('Add element');await click('Custom');
   check(!buttons().some(b=>['Add Rounded rectangle','Add Slanted'].includes(b.getAttribute('aria-label'))),'Legacy shape kinds must not be offered for new elements');
   await click('Add Ellipse');
   await click('Apply layout');check(window.applied.doc.root.children.some(n=>n.shape?.kind==='ellipse'),'Ellipse addition failed');
   await click('Elements');await click('Add element');await click('Custom');await click('Add Line');
   await click('Style');await change('Line cap','Flat');await click('Apply layout');
   const lineNode=window.applied.doc.root.children.find(n=>n.shape?.kind==='line');
   check(lineNode?.shape.lineCap==='butt'&&node(lineNode.id).querySelector('path').getAttribute('stroke-linecap')==='butt','Flat line cap missing');
   await change('Stroke style','Gradient');await click('Edit stroke gradient');await click('Angle');await click('Done');
   await click('Apply layout');check(get(window.applied.doc.root,lineNode.id).strokeGradient?.type==='angle','Stroke gradient missing');
   check(node(lineNode.id).querySelector('path').getAttribute('stroke').startsWith('url('),'Stroke gradient missing from HUD');
   await click('Elements');await click('Add element');await click('Custom');await click('Pen Tool');
   check(q('.cm-path-editor'),'Pen editor not opened');
   // Test open path drawing, drag creates handles. Finish as closed path.
   await point(100,100);await point(800,100,900,180);await point(800,800);await point(100,800);
   await click('Closed path');await click('Create shape');await click('Apply layout');
   const path=window.applied.doc.root.children.find(n=>n.name==='Custom path');
   check(path?.shape?.closed&&path.shape.nodes.length===4&&path.shape.nodes[1].outgoing,'Pen path not saved');
   await click('Save style');await click('Save new style');
   check(window.saved.doc.root.children.some(n=>n.name==='Custom path'),'Saved overlay loses path');
   document.body.dataset.result='PASS real Chromium: Custom shape gradient, vector insertion/move/snap/smooth/delete, text, stack order, Pen draw and style save';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-vector-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=45000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:90000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Vector editor browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
