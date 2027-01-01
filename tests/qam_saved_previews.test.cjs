// Test the real plugin QAM entrypoint, not the editor or a standalone preview.
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require('esbuild');
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import pkg from './package.json';
import plugin from './src/index';
import {defaults} from './src/controller';
import {group,metric} from './src/modular/model';
import {styleSnapshotFrom} from './src/style-presets';
import {initialData} from './src/modular/Hud';
// Stress the real QAM crop/adaptive measurement with a three-digit sample.
initialData.fps=144;
const doc=(nodes,extra={})=>({schema:'claw-modular-layout',version:1,anchor:'bottom-right',x:200,y:40,root:group('HUD',nodes,extra)});
const fps=metric('fps.value',{id:'saved-fps',color:'#F02933',scale:200});
const gpu=metric('icon.gpu',{id:'saved-icon',width:60,height:30,color:'#33D7CE',iconRotation:90,iconFlipX:true,freeX:-15,freeY:-15});
const ram=metric('ram.value',{id:'saved-ram',freeX:32,freeY:90,color:'#DDDDFF'});
const wideFps=metric('fps.value',{id:'wide-fps',freeX:-15,freeY:90,scale:200});
const snapshot=(layout,extra={})=>styleSnapshotFrom({...defaults,modular_enabled:true,modular_layout:layout,...extra});
const slot1=snapshot(doc([fps]),{fontsize:30,colors:{...defaults.colors,fps_value:'F02933'}});
const skew=group('Angled',[metric('cpu.label',{id:'saved-cpu'})],{background:'#666666',backgroundSkew:20,opacity:45,freeX:15,freeY:40,axis:'column',paddingX:8,paddingY:16});
const slot2=snapshot(doc([gpu,wideFps,ram,skew],{free:true,axis:'column'}),{fontsize:22});
const legacy={...Object.fromEntries(defaults.order.map(name=>[name,false])),time:true,modular_enabled:false,modular_layout:null,hud_orientation:'vertical'};
const slot3=styleSnapshotFrom({...defaults,...legacy});
const slot4={...slot1,modular_layout:{schema:'claw-modular-layout',version:1,anchor:'bad'}};
const settings={...defaults,enabled:false,active_style:'1',modular_enabled:true,modular_layout:doc([metric('fps.value',{id:'current-fps',color:'#00FF00'})]),style_presets:{1:slot1,2:slot2,3:slot3,4:slot4},style_names:{1:'Horizontal',2:'Vertical',3:'Legacy',4:'Corrupt'}};
const stored=JSON.stringify(settings);
window.calls=[];
window.stored=()=>stored;
window.rpc=async(name,...args)=>{
 window.calls.push([name,...args]);
 if(name==='get_settings')return structuredClone(settings);
 if(name==='get_info')return {config_readable:true,layout_spacing_supported:true};
 if(name==='get_modular_info')return {home:'/home'};
 if(name==='get_installed_version')return {version:pkg.version};
 if(name==='get_restart_offer')return {pending:false};
 return {ok:true};
};
const p=plugin();window.plugin=p;
createRoot(document.getElementById('root')).render(<>{p.titleView}{p.content}</>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock-decky',setup(b){
 b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?
 `export * from './devlab/decky-ui'; export const Router={},Navigation={},findSP=()=>undefined,findModuleChild=()=>undefined; export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label,description})=><div>{label}{description}</div>,PanelSection=({children})=><div>{children}</div>,PanelSectionRow=({children})=><div>{children}</div>;`:
 `export const callable=(name)=>(...args)=>window.rpc(name,...args);export const definePlugin=f=>f,routerHook={addGlobalComponent(){},addRoute(){},removeGlobalComponent(){},removeRoute(){}};export const openFilePicker=()=>{},FileSelectionType={};`,loader:'tsx',resolveDir:process.cwd()}))
 }}]});
 const probe=async()=>{
  const wait=()=>new Promise(r=>setTimeout(r,80)),q=(s,root=document)=>root.querySelector(s),all=(s,root=document)=>[...root.querySelectorAll(s)];
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const click=async(el)=>{check(el&&!el.disabled,'missing/disabled button');el.click();await wait()};
  const section=()=>q('[data-section="colors"]'),cards=()=>all('.claw-preset-card',section());
  const savedCalls=()=>window.calls.filter(([name])=>name.includes('save_settings')||name.includes('save_style_settings'));
  const checkGeometry=async()=>{
    for(let i=0;i<60&&!cards().slice(0,3).every(c=>q('.cm-saved-preview-stage',c)?.style.visibility==='visible');i++)await wait();
    check(cards().length===4,'Missing saved cards');
    for(const card of cards().slice(0,3)){
      const viewport=q('.cm-saved-preview',card),stage=q('.cm-saved-preview-stage',card);
      check(stage?.style.visibility==='visible','Preview never measured');
      const box=viewport.getBoundingClientRect();
      check(box.height>=64&&box.height<=128.1&&box.width>120,'Invalid compact preview size');
      check(getComputedStyle(viewport).pointerEvents==='none','Preview became focus/touch target');
      const nodes=all('.hud-node[data-node-id], .hud-node[data-node-id] > [data-group-background]',stage).filter(e=>e.getBoundingClientRect().width>0);
      check(nodes.length,'Preview has no actual reading geometry');
      for(const node of nodes){
        const b=node.getBoundingClientRect();
        check(b.left>=box.left-1&&b.right<=box.right+1&&b.top>=box.top-1&&b.bottom<=box.bottom+1,'Preview overflow '+node.dataset.nodeId+' '+JSON.stringify([b.x,b.y,b.width,b.height,box.x,box.y,box.width,box.height]));
      }
      check(all('button,[tabindex="0"]',viewport).length===0,'Preview added focusable elements');
      check(all('button',card).every(b=>b.getBoundingClientRect().height>=44),'Touch target is too small');
    }
  };
  try{
   for(let i=0;i<60&&(!q('.cm-open:not(:disabled)')||(!q('#root > div svg[aria-label="BetterOverlay"]')||!q('#root > div')?.textContent.includes('v0.4.35')));i++)await wait();
   check(window.plugin.name==='BetterOverlay','Decky identity changed');
   check(q('#root > div svg[aria-label="BetterOverlay"]')&&q('#root > div')?.textContent.includes('v0.4.35'),'Missing visible BetterOverlay header or installed version');
   const checkBrand=()=>{const logo=q('#root > div svg[aria-label="BetterOverlay"]'),version=q('#root > div small'),l=logo.getBoundingClientRect(),v=version.getBoundingClientRect();check(logo.getAttribute('viewBox')==='0 0 2000 300'&&logo.querySelectorAll('path').length===3&&logo.querySelector('path:last-child').getAttribute('fill')==='#ffffff','Wrong 03C wordmark geometry or fill');check(l.width>=120&&l.height>=18&&l.right<=v.left+1&&v.right<=q('#root').getBoundingClientRect().right+1,'03C wordmark clipped or overlapping version')};
   checkBrand();

   const tab=(label)=>all('.bo-tab').find(b=>b.textContent===label);
   check(all('.bo-tab').map(b=>b.textContent).join('|')==='Overlay|My overlays|Setup','Missing QAM tabs');
   check(tab('Overlay').getAttribute('aria-pressed')==='true','Overlay not selected by default');
   check(q('.cm-thumb')&&q('.bo-recent-card')&&q('[data-section="layout"]')&&q('[data-section="renderer"]'),'Missing overlay controls');
   check(all('.bo-recent-load').length===2,'Missing two alternate saved previews');
   check(!q('[data-section="activation"]')&&!section(),'Setup / library not separated from Overlay');
   const checkTabGeometry=()=>{
      const root=q('#root').getBoundingClientRect();
      for(const b of all('.bo-tab,.cm-open,.cm-power,.bo-recent-load,.cm-current button,.claw-accordion-header button')){
        const box=b.getBoundingClientRect();
        check(box.height>=44&&box.left>=root.left-1&&box.right<=root.right+1,'QAM target overflow/too small: '+b.textContent);
      }
   };
   checkTabGeometry();
   await click(q('[data-section="renderer"] button'));
   check(all('.bo-renderer-options button').length===2,'Native/advanced renderer controls lost');
   await click(q('[data-section="renderer"] button'));
   await click(q('[aria-label="Overlay actions"]'));
   check(q('.cm-actions')?.textContent.includes('Import JSON')&&q('.cm-actions')?.textContent.includes('Previous design'),'Overlay actions lost');
   await click(q('[aria-label="Overlay actions"]'));
   await click(tab('Setup'));
   check(q('[data-section="activation"]')&&q('[data-section="advanced"]'),'Setup controls missing');
   check(!q('.cm-open')&&!q('.bo-recent-card'),'Overlay still mounted in Setup tab');
   checkTabGeometry();
   await click(q('[data-section="activation"] .claw-accordion-header button'));
   check(q('[data-section="activation"]').textContent.includes('Copy launch command'),'Activation lost');
   await click(q('[data-section="advanced"] .claw-accordion-header button'));
   check(q('[data-section="advanced"]').textContent.includes('Updates')&&q('[data-section="advanced"]').textContent.includes('Generated Frames')&&q('[data-section="advanced"]').textContent.includes('Diagnostics'),'Advanced controls lost');
   await click(tab('My overlays'));
   check(section(),'Missing My overlays QAM section (real src/index.tsx)');
   check(!q('[data-section="activation"]'),'Setup remains mounted in library');

   await document.fonts.ready;await wait();await checkGeometry();
   check(q('.claw-preset-preview-note',section()).textContent==='Previews use sample readings.','No sample disclosure');
   check(q('.claw-preset-heading',cards()[0]).getAttribute('aria-expanded')==='true','Loaded slot expansion changed');
   check(q('.claw-preset-heading',cards()[1]).getAttribute('aria-expanded')==='false','Collapsed slot should stay collapsed');
   check(q('[data-node-id="saved-fps"]',cards()[0]).style.color==='rgb(240, 41, 51)','Preview used the current overlay instead of saved style');
   const icon=q('[data-metric-icon="icon.gpu"]',cards()[1]);
   check(icon?.getAttribute('stroke')==='#33D7CE'&&icon.querySelector('g').getAttribute('transform').includes('rotate(90) scale(-1 1)'),'Saved icon orientation/color incorrect');
   const three=q('[data-node-id="wide-fps"]',cards()[1]),neighbour=q('[data-node-id="saved-ram"]',cards()[1]);
   check(q('[aria-label="144 FPS"]',three),'Three-digit FPS not rendered');
   check(three.style.marginLeft==='-15px'&&Number.parseFloat(neighbour.style.marginLeft)>32,'Adaptive free neighbour did not move without changing negative origin');
   check(three.getBoundingClientRect().right<=neighbour.getBoundingClientRect().left+1,'Three-digit FPS overlaps neighbour');
   check(q('[data-group-background]',cards()[1]).style.background.includes('0.45'),'Saved opacity not preserved');
   check(q('.cm-saved-preview',cards()[2]).textContent.includes('22:15')&&!q('.cm-saved-preview',cards()[2]).textContent.includes('CPU'),'Legacy slot did not use saved metric choices');
   check(q('.cm-saved-preview',cards()[3]).textContent==='Preview unavailable','Malformed slot did not keep nonfatal fallback');
   check(!savedCalls().length,'Rendering thumbnails wrote settings');
   const originalRpc=window.calls.length;
   await click(q('.claw-preset-heading',cards()[1]));
   check(!q('.claw-preset-actions',cards()[0])&&q('.claw-preset-actions',cards()[1]),'Existing one-open action accordion changed');
   check(all('.cm-saved-preview',section()).length===4,'Collapsed cards lost previews');
   await click(q('.claw-preset-heading',cards()[1]));
   check(window.calls.slice(originalRpc).every(([name])=>name==='set_tdp_game_context'||name==='report_current_framegen_game'||name==='get_restart_offer'),'Expanding/collapsing previews requested telemetry or changed state');
   document.getElementById('root').style.width='256px';await wait();await checkGeometry();checkBrand();
   checkTabGeometry();
   await click(q('.claw-preset-heading',cards()[1]));
   await click(q('.claw-preset-actions button',cards()[1]));
   for(let i=0;i<60&&!savedCalls().length;i++)await wait();
   const sent=savedCalls().at(-1)?.[1];
   check(sent?.active_style==='2'&&sent.modular_layout.root.children[0].id==='saved-icon','Load action changed');
   check(sent.style_presets[1].modular_layout.root.children[0].id==='saved-fps','Load action mutated another slot');
   check(q('[data-loaded="true"] .claw-preset-heading-name',section())?.textContent==='Vertical','Loaded status did not change');
   await click(tab('Overlay'));
   checkTabGeometry();
   check(q('.cm-current strong').textContent.includes('Vertical'),'Active name not updated after library load');
   const recent=all('.bo-recent-load').find(b=>b.getAttribute('aria-label')==='Load Horizontal');
   const writesBefore=savedCalls().length;
   await click(recent);
   for(let i=0;i<60&&savedCalls().length===writesBefore;i++)await wait();
   check(savedCalls().length===writesBefore+1,'Quick load did not use exactly one settings write');
   check(savedCalls().at(-1)?.[1]?.active_style==='1'&&savedCalls().at(-1)?.[1]?.modular_layout.root.children[0].id==='saved-fps','Quick load did not use original saved layout path');
   check(savedCalls().at(-1)?.[1]?.style_presets[2].modular_layout.root.children[0].id==='saved-icon','Quick load mutated another slot');
   check(q('.cm-current strong').textContent.includes('Horizontal'),'Active name not updated after quick load');
   const art=all('.bo-recent-card').find(c=>q('.bo-recent-load',c).getAttribute('aria-label')==='Load Vertical')?.querySelector('.bo-recent-art');
   const artWrites=savedCalls().length;
   const artRect=art?.getBoundingClientRect();
   const artTarget=document.elementFromPoint(artRect.left+artRect.width/2,artRect.top+artRect.height/2);
   check(artTarget?.classList.contains('bo-recent-load'),'Artwork was not covered by the native button hit area');
   await click(artTarget);
   for(let i=0;i<60&&savedCalls().length===artWrites;i++)await wait();
   check(savedCalls().length===artWrites+1&&savedCalls().at(-1)?.[1]?.active_style==='2','Touching artwork did not call same load action once');
   document.body.dataset.result='PASS actual QAM entrypoint: BetterOverlay tabs/identity, renderer/actions/setup, safe quick load, saved previews, collapsed & expanded slots, legacy/fallback, per-style styling, no extra RPCs, 320/256px widths, original Load action';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
  finally{window.plugin?.onDismount();document.getElementById('root').remove();}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-qam-')),html=path.join(dir,'qam.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}#root{width:320px;max-width:100%}button{color:inherit}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const output=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=30000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:40000000,timeout:65000,stdio:['ignore','pipe','pipe']});
  const result=output.match(/data-result="([^"]+)"/)?.[1];
  assert.ok(result?.startsWith('PASS'),result||'QAM test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
