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
const fps=metric('battery.value',{freeX:25,freeY:20,fillGradient:grad,textOutline:outline}),label=metric('gpu.label',{freeX:250,freeY:20}),text=metric('custom.text',{freeX:25,freeY:170,width:190,height:32,fillGradient:grad,textOutline:outline,customText:{content:'Deform me',size:24,spacing:0,alignment:'left',opacity:90}});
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
   const width=()=>node(fps).getBoundingClientRect().width;
   const near=(a,b)=>Math.abs(a-b)<.2;
   await node(fps).click();await settle();
   await click('Style');
   const original=width();
   await change('Text width','Fit to content');
   check(width()<original-2,'Fit did not shrink preview');
   await change('Text alignment','Right');
   await click('Apply layout');
   let saved=get(window.applied.root,fps);
   check(saved.textWidthMode==='fit'&&saved.textAlignment==='right','Text settings lost on apply');
   check(saved.freeX===25&&saved.freeY===20,'Text fit changed authored position');
   await change('Text alignment','Center');
   await click('Apply layout');
   check(get(window.applied.root,fps).textAlignment==='center','Center not saved');
   await change('Text alignment','Left');
   await click('Apply layout');
   check(get(window.applied.root,fps).textAlignment==='left','Left not saved');
   await change('Text alignment','Inherit');
   await change('Text width','Reserved');
   await click('Apply layout');
   saved=get(window.applied.root,fps);
   check(!saved.textWidthMode&&!saved.textAlignment&&near(width(),original),'Reset did not restore original geometry');
   node(text).click();await settle();await click('Style');
   check(!buttons().some(b=>b.getAttribute('aria-label')==='Text width'),'Custom text should use its existing separate controls');
   document.body.dataset.result='PASS actual editor: Fit/Reserved preview, Left/Center/Right/Inherit, apply and reset, original authored coordinates, custom text unchanged';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-text-width-editor-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=45000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:90000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Text width editor browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100})}
})().catch(err=>{console.error(err);process.exit(1)});
