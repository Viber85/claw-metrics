const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {Graph} from './src/modular/Hud';
import {group,metric,iconCatalog} from './src/modular/model';
import {defaults} from './src/controller';
const reading=metric('gpu.load',{freeX:30,freeY:8}),label=metric('gpu.label',{freeX:0,freeY:8}),fps=metric('fps.value',{freeX:160,freeY:8}),custom=metric('custom.text',{freeX:0,freeY:85}),icon=metric(Object.keys(iconCatalog)[0],{freeX:220,freeY:120});
const badge=group('Badge',[label,reading],{free:true,freeX:25,freeY:15,background:'#112233',opacity:65,paddingX:12,paddingY:8,backgroundSkew:10,outline:true,outlineColor:'#FFFFFF',outlineWidth:2});
window.ids={badge:badge.id,reading:reading.id,label:label.id,fps:fps.id,custom:custom.id,icon:icon.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[badge,fps,custom,icon],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={(doc,appearance)=>window.applied={doc,appearance}} onSaveStyle={async(id,doc,a,name)=>{window.saved={id,doc,a,name};return {presets:{[id]:{...a,modular_layout:doc}},names:{[id]:name||'Appearance test'}}}}/>);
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
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const {badge,reading,label,fps,custom,icon}=window.ids;
   const choose=async(id)=>{node(id).click();await settle();await click('Style')};
   await choose(badge);await change('Background fill','Gradient');await click('Edit background gradient');
   check(q('.cm-gradient-editor'),'Group gradient editor missing');
   await click('Diamond');
   check(q('.cm-gradient-editor [data-group-gradient]'),'Actual group background not shown in preview');
   check(q('.cm-gradient-editor [data-node-id="'+reading+'"]'),'Actual metric not shown in group preview');
   await click('Done');await click('Apply layout');
   let saved=get(window.applied.doc.root,badge);
   check(saved.backgroundGradient?.type==='diamond'&&saved.opacity===65&&saved.backgroundSkew===10,'Group gradient opacity/skew not preserved');
   const bg=node(badge).querySelector('[data-group-gradient]');check(bg&&bg.style.transform.includes('skewX(10deg)')&&bg.firstElementChild.style.opacity==='0.65','Group background painter incorrect');
   check(bg.style.boxShadow.includes('2px'),'Independent border missing');
   await choose(reading);const readingBox=()=>[node(reading).offsetWidth,node(reading).offsetHeight];const originalReadingBox=readingBox();await change('Text fill','Gradient');await click('Edit text gradient');await click('Angle');
   check(q('.cm-gradient-editor [data-text-paint]'),'Metric preview not showing actual reading');
   await click('Done');await click('Text outline');await adjust('Text outline width (px)',2.25);
   const readingPaint=node(reading).querySelector('[data-text-paint]');check(readingPaint&&readingPaint.style.backgroundImage.includes('data:image/'),'Metric gradient not painted');
   check(node(reading).querySelector('[data-text-outline]').style.webkitTextStroke.includes('4.5px'),'Metric outline must stroke actual glyphs');
   check(!node(reading).style.boxShadow,'Text outline added a box border');check(JSON.stringify(readingBox())===JSON.stringify(originalReadingBox),'Glyph appearance changed reserved reading geometry');
   await click('Apply layout');saved=get(window.applied.doc.root,reading);
   check(saved.fillGradient?.type==='angle'&&saved.textOutline.width===2.25,'Metric text styles not saved');
   check(!node(reading).querySelector('[aria-hidden="true"] [data-text-paint]'),'Decorated invisible measurement');
   await choose(fps);await change('Text fill','Gradient');await click('Text outline');
   check(node(fps).querySelector('[data-fps-ink] pattern image')&&node(fps).querySelector('[data-fps-ink] g[stroke]'),'FPS atlas gradient/outline unavailable');
   await choose(custom);await click('Text outline');await adjust('Text outline width (px)',1.5);
   check(node(custom).querySelector('[data-custom-text]').style.webkitTextStroke.includes('3px'),'Custom glyph stroke missing');
   await choose(icon);check(!buttons().some(b=>b.getAttribute('aria-label')==='Text outline'||b.textContent.trim()==='Text outline'),'Icon incorrectly offered text outline');
   await click('Apply layout');await click('Save style');await click('Save new style');
   check(get(window.saved.doc.root,badge).backgroundGradient?.type==='diamond'&&get(window.saved.doc.root,reading).textOutline.width===2.25&&get(window.saved.doc.root,custom).textOutline.width===1.5,'Saved style lost group/text appearance');
   document.body.dataset.result='PASS real Chromium: group background gradient editor, actual group preview, metric and custom text glyph appearance, FPS SVG, saved preset';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-group-text-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=45000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:90000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Group/text editor browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
