const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const a=group('CPU',[metric('cpu.load',{freeX:10,positionLocked:true}),metric('cpu.temp',{freeX:80,freeY:0,name:'Nested temp'})],{free:true,freeX:80,freeY:100}),b=group('GPU',[metric('gpu.load')],{free:true,freeX:450,freeY:80}),c=metric('fps.value',{name:'Standalone FPS',freeX:300,freeY:180}),locked=metric('battery.value',{name:'Locked battery',freeX:550,freeY:260,positionLocked:true});
window.ids={a:a.id,b:b.id,c:c.id,locked:locked.id,child:a.children[0].id,nested:a.children[1].id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[a,b,c,locked],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,70)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const node=id=>q('[data-node-id="'+id+'"]'),bounds=id=>{const hud=q('.modular-hud'),box=node(id).getBoundingClientRect(),origin=hud.getBoundingClientRect(),zoom=new DOMMatrix(getComputedStyle(hud.parentElement).transform).a;return {x:(box.x-origin.x)/zoom,y:(box.y-origin.y)/zoom,width:box.width/zoom,height:box.height/zoom}};
  const setField=(label,value)=>{const input=[...document.querySelectorAll('label')].find(l=>l.textContent.trim()===label)?.querySelector('input');check(input,'Missing field '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,String(value));input.dispatchEvent(new Event('input',{bubbles:true}));};
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const {a,b,c,locked,child,nested}=window.ids;
   const checkbox=(name,kind='group')=>q('[aria-label="Select '+kind+' '+name+'"]');
   const control=name=>q('[aria-label="'+name+'"]');
   const button=text=>buttons().find(b=>b.textContent.trim()===text);
   const pick=async (name,kind)=>{const el=checkbox(name,kind);check(el&&!el.disabled,'Missing checkbox '+name);el.click();await settle();};
   const exact=async(label,value)=>{
    control(label+' exact value').click();await settle();
    const modal=q('[role="dialog"]'),input=modal.querySelector('input');
    const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    setter.call(input,String(value));input.dispatchEvent(new Event('input',{bubbles:true}));await settle();
    check(!modal.querySelector('[role="alert"]'),'Invalid exact position '+value);
    [...modal.querySelectorAll('button')].find(e=>e.textContent==='Set').click();await settle();
   };
   check(checkbox('Locked battery','element').disabled,'Locked standalone element can be selected');
   await pick('CPU');await pick('Standalone FPS','element');
   check(document.querySelectorAll('[data-multi-selected=true]').length===2,'Mixed selection not visible');
   check(!q('[data-move-handle]')&&!q('[data-resize-handle]'),'Single transform handles leaked');
   const before=[bounds(a),bounds(b),bounds(c),bounds(locked)];
   await click('Edit');
   check(q('.cm-selection-fields')&&q('.cm-tab[aria-pressed=true]').textContent==='Edit','Edit tab cleared multi selection');
   check(!q('.cm-segment'),'Single-element controls leaked into multi Edit');
   const panel=q('.cm-sidebar').getBoundingClientRect();
   for(const axis of ['X','Y'])for(const action of ['decrease','exact value','increase']){
     const box=control('Selection '+axis+' (px) '+action).getBoundingClientRect();
     check(box.left>=panel.left&&box.right<=panel.right&&box.width>=36&&box.height>=36,'Selection control clipped or too small');
   }
   if(location.search==='?inspect=selection'){document.body.dataset.result='PASS visual review';return;}

   check(control('Selection X (px) exact value').textContent==='80','Wrong X reference');
   check(control('Selection Y (px) exact value').textContent==='100','Wrong Y reference');
   await exact('Selection X (px)',120);
   check(Math.abs(bounds(a).x-before[0].x-40)<1.5&&Math.abs(bounds(c).x-before[2].x-40)<1.5,'Actual preview common X displacement failed');
   check(Math.abs(bounds(b).x-before[1].x)<1&&Math.abs(bounds(locked).x-before[3].x)<1,'Unselected items moved');
   control('Selection Y (px) decrease').click();await settle();
   await click('Apply layout');
   let saved=window.applied.root;
   check(get(saved,a).freeX===120&&get(saved,c).freeX===340,'X commit did not preserve spacing');
   check(get(saved,a).freeY===99&&get(saved,c).freeY===179,'Y nudge failed');
   check(get(saved,child).freeX===10&&get(saved,child).positionLocked,'Locked child changed');
   await click('Undo');check(control('Selection Y (px) exact value').textContent==='100','Undo did not restore both Y coordinates');
   await click('Undo');check(control('Selection X (px) exact value').textContent==='80','Undo did not restore both X coordinates');
   await click('Redo');check(control('Selection X (px) exact value').textContent==='120','Redo failed');
   await exact('Selection X (px)',-20);
   await exact('Selection Y (px)',-10);
   await click('Apply layout');saved=window.applied.root;
   check(get(saved,a).freeX===-20&&get(saved,c).freeX===200&&get(saved,a).freeY===-10&&get(saved,c).freeY===70,'Negative coordinate movement failed');
   await click('Done');check(checkbox('CPU').getAttribute('aria-checked')==='true'&&checkbox('Standalone FPS','element').getAttribute('aria-checked')==='true','Returning to Layers lost selection');
   await click('Clear');check(!q('[data-multi-selected=true]'),'Clear failed');
   control('Expand CPU').click();await settle();
   await pick('CPU');await pick('Nested temp','element');await pick('Standalone FPS','element');
   check(checkbox('CPU').getAttribute('aria-checked')==='false','Group and descendant both selected');
   check(!button('Align'),'Cross-parent align must remain unavailable');
   await click('Move selection');
   check(control('Selection X (px) exact value').textContent==='80','Cross-parent reference incorrect');
   control('Selection X (px) increase').click();await settle();
   await click('Apply layout');saved=window.applied.root;
   check(get(saved,nested).freeX===81&&get(saved,c).freeX===201&&get(saved,a).freeX===-20,'Cross-parent move or duplicate movement failed');
   await click('Elements');check(checkbox('Standalone FPS','element').getAttribute('aria-checked')==='true','Elements tab cleared selection');
   await click('Clear');
   // Group two actual readings belonging to different existing parents.
   // Their measured positions must not jump in the preview when reparented.
   const logical=bounds;
   const sameBox=(a,b)=>Object.keys(a).every(k=>Math.abs(a[k]-b[k])<=1.1);
   const chooseMetrics=async()=>{if(!checkbox('Nested temp','element'))await click('Expand CPU');await pick('Nested temp','element');await pick('Standalone FPS','element');};
   await chooseMetrics();
   if(location.search==='?inspect=grouping'){document.body.dataset.result='PASS visual grouping review';return;}
   const geometry=[logical(nested),logical(c)];
   await click('Apply layout');const groupingBefore=structuredClone(window.applied.root);
   await click('Create new group');await click('Apply layout');
   let created=window.applied.root.children.find(n=>n.name==='New group');
   check(created&&created.children.some(n=>n.id===nested)&&created.children.some(n=>n.id===c),'New group does not own both selected metrics');
   check(sameBox(geometry[0],logical(nested))&&sameBox(geometry[1],logical(c)),'Creating group moved visible metric positions '+JSON.stringify([geometry,logical(nested),logical(c)]));
   check(q('[data-layer-id="'+created.id+'"]')?.closest('.cm-row')?.dataset.selected==='true','New group was not selected');
   await click('Undo');await click('Apply layout');check(JSON.stringify(window.applied.root)===JSON.stringify(groupingBefore),'Group creation was not one undo step');
   await chooseMetrics();control('Add to group').click();await settle();
   const destination=[...document.querySelectorAll('[role=menuitem]')].find(el=>el.textContent.trim()==='Overlay / GPU');
   check(destination,'Existing group destination missing');destination.click();await settle();
   await click('Apply layout');const grouped=get(window.applied.root,b);
   check(grouped.children.some(n=>n.id===nested)&&grouped.children.some(n=>n.id===c),'Existing group does not own selected metrics');
   check(sameBox(geometry[0],logical(nested))&&sameBox(geometry[1],logical(c)),'Add to group moved visible metric positions '+JSON.stringify([geometry,logical(nested),logical(c)]));
   await click('Undo');await click('Apply layout');check(JSON.stringify(window.applied.root)===JSON.stringify(groupingBefore),'Existing grouping was not one undo step');
   document.body.dataset.result='PASS mixed group and standalone selection, Edit X/Y, measured movement, exact negative coordinates, undo/redo, descendant exclusion, cross-parent movement, Create new group and Add to group, measured position preservation and undo';

  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-selection-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_SELECTION_FIXTURE){fs.copyFileSync(html,process.env.CLAW_SELECTION_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size='+(process.env.CLAW_SELECTION_VIEWPORT||'1280,800'),'--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Selection browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
