const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const a=group('CPU',[metric('cpu.load',{freeX:10,positionLocked:true})],{free:true,freeX:20,freeY:90}),b=group('GPU',[metric('gpu.load')],{free:true,freeX:160,freeY:20}),c=group('RAM',[metric('ram.value')],{free:true,freeX:100,freeY:180}),locked=group('Battery',[metric('battery.value')],{free:true,freeX:300,freeY:260,positionLocked:true});
window.ids={a:a.id,b:b.id,c:c.id,locked:locked.id,child:a.children[0].id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[a,b,c,locked],{free:true})};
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
   const {a,b,c,locked,child}=window.ids;
   const checkbox=name=>q('[aria-label="Select group '+name+'"]');
   const control=name=>q('[aria-label="'+name+'"]');
   const button=text=>buttons().find(b=>b.textContent.trim()===text);
   const pick=async name=>{const el=checkbox(name);check(el&&!el.disabled,'Missing group '+name);el.click();await settle();};
   check(checkbox('Battery').disabled,'Locked group can be selected');
   check(!button('Align'),'Align visible with zero selections');
   await pick('CPU');check(checkbox('CPU').getAttribute('aria-checked')==='true','Checkbox not checked');
   check(!button('Align'),'Align visible with one group');
   await pick('GPU');check(button('Align'),'Align missing with two groups');
   await pick('RAM');check(document.querySelectorAll('[data-multi-selected=true]').length===3,'Preview selection missing');
   check(!q('[data-move-handle]')&&!q('[data-resize-handle]'),'Single transform handles leaked');
   const before=[bounds(a),bounds(b),bounds(c),bounds(locked)];
   await click('Align');
   check(q('.cm-align-fields')&&q('.cm-align-row')&&button('Distribute horizontally')&&button('Distribute vertically'),'Missing simple align panel');
   check(!q('.cm-align-fields').textContent.includes('Distribute objects'),'Removed controls returned');
   control('Align Left').click();await settle();
   check(Math.max(bounds(a).x,bounds(b).x,bounds(c).x)-Math.min(bounds(a).x,bounds(b).x,bounds(c).x)<1,'Actual preview left alignment failed');
   await click('Distribute vertically');
   const order=[bounds(a),bounds(b),bounds(c)].sort((a,b)=>a.y-b.y);
   const z=parseFloat(q('.cm-preview-head output').textContent)/100;
   check(order.slice(1).every((r,i)=>Math.abs(r.top-order[i].bottom-24*z)<1.5),'Actual equal gap failed');
   check(Math.abs(bounds(locked).x-before[3].x)<1&&Math.abs(bounds(locked).y-before[3].y)<1,'Locked group moved');
   await click('Apply layout');
   let saved=get(window.applied.root,a);check(get(saved,child).freeX===10&&get(saved,child).positionLocked,'Locked child changed');
   await click('Undo');check(Math.abs(bounds(a).y-before[0].y)<1,'One undo did not restore spacing');
   await click('Undo');check(Math.abs(bounds(b).x-before[1].x)<1,'One undo did not restore alignment');
   await click('Redo');check(Math.abs(bounds(b).x-bounds(a).x)<1,'Redo failed');
   await click('Done');check(button('Align')&&checkbox('CPU').getAttribute('aria-checked')==='true','Done lost selection');
   await pick('RAM');await pick('GPU');check(!button('Align'),'Align remains with one group');
   await click('Clear');check(!q('[data-multi-selected=true]')&&!button('Align'),'Clear failed');
   document.body.dataset.result='PASS checkbox selection, contextual Align, measured spacing, locked descendants and groups, undo/redo, clear';

  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-align-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_ALIGN_FIXTURE){fs.copyFileSync(html,process.env.CLAW_ALIGN_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Align browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
