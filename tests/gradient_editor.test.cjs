const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const shape=metric('custom.shape',{name:'Gradient plate',width:320,height:140,freeX:15,freeY:20}),text=metric('custom.text',{name:'Gradient text',width:200,height:45,freeX:30,freeY:170});
window.ids={shape:shape.id,text:text.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[shape,text],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={(doc,appearance)=>window.applied={doc,appearance}} onSaveStyle={async(id,doc,a,name)=>{window.saved={id,doc,a,name};return {presets:{[id]:{...a,modular_layout:doc}},names:{[id]:name||'Gradient test'}}}}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,80)),q=(s,root=document)=>root.querySelector(s),buttons=(root=document)=>[...root.querySelectorAll('button')];
  const click=async(text,root=document)=>{const el=buttons(root).find(b=>b.textContent.trim()===text||b.getAttribute('aria-label')===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const node=id=>q('.claw-builder-stage [data-node-id="'+id+'"]');
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  const change=async(label,value)=>{await click(label);const item=[...document.querySelectorAll('[role=menuitem]')].find(e=>e.textContent.trim()===value);check(item,'Missing menu option '+value);item.click();await settle()};
  const input=(el,val)=>{check(el,'Missing input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(val));el.dispatchEvent(new Event('input',{bubbles:true}))};
  const adjust=async(label,value)=>{await click(label+' exact value');const el=q('input[aria-label="'+label+' exact value"]');input(el,value);await settle();await click('Set')};
  const drag=async(el,x,y,toX,toY)=>{const emit=(type,a,b)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:6,button:0,clientX:a,clientY:b}));emit('pointerdown',x,y);await settle();emit('pointermove',toX,toY);await settle();emit('pointerup',toX,toY);await settle()};
  const clickStop=async(name)=>click(name,q('.cm-gradient-editor'));
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const id=window.ids.shape;
   node(id).click();await settle();await click('Style');await change('Fill','Gradient');await click('Edit fill gradient');
   const editor=q('.cm-gradient-editor');check(editor,'Gradient editor is not mounted');
   const footer=q('.cm-gradient-editor .cm-footer').getBoundingClientRect();
   check(footer.bottom<=innerHeight+1&&footer.top>=0,'Gradient footer must be on-screen');
   const ramp=q('[aria-label="Gradient ramp"]'),rect=ramp.getBoundingClientRect();
   check(rect.width>120&&rect.height>20,'Ramp collapsed');
   // Changes remain draft when canceled.
   await click('Radial');await click('Add color stop');await click('Cancel',editor);await click('Apply layout');
   check(!get(window.applied.doc.root,id).fillGradient,'Cancel persisted a draft gradient');
   await click('Edit fill gradient');
   await click('Add color stop');await adjust('Position (%)',35);
   await adjust('Midpoint to next (%)',65);
   // Pointer drag of an actual stop host (Decky button remains keyboard/controller focusable).
   const host=q('.cm-ge-lane-colors .cm-ge-stop-host[data-active="true"]');
   const h=host.getBoundingClientRect(),r=q('[aria-label="Gradient ramp"]').getBoundingClientRect();
   await drag(host,h.left+h.width/2,h.top+h.height/2,r.left+r.width*.45,h.top+h.height/2);
   await click('Edit stop color');
   const picker=q('[role="dialog"][aria-label="Gradient stop color"]');check(picker,'Shared color picker missing');
   input(q('input[aria-label="HEX color"]',picker)||q('.cm-cp-hexrow input',picker),'#12AB34');await settle();await click('Done',picker);
   await click('Add opacity stop');await adjust('Opacity (%)',24);await adjust('Position (%)',60);await adjust('Midpoint to next (%)',30);
   // Delete a stop without touching immutable endpoint stops.
   await click('Add opacity stop');await click('Delete stop');
   await clickStop('Opacity stop 1');check(buttons(q('.cm-gradient-editor')).find(b=>b.textContent.trim()==='Delete stop').disabled,'Endpoint deletion must be disabled');
   // Direction handle moves center; exact values remain editable.
   const center=q('[data-gradient-handle="center"]');const c=center.getBoundingClientRect();await drag(center,c.left+c.width/2,c.top+c.height/2,c.left+c.width/2+12,c.top+c.height/2+8);
   await click('Diamond');await adjust('Angle (°)',37);await adjust('Scale (%)',135);await adjust('Offset X (%)',-12);await adjust('Offset Y (%)',8);
   await click('Repeat');await click('Reverse');await change('Interpolation','Smooth');
   const preview=q('.cm-ge-custom-preview svg image');check(preview?.getAttribute('href').includes('data:image/'),'Gradient preview not rendered');
   await click('Save preset',q('.cm-gradient-editor'));const preset=q('[role="dialog"][aria-label="Save gradient preset"]');input(q('input[aria-label="Preset name"]',preset),'Fixture gradient');await settle();await click('Save preset',preset);
   check(JSON.parse(localStorage.getItem('claw-gradient-presets-v1')).some(p=>p.name==='Fixture gradient'),'Custom preset not persisted');
   await click('Done',q('.cm-gradient-editor'));await click('Apply layout');
   const g=get(window.applied.doc.root,id).fillGradient;
   check(g?.type==='diamond'&&g.angle===37&&g.scale===135&&g.offsetX===-12&&g.offsetY===8&&g.repeat&&g.reverse&&g.interpolation==='smooth','Transform did not survive apply '+JSON.stringify(g));
   check(g.colors.length===3&&g.colors[1].position===45&&g.colors[1].midpoint===65&&g.colors[1].color==='#12AB34','Color stop edit failed '+JSON.stringify(g.colors));
   check(g.opacity.length===3&&g.opacity[1].position===60&&g.opacity[1].opacity===24&&g.opacity[1].midpoint===30,'Opacity stop edit failed '+JSON.stringify(g.opacity));
   check(node(id).querySelector('svg'),'Gradient element missing from HUD');
   await click('Edit fill gradient');await click('Preset Arctic');await click('Saved preset Fixture gradient');await click('Done',q('.cm-gradient-editor'));await click('Apply layout');check(JSON.stringify(get(window.applied.doc.root,id).fillGradient)===JSON.stringify(g),'Saved preset reload changed gradient');
   await click('Save style');await click('Save new style');check(get(window.saved.doc.root,id).fillGradient.type==='diamond','Saved style lost gradient');
   document.body.dataset.result='PASS real Chromium: gradient editor draft/cancel, color and opacity stops, drag, midpoint, shared picker, transform, saved presets, layout/style save';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-gradient-ui-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size='+String(process.env.CLAW_TEST_WINDOW||'1280,800'),'--virtual-time-budget=30000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:18000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Gradient editor browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
