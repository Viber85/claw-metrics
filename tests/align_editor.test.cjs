const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const a=group('CPU',[metric('cpu.load',{freeX:10,positionLocked:true})],{free:true,freeX:20,freeY:90}),b=group('GPU',[metric('gpu.load')],{free:true,freeX:160,freeY:20}),c=group('RAM',[metric('ram.value')],{free:true,freeX:100,freeY:180}),locked=group('Battery',[metric('battery.value')],{free:true,freeX:300,freeY:260,positionLocked:true});
const top=group('Outer top',[metric('custom.shape',{width:20,height:30})],{free:true,freeX:450,freeY:400});
const tall=group('Tall lower',[metric('custom.shape',{width:50,height:180})],{free:true,freeX:490,freeY:500});
const short=group('Short overlap',[metric('custom.shape',{width:20,height:20})],{free:true,freeX:480,freeY:540});
window.ids={a:a.id,b:b.id,c:c.id,locked:locked.id,child:a.children[0].id,top:top.id,tall:tall.id,short:short.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[a,b,c,locked,top,tall,short],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,70)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const node=id=>q('[data-node-id="'+id+'"]');
  // Auto-fit may legitimately change the entire viewport's translation and
  // zoom as geometry settles. Measure actual painted node coordinates in the
  // overlay's logical coordinate system, not relative to the browser window.
  const bounds=id=>{const hud=q('.modular-hud'),box=node(id).getBoundingClientRect(),origin=hud.getBoundingClientRect(),zoom=new DOMMatrix(getComputedStyle(hud.parentElement).transform).a;return {x:(box.x-origin.x)/zoom,y:(box.y-origin.y)/zoom,top:(box.top-origin.top)/zoom,bottom:(box.bottom-origin.top)/zoom,width:box.width/zoom,height:box.height/zoom}};
  const setField=(label,value)=>{const input=[...document.querySelectorAll('label')].find(l=>l.textContent.trim()===label)?.querySelector('input');check(input,'Missing field '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,String(value));input.dispatchEvent(new Event('input',{bubbles:true}));};
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const {a,b,c,locked,child,top,tall,short}=window.ids;
   const checkbox=name=>q('[aria-label="Select group '+name+'"]');
   const control=name=>q('[aria-label="'+name+'"]');
   const button=text=>buttons().find(b=>b.textContent.trim()===text);
   const pick=async name=>{const el=checkbox(name);check(el&&!el.disabled,'Missing group '+name);el.click();await settle();};
   check(checkbox('Battery').disabled,'Locked group can be selected');
   check(!button('Align'),'Align visible with zero selections');
   await pick('CPU');check(checkbox('CPU').getAttribute('aria-checked')==='true','Checkbox not checked');
   check(button('Align'),'Single-object Align missing');
   await pick('GPU');check(button('Align'),'Align missing with two groups');
   await pick('RAM');check(document.querySelectorAll('[data-multi-selected=true]').length===3,'Preview selection missing');
   check(!q('[data-move-handle]')&&!q('[data-resize-handle]'),'Single transform handles leaked');
   const before=[bounds(a),bounds(b),bounds(c),bounds(locked)];
   await click('Align');
   check(q('.cm-align-fields')&&q('.cm-align-row')&&button('Distribute horizontally')&&button('Distribute vertically'),'Missing simple align panel');
   check(!q('.cm-align-fields').textContent.includes('Distribute objects'),'Removed controls returned');
   const chooseOption=async(label,value)=>{control(label).focus();control(label).click();await settle();const choice=q('[role=menuitem][aria-pressed=true]');check(choice,'Selected option missing');const item=[...document.querySelectorAll('[role=menuitem]')].find(el=>el.textContent.trim()===value);check(item,'Missing option '+value);item.click();await settle();check(document.activeElement===control(label),'Focus did not return to '+label);};
   check(control('Spacing mode').textContent.includes('Between outer objects')&&!control('Key object'),'Between endpoints must be the default');
   await click('Apply layout');const initial=structuredClone(window.applied);
   for(const [axis,first,middle,last,label] of [['x',a,c,b,'horizontally'],['y',b,a,c,'vertically']]){
    const getGap=(left,right)=>{const l=bounds(left),r=bounds(right);return r[axis]-l[axis]-(axis==='x'?l.width:l.height)};
    await click('Distribute '+label);
    check(Math.abs(getGap(first,middle)-getGap(middle,last))<=1.05,'Between endpoints must have equal measured gaps');
    await click('Apply layout');
    for(const id of [first,last,locked])check(JSON.stringify(get(window.applied.root,id))===JSON.stringify(get(initial.root,id)),'Endpoint or unselected object changed');
    const beforeMiddle=get(initial.root,middle),afterMiddle=get(window.applied.root,middle);
    check(beforeMiddle[axis==='x'?'freeY':'freeX']===afterMiddle[axis==='x'?'freeY':'freeX'],'Perpendicular coordinate changed');
    check(beforeMiddle[axis==='x'?'freeX':'freeY']!==afterMiddle[axis==='x'?'freeX':'freeY'],'Interior object did not move');
    await click('Undo');await click('Apply layout');check(JSON.stringify(window.applied.root)===JSON.stringify(initial.root),'Between endpoints undo drifted');
   }
   await chooseOption('Spacing mode','Fixed gap');

   control('Align Left').click();await settle();
   check(Math.max(bounds(a).x,bounds(b).x,bounds(c).x)-Math.min(bounds(a).x,bounds(b).x,bounds(c).x)<1,'Actual preview left alignment failed');
   await click('Distribute vertically');
   const order=[bounds(a),bounds(b),bounds(c)].sort((a,b)=>a.y-b.y);
   check(order.slice(1).every((r,i)=>Math.abs(r.top-order[i].bottom-24)<1.5),'Actual equal gap failed');
   check(Math.abs(bounds(locked).x-before[3].x)<1&&Math.abs(bounds(locked).y-before[3].y)<1,'Locked group moved in overlay coordinates '+JSON.stringify([before[3],bounds(locked)]));
   await click('Apply layout');
   const savedLocked=get(window.applied.root,locked);check(savedLocked.freeX===300&&savedLocked.freeY===260&&savedLocked.positionLocked,'Locked group authored coordinates changed');
   let saved=get(window.applied.root,a);check(get(saved,child).freeX===10&&get(saved,child).positionLocked,'Locked child changed');
   await click('Undo');check(Math.abs(bounds(a).y-before[0].y)<1,'One undo did not restore spacing');
   await click('Undo');check(Math.abs(bounds(b).x-before[1].x)<1,'One undo did not restore alignment');
   await click('Redo');check(Math.abs(bounds(b).x-bounds(a).x)<1,'Redo failed');
   // CPU has a locked child so can remain fixed, but moving that group as
   // another object's neighbor must be rejected atomically.
   const chooseKey=label=>chooseOption('Key object',label);
   await chooseKey('GPU');
   check(node(b).dataset.keyObject==='true','Key preview marker absent');
   const rejectedY=bounds(a).y;
   await click('Distribute vertically');
   check(q('.cm-align-fields [role=alert]').textContent.includes('locked element'),'Locked descendant not rejected');
   check(Math.abs(bounds(a).y-rejectedY)<1,'Rejected spacing moved locked group');
   await chooseKey('CPU');
   check(node(a).dataset.keyObject==='true'&&!node(b).dataset.keyObject,'Key preview did not update');
   check(parseFloat(getComputedStyle(node(a)).outlineWidth)>parseFloat(getComputedStyle(node(b)).outlineWidth),'Key highlight not distinct');
   await click('Apply layout');
   const beforeKey=window.applied;
   await click('Distribute vertically');
   let currentOrder=[bounds(a),bounds(b),bounds(c)].sort((a,b)=>a.y-b.y);
   check(currentOrder.slice(1).every((r,i)=>Math.abs(r.top-currentOrder[i].bottom-24)<1.5),'Keyed measured spacing incorrect');
   await click('Apply layout');
   const afterKey=window.applied;
   check(JSON.stringify(get(afterKey.root,a))===JSON.stringify(get(beforeKey.root,a)),'Key changed');
   check(JSON.stringify(get(afterKey.root,locked))===JSON.stringify(get(beforeKey.root,locked)),'Unselected locked group changed');
   check(get(afterKey.root,b).freeY!==get(beforeKey.root,b).freeY,'Key distribution did not move neighbor');
   await click('Undo');await click('Apply layout');
   check(JSON.stringify(window.applied.root)===JSON.stringify(beforeKey.root),'Keyed distribution undo did not restore original selection');
   await click('Done');check(q('.cm-row[data-key-object=true] [aria-label="Key object"]'),'Layers key icon absent');
   await click('Align');await chooseKey('No key object');check(!node(a).dataset.keyObject,'Key clear failed');
   await click('Done');check(button('Align')&&checkbox('CPU').getAttribute('aria-checked')==='true','Done lost selection');
   await pick('RAM');await pick('GPU');check(button('Align'),'Single-object Align missing after reducing selection');
   await click('Clear');check(!q('[data-multi-selected=true]')&&!button('Align'),'Clear failed');
   // The visually lowest object must be the fixed endpoint even when a
   // shorter object's top is farther down. The real DOM initially overlaps.
   check(bounds(tall).bottom>bounds(short).bottom&&bounds(tall).top<bounds(short).top,'Overlap fixture not realized');
   await click('Apply layout');const outerBefore=structuredClone(window.applied);
   await pick('Short overlap');await pick('Tall lower');await pick('Outer top');await click('Align');
   await click('Distribute vertically');
   check(!q('.cm-align-fields [role=alert]'),'Overlapping unequal height distribution rejected '+q('.cm-align-fields [role=alert]')?.textContent);
   const upperGap=bounds(short).top-bounds(top).bottom,lowerGap=bounds(tall).top-bounds(short).bottom;
   check(Math.abs(upperGap-lowerGap)<=1.05&&upperGap>=0,'Actual lower edge distribution unequal '+JSON.stringify([upperGap,lowerGap]));
   await click('Apply layout');const outerAfter=window.applied;
   for(const id of [top,tall,locked,a,b,c])check(JSON.stringify(get(outerBefore.root,id))===JSON.stringify(get(outerAfter.root,id)),'Fixed endpoint or unselected node moved '+id);
   check(get(outerAfter.root,short).freeY!==get(outerBefore.root,short).freeY,'Overlapping interior node did not move');
   check(get(outerAfter.root,short).freeX===get(outerBefore.root,short).freeX,'Overlapping interior X changed');
   await click('Undo');await click('Apply layout');check(JSON.stringify(window.applied.root)===JSON.stringify(outerBefore.root),'Undo did not restore overlapping case');

   document.body.dataset.result='PASS checkbox selection, contextual Align, measured endpoint spacing, fixed gaps, locked descendants and groups, keyed distribution, overlapping unequal-height outer edges, focus restoration, undo/redo, clear';

  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-align-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_ALIGN_FIXTURE){fs.copyFileSync(html,process.env.CLAW_ALIGN_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size='+(process.env.CLAW_ALIGN_VIEWPORT||'1280,800'),'--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Align browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
