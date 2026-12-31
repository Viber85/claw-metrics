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
  const touch=async(target,x,y,toX,toY,{cancel=false,capture=false}={})=>{
   const svg=q('.cm-ge-preview-handles'),native=svg.setPointerCapture?.bind(svg);let captured=0;
   if(capture)svg.setPointerCapture=id=>{captured=id;try{native?.(id)}catch{}};
   const emit=(el,type,a,b)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:17,isPrimary:true,button:0,buttons:type==='pointerup'?0:1,clientX:a,clientY:b}));
   emit(target,'pointerdown',x,y);await settle();
   check(svg.getAttribute('data-dragging')!=='','Touch drag did not start');
   // The stable SVG receives the remaining events even when the moving
   // control's hit area no longer contains the pointer.
   emit(svg,'pointermove',toX,toY);await settle();
   emit(svg,cancel?'pointercancel':'pointerup',toX,toY);await settle();
   if(capture){check(captured===17,'Preview did not capture the touch pointer');svg.setPointerCapture=native}
   check(svg.getAttribute('data-dragging')==='','Touch drag did not release');
  };
  const dragHandle=async(name,dx,dy,opts)=>{const handle=q('[data-gradient-handle="'+name+'"]'),r=handle.getBoundingClientRect();await touch(handle,r.left+r.width/2,r.top+r.height/2,r.left+r.width/2+dx,r.top+r.height/2+dy,opts)};
  const swipe=async(dx,dy,opts)=>{const surface=q('[data-gradient-surface]'),r=surface.getBoundingClientRect();await touch(surface,r.left+r.width*.2,r.top+r.height*.22,r.left+r.width*.2+dx,r.top+r.height*.22+dy,opts)};
  const number=label=>Number(q('button[aria-label="'+label+' exact value"]').textContent.trim());
  const close=(a,b,tol=.5)=>Math.abs(a-b)<=tol;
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
   // Touch-first direct controls: large targets, capture, direct movement,
   // perpendicular ellipse radius, relative clamped handles, and cancellation.
   await click('Radial');await click('Reset transform');
   let surface=q('[data-gradient-surface]').getBoundingClientRect();
   for(const hit of document.querySelectorAll('.cm-ge-preview-handles [data-touch-target]')){
    const r=hit.getBoundingClientRect();check(r.width>=44&&r.height>=44,'Touch target smaller than 44px');
   }
   await dragHandle('center',surface.width*.10,surface.height*.10,{capture:true});
   check(close(number('Offset X (%)'),10)&&close(number('Offset Y (%)'),10),'Touch center drag incorrect');
   check(number('Scale (%)')===100,'Moving center altered scale');
   await dragHandle('center',surface.width*.1,surface.height*.1,{cancel:true});
   check(close(number('Offset X (%)'),10)&&close(number('Offset Y (%)'),10),'Canceled touch drag changed center');
   await click('Reset transform');await dragHandle('aspect',0,-surface.height*.15);
   check(close(number('Aspect (%)'),70)&&number('Scale (%)')===100&&number('Angle (°)')===0,'Perpendicular touch handle did not reshape independently');
   const ellipse=q('.cm-ge-preview-handles ellipse');
   check(close(Number(ellipse.getAttribute('ry'))/(surface.height/2),.7,.02),'Ellipse guide does not match aspect');
   await adjust('Scale (%)',220);
   check(q('[data-gradient-handle="end"]').getAttribute('data-proxy')==='true','Scaled handle should use edge proxy');
   await dragHandle('end',-surface.width*.10,0);
   check(close(number('Scale (%)'),200),'Clipped endpoint jumped on drag');
   await click('Touch shape');await swipe(0,surface.height*.10);
   check(close(number('Aspect (%)'),80),'Shape swipe did not modify aspect independently');
   await click('Touch rotate');await swipe(surface.width*.25,0);
   check(close(number('Angle (°)'),90)&&close(number('Scale (%)'),200),'Rotate swipe changed scale');
   await click('Touch size');await swipe(-surface.width*.2,0);
   check(close(number('Scale (%)'),160)&&close(number('Aspect (%)'),80),'Size swipe changed aspect');
   await click('Touch move');await swipe(surface.width*.1,-surface.height*.1);
   check(close(number('Offset X (%)'),10)&&close(number('Offset Y (%)'),-10),'Move swipe did not change center');
   await click('Angle');await click('Touch sweep');await swipe(-surface.width*.25,0);
   check(close(number('Scale (%)'),110),'Angular sweep swipe did not change sweep');
   await click('Diamond');await click('Touch direct');await click('Reset transform');
   check(number('Aspect (%)')===100,'Transform reset did not restore aspect');
   await dragHandle('aspect',0,-surface.height*.125);check(close(number('Aspect (%)'),75),'Diamond aspect touch handle missing');
   await adjust('Angle (°)',37);await adjust('Scale (%)',135);await adjust('Offset X (%)',-12);await adjust('Offset Y (%)',8);
   await click('Repeat');await click('Reverse');await change('Interpolation','Smooth');
   const preview=q('.cm-ge-custom-preview svg image');check(preview?.getAttribute('href').includes('data:image/'),'Gradient preview not rendered');
   await click('Save preset',q('.cm-gradient-editor'));const preset=q('[role="dialog"][aria-label="Save gradient preset"]');input(q('input[aria-label="Preset name"]',preset),'Fixture gradient');await settle();await click('Save preset',preset);
   check(JSON.parse(localStorage.getItem('claw-gradient-presets-v1')).some(p=>p.name==='Fixture gradient'),'Custom preset not persisted');
   await click('Done',q('.cm-gradient-editor'));await click('Apply layout');
   const g=get(window.applied.doc.root,id).fillGradient;
   check(g?.type==='diamond'&&g.angle===37&&g.scale===135&&g.offsetX===-12&&g.offsetY===8&&close(g.aspect,75)&&g.repeat&&g.reverse&&g.interpolation==='smooth','Transform did not survive apply '+JSON.stringify(g));
   check(g.colors.length===3&&g.colors[1].position===45&&g.colors[1].midpoint===65&&g.colors[1].color==='#12AB34','Color stop edit failed '+JSON.stringify(g.colors));
   check(g.opacity.length===3&&g.opacity[1].position===60&&g.opacity[1].opacity===24&&g.opacity[1].midpoint===30,'Opacity stop edit failed '+JSON.stringify(g.opacity));
   check(node(id).querySelector('svg'),'Gradient element missing from HUD');
   await click('Edit fill gradient');await click('Preset Arctic');await click('Saved preset Fixture gradient');await click('Done',q('.cm-gradient-editor'));await click('Apply layout');check(JSON.stringify(get(window.applied.doc.root,id).fillGradient)===JSON.stringify(g),'Saved preset reload changed gradient');
   await click('Save style');await click('Save new style');check(get(window.saved.doc.root,id).fillGradient.type==='diamond','Saved style lost gradient');
   document.body.dataset.result='PASS real Chromium: gradient editor draft/cancel, stop drag, touch center/shape/scale/rotation/sweep/cancel, capture, shared picker, presets, layout/style save';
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
