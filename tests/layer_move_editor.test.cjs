const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const fps=metric('fps.value',{freeX:4,freeY:8}),ms=metric('fps.ms',{freeX:50,freeY:10});
const nested=group('Nested',[ms],{free:true,freeX:80,freeY:12});
const performance=group('Performance',[fps,nested],{free:true,freeX:30,freeY:20});
const front=metric('graph',{width:100,height:32,freeX:60,freeY:20}),back=metric('battery.value',{freeX:12,freeY:30});
window.ids={fps:fps.id,ms:ms.id,nested:nested.id,performance:performance.id,front:front.id,back:back.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[back,performance,front],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} topSafeInset={56} settings={defaults} onApply={doc=>window.applied=doc}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const q=s=>document.querySelector(s),settle=()=>new Promise(r=>setTimeout(r,80)),check=(v,m)=>{if(!v)throw Error(m)};
  const button=label=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label||b.getAttribute('aria-label')===label);
  const click=async label=>{const el=button(label);check(el&&!el.disabled,'Missing '+label);el.click();await settle()};
  const row=id=>q('[data-layer-id="'+id+'"]')?.closest('.cm-row');
  const layer=id=>q('[data-layer-id="'+id+'"]');
  const game=(target,type,button,is_repeat=false)=>{const e=new CustomEvent('decky-'+type,{bubbles:true,cancelable:true,detail:{button,source:0,is_repeat}});target.dispatchEvent(e);return e.defaultPrevented};
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  const order=()=>[...document.querySelectorAll('.cm-list > .cm-layer-branch > .cm-row [data-layer-id]')].map(e=>e.dataset.layerId).join(',');
  const moveX=()=>q('.cm-free-coords')?.textContent;
  try{
   await document.fonts.ready;await settle();
   const {fps,ms,nested,performance,front,back}=window.ids;
   check(order()===[front,performance,back].join(','),'Root ordering/interleaving incorrect');
   check(row(performance).dataset.kind==='group'&&row(front).dataset.kind==='metric','Group row type missing');
   check(row(performance).querySelector('svg[data-group-icon]')?.querySelector('path[d^="M22 19a2 2"]')&&!row(front).querySelector('svg[data-group-icon]'),'Folder outline should identify groups only');
   check(row(performance).textContent.includes('2 items'),'Group child count absent');
   check(getComputedStyle(row(performance)).backgroundColor!==getComputedStyle(row(front)).backgroundColor,'Group tint not distinct');
   check(!layer(fps)&&!layer(nested),'Group was not collapsed');
   await click('Expand Performance');check(layer(fps)&&layer(nested),'Expand failed');
   check(getComputedStyle(row(fps)).paddingLeft!==getComputedStyle(row(performance)).paddingLeft,'Children not indented');
   check(getComputedStyle(row(fps).closest('.cm-layer-children'),'::before').width==='1px','Tree connector missing');
   await click('Expand Nested');check(layer(ms),'Nested expand failed');
   await click('Collapse Performance');check(!layer(ms)&&!layer(fps),'Collapse failed');
   await click('Expand Performance');check(layer(ms),'Nested expansion state lost');
   // Exercise actual Decky callback contract via native custom events, not keyboard emulation.
   layer(performance).focus();check(game(layer(performance),'options',4),'Y not consumed');await settle();
   check(row(performance).dataset.moving==='true','Y did not enter move');
   for(let i=0;i<5;i++){check(game(layer(performance),'button-down',12,i>0),'Right press not consumed');check(game(layer(performance),'direction',12,i>0),'Navigation event not suppressed')}
   check(game(q('.cm-preview-head'),'button-down',9),'D-pad ignored when focus outside moving row');await settle();
   check(moveX().includes('X 35 · Y 19'),'Position/focus/repeat incorrect: '+moveX());
   check(game(layer(performance),'secondary',3),'X toggle not handled');await settle();
   check(moveX().includes('Front'),'Layer mode missing');
   check(game(layer(performance),'button-down',9),'Front not consumed');await settle();
   check(order()===[performance,front,back].join(','),'Layer front ordering wrong');
   check(game(layer(performance),'options',4),'Y confirm not consumed');await settle();
   await click('Apply layout');
   check(get(window.applied.root,performance).freeX===35&&get(window.applied.root,performance).freeY===19,'Position did not persist');
   check(window.applied.root.children.map(n=>n.id).join(',')===[back,front,performance].join(','),'Layer ordering did not persist');
   layer(performance).focus();game(layer(performance),'options',4);await settle();
   game(layer(performance),'button-down',11);game(layer(performance),'secondary',3);await settle();
   game(layer(performance),'button-down',10);await settle();check(order()===[front,performance,back].join(','),'Layer backward wrong');
   game(layer(performance),'cancel',2);await settle();check(order()===[performance,front,back].join(','),'Cancel changed order');
   await click('Apply layout');check(get(window.applied.root,performance).freeX===35,'Cancel changed position');
   const groupName=layer(performance);const expandedBefore=q('[aria-label="Collapse Performance"]')?.getAttribute('aria-expanded');
   groupName.click();await settle();
   check(q('.cm-tab[aria-pressed=true]').textContent==='Elements','Group name must stay in Layers');
   check(row(performance).dataset.selected==='true','Group name did not select canvas group');
   check(q('[aria-label="Collapse Performance"]')?.getAttribute('aria-expanded')===expandedBefore,'Group name changed expansion');
   await click('Collapse Performance');check(row(performance).dataset.selected==='true'&&!layer(fps),'Arrow must collapse without changing selection');
   await click('Edit');check(q('.cm-section-head').textContent.includes('Performance'),'Group edit navigation failed');
   document.body.dataset.result='PASS layer tree, tint, nested expansion, Decky D-pad position and layer reordering, repeat, cancellation';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-layer-move-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
 const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
 const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--window-size=1280,800','--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
 const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Layer editor browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
