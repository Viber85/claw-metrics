const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('node:child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {ModularHud,initialData} from './src/modular/Hud';
import {readFreeBoxes,measurableLegacy} from './src/modular/free-layout';
import {group,metric,flatten,validate} from './src/modular/model';
import {previewFontCSS} from './src/modular/preview-fonts';
import {parseDesign,serializeDesign} from './src/modular/design';
import {defaults} from './src/controller';
const plate=(name,w,h)=>metric('custom.shape',{name,width:w,height:h,color:'#ABCDE0'});
const first=plate('First fixed shape',80,24),second=plate('Second fixed shape',55,18);
const visible=group('Visible row',[first,second],{gap:12,align:'start',paddingLeft:4,paddingTop:3});
const hiddenFirst=plate('Hidden first',50,18),hiddenSecond=plate('Hidden second',30,20);
const hiddenInner=group('Hidden nested row',[hiddenFirst,hiddenSecond],{gap:7});
const hidden=group('Hidden group',[hiddenInner],{visible:false,axis:'column',paddingX:2,paddingY:1});
const wide=plate('Graph width reference',130,16);
const graph=metric('graph',{width:0,height:28,paddingLeft:3,paddingRight:5});
const graphGroup=group('Graph column',[wide,graph],{axis:'column',gap:6,align:'start',paddingLeft:6});
const legacy=validate({schema:'claw-modular-layout',version:1,anchor:'bottom-right',x:21,y:19,paddingX:10,paddingY:6,root:group('Overlay',[visible,hidden,graphGroup],{axis:'column',gap:9,align:'start'})});
const bg={...defaults.background,mode:'radial',center_x:27,center_y:41,radius:88,stops:[{position:0,color:'112233'},{position:45,color:'445566'},{position:100,color:'778899'}],outline_enabled:true,outline_width:2,outline_color:'AABBCC',outline_opacity:77};
const settings={...defaults,background:bg,opacity:69,rounding:11,style_presets:{'1':{...defaults,background:bg,opacity:69,rounding:11,modular_layout:legacy}},style_names:{'1':'Legacy saved overlay'}};
window.original=legacy;window.originalSnapshot=JSON.stringify(legacy);window.slots=settings.style_presets;window.slotsSnapshot=JSON.stringify(settings.style_presets);
window.ids={root:legacy.root.id,visible:visible.id,first:first.id,second:second.id,hidden:hidden.id,hiddenInner:hiddenInner.id,hiddenFirst:hiddenFirst.id,hiddenSecond:hiddenSecond.id,graph:graph.id,graphGroup:graphGroup.id};
window.flatten=flatten;window.validate=validate;window.roundtrip=doc=>parseDesign(serializeDesign(doc,settings)).layout;
const measure=createRoot(document.getElementById('measure'));
measure.render(<><style>{previewFontCSS}</style><div id="visible-reference" style={{position:'relative',width:2000,height:1800}}><ModularHud layout={measurableLegacy(legacy)} settings={{...settings,enabled:true}} data={initialData} selected="" onSelect={()=>{}} editing={false}/></div><div id="hidden-reference" style={{position:'relative',width:2000,height:1800}}><ModularHud layout={measurableLegacy(legacy,true)} settings={{...settings,enabled:true}} data={initialData} selected="" onSelect={()=>{}} editing={false}/></div></>);
window.reference=()=>({visible:readFreeBoxes(document.getElementById('visible-reference'),1,true),all:readFreeBoxes(document.getElementById('hidden-reference'),1,true)});
const root=createRoot(document.getElementById('root'));let serial=0;
window.open=(preferFree=false)=>root.render(<Builder key={++serial} initial={legacy} workspace={Studio} preferFree={preferFree} settings={settings} closeModal={()=>window.canceled=true} onApply={(doc,appearance)=>window.applied={doc,appearance}}/>);
window.open();
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const wait=()=>new Promise(r=>setTimeout(r,80)),q=s=>document.querySelector(s),assert=(v,m)=>{if(!v)throw Error(m)};
  const ready=async()=>{for(let i=0;i<80&&!q('.cm-tabs');i++)await wait();assert(q('.cm-tabs'),'Free editor did not open: '+q('.cm-free-migration')?.textContent)};
  const click=async name=>{for(let i=0;i<70;i++){const btn=[...document.querySelectorAll('#root button')].find(b=>b.textContent.trim()===name||b.getAttribute('aria-label')===name);if(btn&&!btn.disabled){btn.click();await wait();return}await wait()}throw Error('Missing button: '+name)};
  const close=(a,b)=>Math.abs(a-b)<=.51;
  const noMode=()=>assert(![...document.querySelectorAll('#root button')].some(b=>/Switch to (Structured|Free) Layout|Place graph below|Match readings width/.test(b.textContent)),'Legacy mode controls still exposed');
  const get=(doc,id)=>window.flatten(doc.root).find(n=>n.id===id);
  const local=(boxes,id,parent,px,py)=>({x:boxes[id].x-boxes[parent].x-px,y:boxes[id].y-boxes[parent].y-py});
  try{
   await ready();await document.fonts.ready;await wait();noMode();
   const old=window.originalSnapshot,oldSlots=window.slotsSnapshot,ids=window.ids,boxes=window.reference();
   const host=q('#root .claw-builder-stage .modular-hud > .hud-group-node');
   assert(host.dataset.free==='true','Root did not migrate before editor opened');
   assert(host.style.background.includes('radial-gradient')&&host.style.background.includes('176px')&&host.style.background.includes('27% 41%'),'Legacy radial gradient not preserved: '+host.style.background);
   assert(host.style.boxShadow.includes('2px'),'Inherited outline not preserved');
   await click('Apply layout');
   const doc=window.applied.doc;
   assert(window.flatten(doc.root).filter(n=>n.kind==='group').every(n=>n.free===true),'Nested or hidden group not migrated');
   assert(doc.anchor==='bottom-right'&&doc.x===21&&doc.y===19,'Anchor or screen offsets changed');
   assert(doc.legacyRootBackground===true&&doc.root.opacity===69&&doc.root.outline,'Inherited root appearance metadata missing');
   assert(get(doc,ids.hidden).visible===false,'Hidden group unexpectedly visible');
   for(const [id,parent,x,y,hidden] of [[ids.visible,ids.root,10,6,false],[ids.first,ids.visible,4,3,false],[ids.second,ids.visible,4,3,false],[ids.graphGroup,ids.root,10,6,false],[ids.graph,ids.graphGroup,6,0,false],[ids.hidden,ids.root,10,6,true],[ids.hiddenInner,ids.hidden,2,1,true],[ids.hiddenSecond,ids.hiddenInner,0,0,true]]){
    const p=local(hidden?boxes.all:boxes.visible,id,parent,x,y),actual=get(doc,id);
    assert(close(actual.freeX,p.x)&&close(actual.freeY,p.y),'Measured position changed for '+actual.name+': '+JSON.stringify([actual.freeX,actual.freeY,p]));
   }
   assert(close(get(doc,ids.graph).width,boxes.visible[ids.graph].width-8),'Fitted graph lost its measured content width');
   const roundtrip=window.roundtrip(doc);assert(roundtrip.legacyRootBackground===true&&get(roundtrip,ids.hiddenInner).free&&get(roundtrip,ids.graph).width===get(doc,ids.graph).width,'Export/import lost migrated metadata');
   assert(JSON.stringify(window.original)===old&&JSON.stringify(window.slots)===oldSlots,'Source or saved style was modified during migration');
   await click('Overlay');await click('Appearance');await click('Remove canvas fill');await click('Apply layout');
   assert(!window.applied.doc.legacyRootBackground&&!window.applied.doc.root.background,'Removing fill did not clear compatibility flag');
   await click('Undo');await click('Apply layout');assert(window.applied.doc.legacyRootBackground,'Undo did not restore inherited background');
   await click('My overlays');await click('Legacy saved overlay');await ready();await click('Apply layout');
   assert(window.applied.doc.legacyRootBackground&&get(window.applied.doc,ids.hiddenInner).free,'Loading saved legacy overlay did not migrate hidden groups');
   assert(JSON.stringify(window.slots)===oldSlots,'Loading saved legacy overlay overwrote its slot');
   window.open(true);await wait();await ready();await click('Apply layout');
   assert(window.applied.doc.root.free&&!window.applied.doc.legacyRootBackground&&!window.applied.doc.root.background,'New draft should start with transparent canvas');
   noMode();document.body.dataset.result='PASS real Chromium: legacy import/saved nested and hidden positions, fitted graph, anchor, radial background, outline, exact export/import, remove+undo, new transparent Free draft';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-free-migration-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><div id="measure" style="position:absolute;visibility:hidden;left:0;top:0;pointer-events:none"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=20000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',timeout:60000,maxBuffer:40*1024*1024,stdio:['ignore','pipe','ignore']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
