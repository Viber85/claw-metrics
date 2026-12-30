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
  const settle=()=>new Promise(r=>setTimeout(r,80)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text||b.getAttribute('aria-label')===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const get=(n,token)=>n.token===token?n:n.children.map(c=>get(c,token)).find(Boolean);
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   await click('Readings');await click('Add to group');await click('Icons');
   check(document.querySelectorAll('.cm-icon-grid button').length===15,'Missing icon chooser');
   await click('Add CPU icon');
   const icon=q('.claw-builder-stage [data-metric-icon="icon.cpu"]');
   check(icon&&icon.getAttribute('width')==='22'&&icon.getAttribute('height')==='22','Missing 22px live preview icon');
   check(icon.getAttribute('stroke').startsWith('#'),'Missing inherited color');
   await click('Style');await click('Icon rotation');await click('90°');
   await click('Flip horizontally');await click('Flip vertically');
   check(icon.querySelector('g').getAttribute('transform')==='translate(12 12) rotate(90) scale(-1 -1) translate(-12 -12)','SVG transform mismatch');
   await click('Size & position');await click('Scale element · Y');
   const input=[...document.querySelectorAll('label')].find(l=>l.textContent.trim()==='Scale from start (%)')?.querySelector('input');
   check(input,'Missing scale field');
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'200');
   input.dispatchEvent(new Event('input',{bubbles:true}));await click('Set scale');await click('Confirm scale');
   await click('Apply layout');
   const node=get(window.applied.root,'icon.cpu');
   check(node&&node.width===44&&node.height===44,'Icon scaling failed to persist');
   check(node.iconRotation===90&&node.iconFlipX===true&&node.iconFlipY===true,'Icon style did not persist');
   check(q('.claw-builder-stage [data-metric-icon="icon.cpu"]').getAttribute('width')==='44','Preview did not resize');
   await click('Undo');check(q('.claw-builder-stage [data-metric-icon="icon.cpu"]').getAttribute('width')==='22','Undo resize failed');
   document.body.dataset.result='PASS icon gallery, selected independent SVG preview, resizing, Apply and Undo';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-icons-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_ICONS_FIXTURE){fs.copyFileSync(html,process.env.CLAW_ICONS_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Metric icons browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
