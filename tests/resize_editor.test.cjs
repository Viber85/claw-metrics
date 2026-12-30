const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const fps=metric('fps.value',{scale:100,freeX:20,freeY:20}),graph=metric('graph',{width:120,height:40,freeX:30,freeY:110});
const row=group('Readings',[fps,graph],{free:true,gap:10,freeX:70,freeY:60});
window.ids={fps:fps.id,graph:graph.id,row:row.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[row],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,70)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const node=id=>q('[data-node-id="'+id+'"]'),bounds=id=>node(id).getBoundingClientRect();
  const setField=(label,value)=>{const input=[...document.querySelectorAll('label')].find(l=>l.textContent.trim()===label)?.querySelector('input');check(input,'Missing field '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,String(value));input.dispatchEvent(new Event('input',{bubbles:true}));};
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const {fps,graph,row}=window.ids;
   await click('Readings');
   // Selecting a preview target enters the same real inspector.
   node(graph).click();await settle();
   check(q('.cm-resize-selection')&&document.querySelectorAll('[data-resize-handle]').length===1&&document.querySelectorAll('[data-move-handle]').length===1,'Expected precisely two touch handles');
   const checkToggle=async(label)=>{const b=buttons().find(b=>b.getAttribute('aria-label')===label);check(b,'Missing '+label);b.click();await settle();return b};
   const g=await checkToggle('Show grid');check(g.getAttribute('aria-pressed')==='true'&&q('.cm-editor-grid'),'Grid did not show');
   const snap=await checkToggle('Toggle snap');check(snap.getAttribute('aria-pressed')==='false'&&q('.cm-editor-grid'),'Grid and snap not independent');
   await checkToggle('Show grid');check(!q('.cm-editor-grid'),'Grid did not hide');
   const original=bounds(graph),font0=Number.parseFloat(getComputedStyle(node(fps)).fontSize);
   // Synthetic events cannot obtain a browser pointer capture; stub only
   // capture bookkeeping. Pointer deltas, React handlers, DOM, undo are real.
   const preview=q('.cm-preview');let captured=false;
   preview.setPointerCapture=()=>{captured=true};preview.releasePointerCapture=()=>{captured=false};preview.hasPointerCapture=()=>captured;
   const handle=q('[data-resize-handle="se"]'),hr=handle.getBoundingClientRect(),px=hr.left+hr.width/2,py=hr.top+hr.height/2;
   const fire=(target,type,x,y)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,button:0,clientX:x,clientY:y,pointerType:'touch'}));
   check(hr.width===44&&hr.height===44,'Scale hit target not 44 CSS px');
   fire(handle,'pointerdown',px,py);fire(preview,'pointermove',px+original.width*.5,py+original.height*.5);await settle();
   check(bounds(graph).width>original.width*1.35,'Corner resize did not enlarge graph');
   fire(preview,'pointerup',px+original.width*.5,py+original.height*.5);await settle();
   await click('Apply layout');
   let saved=get(window.applied.root,graph);check(Math.abs(saved.width-180)<=3&&Math.abs(saved.height-60)<=2,'Saved graph dimensions '+saved.width+'x'+saved.height);
   await click('Undo');check(Math.abs(bounds(graph).width-original.width)<2,'Undo did not restore pointer resize');
   await click('Redo');check(bounds(graph).width>original.width*1.35,'Redo did not restore resize');
   await click('Undo');
   // Body touch never moves a metric; only the separate Move handle does.
   const beforeMove=bounds(graph);
   fire(node(graph),'pointerdown',beforeMove.x+10,beforeMove.y+10);fire(preview,'pointermove',beforeMove.x+50,beforeMove.y+50);fire(preview,'pointerup',beforeMove.x+50,beforeMove.y+50);await settle();
   check(Math.abs(bounds(graph).x-beforeMove.x)<2,'Body drag moved a node');
   const move=q('[data-move-handle]'),mr=move.getBoundingClientRect();check(mr.width===44&&mr.height===44,'Move hit target not 44 CSS px');
   fire(move,'pointerdown',mr.x+22,mr.y+22);fire(preview,'pointermove',mr.x+62,mr.y+42);await settle();fire(preview,'pointerup',mr.x+62,mr.y+42);await settle();
   await click('Apply layout');check(get(window.applied.root,graph).freeX>30,'Move handle failed');check(get(window.applied.root,fps).freeX===20,'Wrong node moved');
   await click('Undo');
   // Locked child loses both handles, while moving its group is allowed.
   node(graph).click();await settle();await checkToggle('Lock position & size');
   check(!q('[data-resize-handle]')&&!q('[data-move-handle]')&&q('.cm-locked-label'),'Locked element still has handles');
   await click('Apply layout');check(get(window.applied.root,graph).positionLocked===true,'Lock not persisted');
   node(row).click();await settle();
   const groupHandle=q('[data-move-handle]'),gr=groupHandle.getBoundingClientRect();
   fire(groupHandle,'pointerdown',gr.x+22,gr.y+22);fire(preview,'pointermove',gr.x+62,gr.y+42);await settle();fire(preview,'pointerup',gr.x+62,gr.y+42);await settle();
   await click('Apply layout');check(get(window.applied.root,row).freeX>70,'Parent did not move');check(get(window.applied.root,graph).freeX===30&&get(window.applied.root,graph).positionLocked,'Locked child did not preserve relative position');
   await click('Undo');node(graph).click();await settle();await checkToggle('Lock position & size');check(q('[data-move-handle]')&&q('[data-resize-handle]'),'Unlock did not restore handles');
   // Group size scales fonts and graph dimensions without CSS scaling the HUD.
   node(row).click();await settle();await click('Scale element · Y');
   setField('Scale from start (%)',150);await click('Set scale');await settle();
   check(Number.parseFloat(getComputedStyle(node(fps)).fontSize)>font0*1.45,'Group font not raster-independent');
   await click('Confirm scale');await click('Apply layout');
   saved=get(window.applied.root,row);
   check(saved.scale===150&&get(saved,graph).width===180&&get(saved,graph).height===60,'Group dimensions not persisted');
   check(get(saved,fps).freeX===30&&get(saved,fps).freeY===30,'Group offsets not scaled');
   await click('Undo');node(graph).click();await settle();await click('Scale element · Y');
   const before=bounds(graph);
   // Real keyboard capture uses the same step function as Decky D-pad.
   q('.cm-studio').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));await settle();
   check(bounds(graph).width>=before.width,'Keyboard resize regressed');
   await click('Cancel');check(Math.abs(bounds(graph).width-before.width)<2,'Cancel committed draft');
   document.body.dataset.result='PASS two 44px handles, grid/snap, body selection, group & lock, pointer resize, real group font geometry, keyboard, undo/redo/cancel';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-resize-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_RESIZE_FIXTURE){fs.copyFileSync(html,process.env.CLAW_RESIZE_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Resize browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
