const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {Graph} from './src/modular/Hud';
import {group,metric} from './src/modular/model';
import {gradientDefault} from './src/modular/gradient-spec';
import {defaults} from './src/controller';
const grad=gradientDefault('#FF0000','#0000FF'),outline={color:'#00FF00',width:1.75};
const fps=metric('fps.value',{freeX:25,freeY:20,fillGradient:grad,textOutline:outline}),label=metric('gpu.label',{freeX:250,freeY:20}),text=metric('custom.text',{freeX:25,freeY:170,width:190,height:32,fillGradient:grad,textOutline:outline,customText:{content:'Deform me',size:24,spacing:0,alignment:'left',opacity:90}});
window.ids={fps:fps.id,label:label.id,text:text.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[fps,label,text],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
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
   const {fps,label,text}=window.ids;
   const box=id=>({w:node(id).offsetWidth,h:node(id).offsetHeight});
   const ink=id=>node(id).querySelector('[data-fps-ink]')?.getBoundingClientRect();
   const transform=id=>new DOMMatrix(getComputedStyle(node(id).querySelector('[data-text-size-ink]')).transform);
   const choose=async(id)=>{node(id).click();await settle();await click('Size & position')};
   const near=(a,b,tol=2)=>Math.abs(a-b)<=tol;
   await choose(fps);
   const before=box(fps),beforeInk=ink(fps);
   check(q('button[aria-label="Lock proportions"]').getAttribute('aria-pressed')==='false','Independent resize must be accessible');
   await adjust('Width (px)',120);await adjust('Height (px)',8);
   check(near(box(fps).w,120)&&near(box(fps).h,8),'Precise width/height not applied: '+JSON.stringify(box(fps)));
   check(ink(fps).width>beforeInk.width*1.9&&ink(fps).height<beforeInk.height*.9,'FPS glyphs did not actually deform '+JSON.stringify([beforeInk.toJSON(),ink(fps).toJSON()]));
   check(transform(fps).a>1.5&&transform(fps).d<1,'Independent transform missing');
   check(node(fps).querySelector('[data-fps-ink] pattern image')&&node(fps).querySelector('[data-fps-ink] g[stroke]'),'Gradient or outline lost');
   await click('Apply layout');let saved=get(window.applied.root,fps);
   check(saved.textSize?.width===120&&saved.textSize.height===8&&saved.freeX===25&&saved.freeY===20,'Deformed FPS did not persist at same location');
   await click('Lock proportions');await adjust('Width (px)',240);
   check(near(box(fps).w,240)&&near(box(fps).h,16),'Lock did not preserve deformed aspect ratio');
   await click('Apply layout');saved=get(window.applied.root,fps);check(saved.textSize.width===240&&saved.textSize.height===16,'Locked dimensions not persisted');
   // Same lock switch is used by the Y Scale shortcut and the precise controls.
   await click('Y Scale');check(q('button[aria-label="Lock proportions"]').getAttribute('aria-pressed')==='true','Y Scale did not share Lock proportions');
   await click('Cancel');
   await click('Lock proportions');await choose(text);
   check(buttons().filter(b=>b.getAttribute('aria-label')==='Width (px) exact value').length===1,'Duplicate custom text width control');
   await adjust('Width (px)',380);await adjust('Height (px)',10);
   check(near(box(text).w,380)&&near(box(text).h,10),'Custom text size did not update');
   check(transform(text).a>=1.99&&transform(text).d<.4,'Custom text was reflowed rather than deformed');
   check(node(text).querySelector('[data-custom-text]').textContent==='Deform me'&&node(text).querySelector('[data-text-outline]'),'Text content/outline changed');
   await click('Apply layout');saved=get(window.applied.root,text);
   check(saved.textSize.width===380&&saved.textSize.height===10&&saved.width===190&&saved.height===32&&saved.customText.size===24,'Custom text source canvas was modified');
   // Existing direct Scale handle also uses independent factors.
   await choose(label);
   const view=q('.cm-preview');let captured=false;view.setPointerCapture=()=>{captured=true};view.releasePointerCapture=()=>{captured=false};view.hasPointerCapture=()=>captured;
   const scale=q('[data-resize-handle="se"]'),hr=scale.getBoundingClientRect(),initial=node(label).getBoundingClientRect(),px=hr.left+hr.width/2,py=hr.top+hr.height/2;
   const drag=(target,type,x,y)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:7,isPrimary:true,button:0,clientX:x,clientY:y}));
   q('button[aria-label="Toggle snap"]').click();await settle();
   drag(scale,'pointerdown',px,py);drag(view,'pointermove',px+initial.width,py-initial.height*.5);await settle();drag(view,'pointerup',px+initial.width,py-initial.height*.5);await settle();
   const labelInk=node(label).querySelector('[data-text-size-ink]');check(labelInk,'Canvas handle did not deform text');check(transform(label).a>1.5&&transform(label).d<.9,'Canvas label axis scaling wrong');
   await click('Apply layout');check(get(window.applied.root,label).textSize,'Canvas deformation not persisted');
   document.body.dataset.result='PASS text width/height precise controls, shared Lock proportions, actual FPS and custom glyph deformation, canvas independent drag, save and position';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-text-deform-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=45000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:90000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Text deformation editor browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
