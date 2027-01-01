const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const first=metric('graph',{id:'first',name:'First graph',freeX:-15,freeY:25,width:80,height:30});
const kept=metric('custom.shape',{id:'kept',name:'Kept shape',freeX:105,freeY:20,width:30,height:30});
const inner=group('Inner',[first,kept],{id:'inner',free:true,freeX:30,freeY:20,paddingLeft:11,paddingTop:4});
const left=group('Left',[inner],{id:'left',free:true,freeX:30,freeY:20,paddingLeft:10,paddingTop:5});
const center=metric('fps.value',{id:'center',name:'Middle FPS',freeX:360,freeY:230});
const last=metric('indicator.cpu.load',{id:'last',name:'Last indicator',freeX:20,freeY:40,width:96,height:16});
const icon=metric('icon.cpu',{id:'icon',name:'CPU icon',freeX:80,freeY:10,width:22,height:22});
const right=group('Right',[last,icon],{id:'right',free:true,freeX:600,freeY:420,paddingLeft:8,paddingTop:6});
const edge=metric('custom.shape',{id:'edge',name:'Outer shape',freeX:100,freeY:30,width:40,height:30});
const edgeKept=metric('custom.shape',{id:'edge-kept',name:'Edge neighbor',freeX:0,freeY:0,width:20,height:20});
const outer=group('Outer',[edgeKept,edge],{id:'outer',free:true,freeX:800,freeY:150,paddingRight:60});
const react=createRoot(document.getElementById('root'));
window.resetFixture=anchor=>{
 const doc={schema:'claw-modular-layout',version:1,anchor,x:100,y:15,root:group('Overlay',[left,center,right,outer],{id:'root',free:true})};
 react.render(<Builder key={anchor} initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
};
window.resetFixture('top-left');
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,80)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const button=text=>buttons().find(b=>b.textContent.trim()===text||b.getAttribute('aria-label')===text);
  const click=async text=>{const el=button(text);check(el&&!el.disabled,'Missing button: '+text);el.click();await settle();};
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  const node=id=>q('.claw-builder-stage [data-node-id="'+id+'"]');
  const bounds=id=>{const hud=q('.claw-builder-stage .modular-hud'),box=node(id).getBoundingClientRect(),origin=q('.claw-builder-game-screen').getBoundingClientRect(),zoom=new DOMMatrix(getComputedStyle(hud.parentElement).transform).a;return {x:(box.x-origin.x)/zoom,y:(box.y-origin.y)/zoom,width:box.width/zoom,height:box.height/zoom}};
  const same=(a,b)=>Object.keys(a).every(k=>Math.abs(a[k]-b[k])<=1.1);
  const choose=async(id)=>{const el=q('[data-layer-id="'+id+'"]');check(el,'Missing layer '+id);el.click();await settle();};
  const expand=async name=>{if(button('Expand '+name))await click('Expand '+name);};
  const select=async name=>click('Select element '+name);
  const option=async(label,name)=>{await click(label);const item=[...document.querySelectorAll('[role=menuitem]')].find(e=>e.textContent.trim()===name);check(item,'Missing option '+name);item.click();await settle();};
  const size=()=>{const fields=q('.cm-fields');for(const name of ['Width (px)','Height (px)'])check(fields.querySelectorAll('[aria-label="'+name+' exact value"]').length===1,'Missing or duplicate '+name);check(button('Lock proportions'),'No proportion lock');for(const old of ['Graph width','Graph height','Indicator width','Indicator height','Icon size'])check(!fields.textContent.includes(old),'Duplicate '+old);};
  const readAll=()=>Object.fromEntries(['first','center','last','icon','kept','edge','edge-kept'].map(id=>[id,bounds(id)]));
  const assertUnchanged=(before,except=[])=>{const after=readAll();for(const id in before)if(!except.includes(id))check(same(before[id],after[id]),'Unexpected movement '+id+' '+JSON.stringify([before[id],after[id]]));};
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();await settle();
   check(node('center').textContent.includes('120'),'Three-digit simulated FPS absent');
   await expand('Left');await expand('Inner');await choose('first');size();
   await click('Style');check(button('Line thickness (px) exact value'),'Graph thickness missing');
   await click('Size & position');await click('Data');
   const original=readAll();await click('Apply layout');const initial=structuredClone(window.applied);
   await option('Move to group','Overlay / Right');
   check(node('right').contains(node('first')),'Single reading was not reparented');
   assertUnchanged(original);await click('Apply layout');
   check(get(window.applied.root,'first').freeX<0,'Negative destination coordinate lost');
   await click('Undo');check(node('inner').contains(node('first')),'Single move undo did not restore parent');assertUnchanged(original);
   await click('Apply layout');check(JSON.stringify(window.applied)===JSON.stringify(initial),'Single move undo changed model');
   // Single selection alignment uses the same inspector and parent content bounds.
   await click('Size & position');await click('Align');
   check(!button('Distribute horizontally'),'Spacing controls shown for one item');
   check(q('.cm-align-fields').textContent.includes('Align to Inner'),'Wrong alignment reference');
   await click('Align Left');check(Math.abs(bounds('first').x-bounds('inner').x-11)<=1.1,'Single left alignment failed');
   await click('Align Top');check(Math.abs(bounds('first').y-bounds('inner').y-4)<=1.1,'Single top alignment failed');
   await click('Done');await click('Undo');await click('Undo');assertUnchanged(original);
   await click('Elements');await expand('Right');await choose('last');await click('Size & position');size();
   await click('Elements');await choose('icon');await click('Size & position');size();
   // At high zoom a selected layer may be outside the visible viewport.
   // The inspector still edits its dimensions, but no phantom handles appear.
   for(let i=0;i<10;i++)await click('Zoom in');
   const stage=q('.claw-builder-stage');stage.scrollLeft=0;stage.scrollTop=0;stage.dispatchEvent(new Event('scroll'));await settle();
   check(node('icon').getBoundingClientRect().left>stage.getBoundingClientRect().right||node('icon').getBoundingClientRect().top>stage.getBoundingClientRect().bottom,'Off-screen fixture not realized');
   size();check(!q('[data-resize-handle]'),'Offscreen resize handle leaked');await click('Fit to view');
   // Distribute actual metric siblings and nested metrics across groups. Fixed
   // endpoint nodes and perpendicular coordinates must not move.
   await click('Elements');await expand('Left');await expand('Inner');await expand('Right');
   await select('First graph');await select('Middle FPS');await select('Last indicator');await click('Align');
   for(const [axis,label,dim] of [['x','horizontally','width'],['y','vertically','height']]){
    const before=readAll();await click('Distribute '+label);
    check(!q('.cm-align-fields [role=alert]'),'Distribution rejected: '+q('.cm-align-fields [role=alert]')?.textContent);
    const a=bounds('first'),b=bounds('center'),c=bounds('last');
    check(Math.abs(b[axis]-a[axis]-a[dim]-(c[axis]-b[axis]-b[dim]))<=1.1,'Cross-parent true gap failed '+axis);
    assertUnchanged(before,['center']);check(Math.abs(b[axis==='x'?'y':'x']-before.center[axis==='x'?'y':'x'])<1.1,'Perpendicular coordinate changed');
    await click('Undo');assertUnchanged(before);
   }
   await click('Done');await click('Clear');
   // Exercise actual root remeasurement on a right anchor. Moving the far
   // shape into Overlay changes the rightmost group's padding contribution.
   window.resetFixture('top-right');await settle();await settle();
   await expand('Outer');await choose('edge');await click('Data');
   const before=readAll();await click('Apply layout');const old=structuredClone(window.applied);
   await option('Move to group','Overlay');await settle();await click('Apply layout');
   check(get(window.applied.root,'root').children.some(n=>n.id==='edge'),'Root move did not commit');
   check(window.applied.x!==old.x,'Right-anchor correction missing');
   check(window.applied.anchor===old.anchor,'Root anchor changed');
   assertUnchanged(before);await click('Undo');assertUnchanged(before);
   document.body.dataset.result='PASS simulated 120 FPS, unique dimensions, locked proportions, single reparent world coordinates, single parent alignment, cross-parent distribution and right-anchor preservation with Undo';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bo-editor35-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_GEOMETRY_FIXTURE){fs.copyFileSync(html,process.env.CLAW_GEOMETRY_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size='+(process.env.CLAW_GEOMETRY_VIEWPORT||'1280,800'),'--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Geometry browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
