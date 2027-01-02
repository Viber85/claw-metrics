const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const fps=metric('fps.value',{scale:100}),frame=metric('fps.ms'),graph=metric('graph',{width:120,height:40});
const row=group('Readings',[fps,frame,graph],{axis:'column',gap:10});
window.ids={fps:fps.id,frame:frame.id,graph:graph.id,row:row.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[row],{axis:'row'})};
window.original=structuredClone(doc);
createRoot(document.getElementById('root')).render(<Builder initial={doc} preferFree={true} topSafeInset={56} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={(doc,appearance)=>{window.applied=doc;window.appearance=appearance}}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,80)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text||b.getAttribute('aria-label')===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const get=(n,token)=>n.token===token?n:n.children.map(c=>get(c,token)).find(Boolean);
  try{
   for(let i=0;i<80&&q('.modular-hud > .hud-group-node')?.dataset.free!=='true';i++)await settle();
   await document.fonts.ready;await settle();
   if(window.parent!==window)check(innerWidth===1142&&innerHeight===714,'Unexpected CSS viewport '+innerWidth+' × '+innerHeight);
   const findNode=id=>q('[data-node-id="'+id+'"]');
   const findDoc=(n,id)=>n.id===id?n:n.children.map(c=>findDoc(c,id)).find(Boolean);
   check(q('.modular-hud > .hud-group-node')?.dataset.free==='true','New preset did not default to Free');
   check(findNode(window.ids.row)?.dataset.free==='true','Nested group did not convert to Free');
   const studio=q('.cm-studio').getBoundingClientRect(),footer=q('.cm-footer').getBoundingClientRect();
   check(Math.abs(studio.bottom-(innerHeight-40))<=1,'Studio does not use reclaimed vertical space: '+studio.bottom+' / '+innerHeight);
   check(footer.bottom<=innerHeight-39&&footer.bottom>=studio.bottom-1,'Footer overlaps reserved Steam bottom row');
   const hints=[...q('.cm-footer').querySelectorAll('b')];check(hints.length>1&&hints.every(b=>b.getBoundingClientRect().width<=19&&b.getBoundingClientRect().height<=19),'Controller icons too large');

   // The original document stays structured until the user applies.
   check(!window.original.root.free&&!window.original.root.children[0].free,'Original mutated');
   await click('Apply layout');
   check(window.applied.root.free,'First Apply was not Free');
   const before=findDoc(window.applied.root,window.ids.frame);
   findNode(window.ids.frame).click();await settle();
   check(q('.cm-section-head').textContent.includes('Frametime'),'Preview selection did not open Framerate inspector');
   check(!buttons().some(b=>b.textContent.trim()==='Scale element · Y'||b.textContent.trim()==='Add to group'),'Duplicate action exposed');
   check(buttons().some(b=>b.textContent.trim()==='Y Scale'),'Controller scale shortcut removed');

   check(!buttons().some(b=>b.getAttribute('aria-label')==='Element vertical alignment'),'Structured alignment shown in Free');
   const entries=[...document.querySelectorAll('.cm-scroll .cm-compact-row:not(.cm-compact-color-value)')];
   check(entries.length>=3,'Missing flat controls');
   for(const row of entries){const h=row.getBoundingClientRect().height;check(h>0&&h<=48,'Oversized compact field '+h+' '+row.textContent)}
   const visible=entries.filter(row=>row.getBoundingClientRect().bottom<=q('.cm-scroll').getBoundingClientRect().bottom+.5);
   check(visible.length>=4,'Too few compact controls visible: '+visible.length+' at '+innerWidth+'×'+innerHeight+'; inspector '+Math.round(q('.cm-scroll').getBoundingClientRect().height));
   await click('Element X (px) increase');await click('Apply layout');
   check(findDoc(window.applied.root,window.ids.frame).freeX===before.freeX+1,'Stepper did not increment X');
   const xp=buttons().find(b=>b.getAttribute('aria-label')==='Element X (px) increase');
   const fire=(target,type)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:19,button:0,pointerType:'touch'}));
   const delay=ms=>new Promise(r=>setTimeout(r,ms));
   fire(xp,'pointerdown');await delay(650);fire(xp,'pointerup');xp.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));await settle();
   const readX=()=>Number(buttons().find(b=>b.getAttribute('aria-label')==='Element X (px) exact value').textContent);
   const held=readX();check(held>=before.freeX+3,'Long press did not repeat: '+held);await delay(300);check(readX()===held,'Repeat did not stop on release');
   const minus=buttons().find(b=>b.getAttribute('aria-label')==='Element X (px) decrease');
   fire(minus,'pointerdown');await delay(500);fire(minus,'pointercancel');await settle();
   const cancelled=readX();check(cancelled<held,'Long minus did not repeat');await delay(300);check(readX()===cancelled,'Repeat did not stop on cancel');
   fire(xp,'pointerdown');await delay(45);fire(xp,'pointerup');xp.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));await settle();check(readX()===cancelled+1,'Short tap counted twice or failed');

   await click('Element Y (px) exact value');
   const el=[...document.querySelectorAll('input')].find(e=>e.getAttribute('aria-label')==='Element Y (px) exact value');
   check(el,'Missing precise field');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'132');el.dispatchEvent(new Event('input',{bubbles:true}));await settle();
   await click('Set');await click('Apply layout');
   check(findDoc(window.applied.root,window.ids.frame).freeY===132,'Exact Y did not persist');
   await click('Undo');await click('Apply layout');
   check(findDoc(window.applied.root,window.ids.frame).freeY===before.freeY,'Undo did not restore offset');
   await click('Overlay');await click('Typography');await click('Font family');await document.fonts.ready;await settle();
   for(const [slug,name] of [['tomorrow','ClawFont-tomorrow-normal'],['victormono','ClawFont-victormono-normal'],['barlow','ClawPreviewBarlow'],['chakrapetch','ClawFont-chakrapetch-normal'],['kanit','ClawFont-kanit-normal'],['redhatdisplay','ClawFont-redhatdisplay-normal'],['atkinsonhyperlegiblenext','ClawFont-atkinsonhyperlegiblenext-normal'],['urbanist','ClawFont-urbanist-normal']]){const sample=q('[data-font-specimen='+slug+']');check(sample&&getComputedStyle(sample).fontFamily.includes(name)&&document.fonts.check('400 24px '+name),'Menu specimen missing '+slug)}
   check(parseFloat(getComputedStyle(q('[data-font-specimen=tomorrow]')).fontSize)===24,'Font menu specimen not enlarged');
   await click('Tomorrow');await document.fonts.ready;await settle();
   check(getComputedStyle(q('.modular-hud')).fontFamily.includes('ClawFont-tomorrow-normal'),'Selected family missing from real preview');
   await click('Italic');await document.fonts.ready;await settle();
   const selectedFamily=getComputedStyle(q('.modular-hud')).fontFamily;
   check(selectedFamily.includes('ClawFont-tomorrow-italic')&&document.fonts.check('700 20px ClawFont-tomorrow-italic'),'Real italic font not loaded');
   await click('Apply layout');check(window.appearance.font_family==='tomorrow'&&window.appearance.font_italic===true,'Font choice not persisted');
   await click('Undo');check(getComputedStyle(q('.modular-hud')).fontFamily.includes('ClawFont-tomorrow-normal'),'Italic undo failed');
   await click('Redo');check(getComputedStyle(q('.modular-hud')).fontFamily.includes('ClawFont-tomorrow-italic'),'Italic redo failed');
   findNode(window.ids.frame).click();await settle();await click('Style');await click('Font family');await document.fonts.ready;await settle();
   check(getComputedStyle(q('[data-font-specimen=victormono]')).fontFamily.includes('ClawFont-victormono-italic'),'Italic specimen not shown');
   await click('Victor Mono');await document.fonts.ready;await settle();
   check(getComputedStyle(findNode(window.ids.frame)).fontFamily.includes('ClawFont-victormono-italic'),'Metric override not rendered');
   check(getComputedStyle(findNode(window.ids.fps)).fontFamily.includes('ClawFont-tomorrow-italic'),'Sibling global font changed');
   await click('Font style');await click('Normal');await document.fonts.ready;await settle();
   check(getComputedStyle(findNode(window.ids.frame)).fontFamily.includes('ClawFont-victormono-normal'),'Independent normal cut missing');
   check(getComputedStyle(findNode(window.ids.fps)).fontFamily.includes('ClawFont-tomorrow-italic'),'Sibling orientation changed');
   await click('Apply layout');check(findDoc(window.applied.root,window.ids.frame).fontFamily==='victormono'&&findDoc(window.applied.root,window.ids.frame).fontStyle==='normal','Metric face not persisted');
   await click('Font style');await click('Italic');await document.fonts.ready;await settle();check(getComputedStyle(findNode(window.ids.frame)).fontFamily.includes('ClawFont-victormono-italic'),'Independent italic cut missing');
   await click('Font style');await click('Use global style');
   await click('Font family');await click('Use global font');await settle();check(getComputedStyle(findNode(window.ids.frame)).fontFamily.includes('ClawFont-tomorrow-italic'),'Reset did not inherit');
   await click('Font family');await click('Atkinson Hyperlegible Next');await document.fonts.ready;await settle();
   check(getComputedStyle(findNode(window.ids.frame)).fontFamily.includes('ClawFont-atkinsonhyperlegiblenext-italic'),'New italic font not loaded');
   await click('Apply layout');check(findDoc(window.applied.root,window.ids.frame).fontFamily==='atkinsonhyperlegiblenext','New font choice not saved');
   await click('New');await click('Blank overlay');await settle();await click('Apply layout');
   check(window.applied.root.free&&window.applied.root.children.length===0,'Blank overlay not Free by default');
   document.body.dataset.result='PASS Free defaults, compact rows, single press, hold +/−, release/cancel, Y exact, undo';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-compact-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>Object.defineProperties(screen,{width:{value:1},height:{value:1}})</script><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_ICONS_FIXTURE){fs.copyFileSync(html,process.env.CLAW_ICONS_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  // --window-size is Chrome's outer window, not a CSS viewport. On the CI
  // runner browser chrome consumes height. Use a fixed-size embedded editor
  // just like Steam's CEF frame, and test the exact 1142×714 viewport.
  const wrapper=path.join(dir,'frame.html');
  fs.appendFileSync(html,'<script>const reportResult=setInterval(()=>{if(document.body.dataset.result){window.parent.postMessage(document.body.dataset.result,"*");clearInterval(reportResult)}},30)</script>');
  fs.writeFileSync(wrapper,'<!doctype html><meta charset="utf-8"><style>body{margin:0}iframe{display:block;border:0;width:1142px;height:714px}</style><iframe src="editor.html"></iframe><script>addEventListener("message",e=>{if(e.source===document.querySelector("iframe").contentWindow&&typeof e.data==="string"&&/^(PASS|FAIL) /.test(e.data))document.body.dataset.result=e.data})</script>');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1400,1000','--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+wrapper],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Compact editor browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
