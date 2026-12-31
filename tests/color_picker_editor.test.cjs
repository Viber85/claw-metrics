const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {showModal} from '@decky/ui';
import {OpaqueColorPicker} from './src/controller';
window.applied=[];
let old='123456';
function open(){const dialog=showModal(<OpaqueColorPicker title="Metric color" hex={old} closeModal={()=>dialog.Close()} onConfirm={hex=>{old=hex;window.applied.push(hex)}}/>);}
createRoot(document.getElementById('root')).render(<button onClick={open}>Open color picker</button>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const PanelSectionRow=({children})=><div>{children}</div>;export const Navigation={};export const Router={};":"export const callable=()=>async()=>({ok:true});",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const wait=()=>new Promise(r=>setTimeout(r,60)),q=s=>document.querySelector(s),assert=(a,m)=>{if(!a)throw Error(m)};
  const button=async(text)=>{const b=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===text||e.textContent.trim()===text);assert(b&&!b.disabled,'Missing or disabled button: '+text);b.click();await wait()};
  const input=(key)=>q('input[aria-label="'+key+'"]');
  const edit=async(key,value)=>{const e=input(key);assert(e,'No field: '+key);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));await wait()};
  const chosen=()=>q('[aria-label="New color"] strong')?.textContent;
  const point=async(el,x,y,xx=x,yy=y)=>{const r=el.getBoundingClientRect();for(const [kind,a,b] of [['pointerdown',x,y],['pointermove',xx,yy],['pointerup',xx,yy]])el.dispatchEvent(new PointerEvent(kind,{bubbles:true,button:0,pointerId:3,pointerType:'touch',clientX:r.left+r.width*a,clientY:r.top+r.height*b}));await wait()};
  try{
   for(let i=0;i<50&&!q('button');i++)await wait();
   localStorage.clear();
   let clip='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{clip=t},readText:async()=>clip}});document.execCommand=()=>false;
   await button('Open color picker');assert(chosen()==='#123456','First swatch changed original color');await button('Done');assert(window.applied[0]==='123456','Unchanged confirmation did not preserve HEX');
   await button('Open color picker');
   const field=q('.cm-cp-sv'),hue=q('.cm-cp-hue');assert(field.getBoundingClientRect().width>180&&field.getBoundingClientRect().height>150,'HSV field collapsed');assert(hue.getBoundingClientRect().height>150,'Hue spectrum collapsed');
   await edit('HEX color (#RRGGBB)','#4ED8CF');assert(chosen()==='#4ED8CF'&&input('Red').value==='78'&&input('Green').value==='216'&&input('Blue').value==='207','Exact HEX did not sync RGB');
   assert(input('Hue').value==='176.1'&&input('Saturation').value==='63.9'&&input('Brightness').value==='84.7','Exact HEX did not sync HSV');
   await edit('Green','128');assert(chosen()==='#4E80CF','RGB field did not update exact HEX');
   await edit('HEX color (#RRGGBB)','#bad');assert(q('[role=alert]')?.textContent.includes('six HEX'),'Invalid HEX was not detected');
   await edit('HEX color (#RRGGBB)','#445566');assert(chosen()==='#445566','Correction failed');
   await button('Copy HEX');assert(clip==='#445566','Copy failed');
   clip='#ABCDEF';await button('Paste HEX');assert(chosen()==='#ABCDEF','Paste failed');
   await button('Save color');assert(q('button[aria-label="Saved color #ABCDEF"]'),'Save palette failed');
   await button('Restore previous color');assert(chosen()==='#123456','Restore previous failed');
   await button('Saved color #ABCDEF');assert(chosen()==='#ABCDEF','Saved color did not restore exact HEX');
   await point(hue,.5,.5);assert(Math.abs(Number(input('Hue').value)-180)<1,'Hue touch did not update HSV');
   await point(field,.2,.3,.75,.25);assert(Math.abs(Number(input('Saturation').value)-75)<1&&Math.abs(Number(input('Brightness').value)-75)<1,'Touch drag did not update saturation/brightness');
   const s=Number(input('Saturation').value);field.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));await wait();assert(Number(input('Saturation').value)>s,'D-pad keyboard equivalent did not nudge color');
   await edit('Hue','0');await edit('Saturation','100');await edit('Brightness','100');assert(chosen()==='#FF0000','HSV fields not synced');
   await button('Cancel');assert(window.applied.length===1,'Cancel applied color');
   await button('Open color picker');assert(chosen()==='#123456','Canceled draft changed original');assert(q('button[aria-label="Saved color #ABCDEF"]'),'Palette did not persist across modal');
   await button('Saved color #ABCDEF');await button('Done');assert(window.applied[1]==='ABCDEF','Palette apply did not use exact HEX');
   await button('Open color picker');assert(q('button[aria-label="Recent color #ABCDEF"]'),'Recent color missing');await button('Remove saved color');assert(!q('button[aria-label="Saved color #ABCDEF"]'),'Removing saved color failed');
   await button('Cancel');document.body.dataset.result='PASS real Chromium: shared color modal, HSV touch/keyboard, HEX/RGB/HSV sync, copy/paste, saved/recent palette, restore, cancel, exact apply';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-color-picker-'));const html=path.join(dir,'picker.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white;font:16px sans-serif}.web-modal{position:fixed;inset:30px;display:grid;place-items:center;background:#08090acc;overflow:auto}.web-modal section{max-width:100%;padding:12px;background:#0f1011}.web-modal-actions>button{margin:8px;min-height:44px}.web-field{display:block}.web-field input{padding:8px;background:#1c1e22;border:1px solid #444;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  for(const size of ['1280,800','800,600']){
   const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size='+size,'--virtual-time-budget=12000','--user-data-dir='+path.join(dir,'profile-'+size),'--dump-dom','file://'+html],{encoding:'utf8',timeout:45000,maxBuffer:16*1024*1024,stdio:['ignore','pipe','ignore']});
   const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),size+': '+(result||'Browser test did not finish'));console.log(size,result);
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
