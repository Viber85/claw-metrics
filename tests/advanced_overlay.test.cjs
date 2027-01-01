const assert=require('node:assert/strict'),{build}=require('esbuild'),{JSDOM}=require('jsdom');
(async()=>{
 const bundle=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {AdvancedOverlay} from './src/modular/AdvancedOverlay';
import {defaults} from './src/controller';
import {group,metric,graphRecommended} from './src/modular/model';
window.settings={...defaults,font_family:'sciencegothic',font_italic:true,renderer_mode:'advanced',modular_enabled:true,modular_layout:{schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:12,paddingX:4,paddingY:3,root:group('HUD',[metric('fps.value',{scale:300}),metric('gpu.temp'),metric('icon.cpu',{width:36,height:36,color:'#ABCDEF'}),metric('ram.value'),metric('graph',{graphPresentation:{...graphRecommended(),axis:'fixed',maxMs:17,target:true}}),metric('graph.framegen',{graphPresentation:{...graphRecommended(),style:'bars',axis:'fixed',maxMs:40,maxFps:120,target:true}}),metric('fps.game',{id:'fg-test-game',textWidthMode:'fit'}),metric('fps.generated',{id:'fg-test-generated',textWidthMode:'fit'}),metric('fps.output',{id:'fg-test-output',textWidthMode:'fit'}),metric('indicator.fps.value',{color:'#123456',indicator:{shape:'ring',min:0,max:100,thickness:8,rounded:true,fillOpacity:100,trackOpacity:80,trackColor:'#50545C',thresholds:[{value:50,color:'#00FF00'}]}}),metric('indicator.gpu.load'),metric('indicator.fps.ms',{width:128,height:16,indicator:{shape:'segmented',min:0,max:50,thickness:8,rounded:true,fillOpacity:100,trackOpacity:80,trackColor:'#50545C',thresholds:[],segmentCount:12,segmentGap:3}}),metric('indicator.gpu.temp',{width:72,height:72,indicator:{shape:'radial-segments',min:0,max:100,thickness:8,rounded:false,fillOpacity:100,trackOpacity:80,trackColor:'#50545C',thresholds:[{value:60,color:'#FFAA00'}],segmentCount:16,segmentGap:2}})])}};
window.active=true;window.fgMode='measured';window.calls=[];window.requests=[];
window.SteamUIStore={WindowStore:{GamepadUIMainWindowInstance:{m_locationPathname:'/apprunning',BrowserWindow:window,CompositionStateStore:{
 AddMinimumCompositionStateRequest:(...x)=>window.requests.push(['add',...x]),
 RemoveMinimumCompositionStateRequest:(...x)=>window.requests.push(['remove',...x])
}}}};
const root=createRoot(document.getElementById('root'));root.render(<AdvancedOverlay/>);window.unmount=()=>root.unmount();
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){
 b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},a=>({loader:'tsx',resolveDir:process.cwd(),contents:a.path==='@decky/ui'?`
export * from './devlab/decky-ui';export const Router={MainRunningApp:{appid:123}};
export const findSP=()=>window,findModuleChild=()=>null;
export const ButtonItem=({children})=><button>{children}</button>,Field=({label})=><span>{label}</span>,PanelSectionRow=({children})=><div>{children}</div>,Navigation={};
`:`export const callable=(name)=>async(app,source,revision)=>{if(name!=='get_advanced_snapshot')return {};window.calls.push([app,source,revision]);const mode=window.fgMode;const data=mode==='measured'?{'fps.game':'GAME 45','fps.generated':'FG 45','fps.output':'OUT 90'}:mode==='queued'?{'fps.game':'GAME 40','fps.generated':'FG 40','fps.output':'OUT 80'}:mode==='estimated'?{'fps.game':'GAME ~30','fps.generated':'FG ~30','fps.output':'OUT 60'}:{};const graphs={graph:[16,19,18],...(mode==='measured'?{'graph.game':[3,4,5],'graph.output':[7,8,9],'graph.generated':[20,22,25],'graph.queued_fg':[41,43],'graph.estimated_fg':[55,60,65]}:mode==='queued'?{'graph.generated':[],'graph.queued_fg':[38,40,130],'graph.estimated_fg':[55,60,65]}:mode==='estimated'?{'graph.generated':[],'graph.estimated_fg':[28,30,31]}:{})};return window.active?{active:true,revision:'1',settings:window.settings,sample:{source:999,identity:'99-123',at:Date.now()/1000,readings:{'fps.value':'59','fps.ms':'16.9 ms','gpu.temp':'62°C',...data},graphs}}:{active:false}};`}))
 }}]});
 if(process.argv[2]){
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-advanced-browser-')),html=path.join(dir,'index.html');
  const probe=async()=>{
    try{
      const settle=()=>new Promise(r=>setTimeout(r,80));
      for(let i=0;i<80&&!document.querySelector('#claw-metrics-advanced .modular-hud');i++)await settle();
      await document.fonts.ready;await settle();
      const host=document.querySelector('#claw-metrics-advanced'),fps=host.querySelector('[data-fps-ink]');
      if(fps.getAttribute('aria-label')!=='59 FPS')throw Error('Missing live FPS');
      const fontFamily=getComputedStyle(host.querySelector('.modular-hud')).fontFamily;
      if(!fontFamily.includes('ClawFont-sciencegothic-italic')||!document.fonts.check('400 24px ClawFont-sciencegothic-italic'))throw Error('Selected real font not loaded in Advanced overlay');

      const outputScale=Math.min(host.clientWidth/1920,host.clientHeight/1200);
      const box=fps.getBoundingClientRect();
      if(box.width<36*outputScale||box.height<24*outputScale)throw Error('300% vector glyph not visible');
      const icon=host.querySelector('[data-metric-icon="icon.cpu"]');
      if(!icon||Math.abs(icon.getBoundingClientRect().width-36*outputScale)>.03||icon.getAttribute('stroke')!=='#ABCDEF')throw Error('Live SVG icon missing or wrong size/color');
      const gauge=host.querySelector('[data-metric-indicator="indicator.fps.value"]'),unavailable=host.querySelector('[data-metric-indicator="indicator.gpu.load"]');
      if(!gauge||gauge.getAttribute('data-indicator-fraction')!=='0.59'||gauge.querySelector('[data-indicator-fill]').getAttribute('stroke')!=='#00FF00')throw Error('Live SVG indicator ignored actual reading or color threshold');
      if(!unavailable||unavailable.getAttribute('data-indicator-value')!=='unavailable'||unavailable.querySelector('[data-indicator-fill]')||!unavailable.querySelector('[data-indicator-unavailable]'))throw Error('Unavailable live data fabricated a fill');
      const bar=host.querySelector('[data-metric-indicator="indicator.fps.ms"]'),radial=host.querySelector('[data-metric-indicator="indicator.gpu.temp"]');
      if(!bar||bar.querySelectorAll('[data-indicator-segment]').length!==12||bar.querySelectorAll('[data-indicator-fill]').length!==4)throw Error('Live segmented bar did not use real frametime');
      if(!radial||radial.querySelectorAll('[data-indicator-segment]').length!==16||radial.querySelectorAll('[data-indicator-fill]').length!==10||radial.querySelector('[data-indicator-fill]').getAttribute('stroke')!=='#FFAA00')throw Error('Live radial indicator incorrect');
      const liveGraph=host.querySelector('[aria-label="Live frametime graph"]');
      if(!liveGraph||liveGraph.getAttribute('data-graph-range-ms')!=='17'||liveGraph.querySelector('[data-graph-line]').getAttribute('stroke-width')!=='1'||!liveGraph.querySelector('[data-graph-overflow="true"][data-graph-raw-peak-ms="19"]')||+liveGraph.querySelector('[data-graph-target-ms]').getAttribute('data-graph-target-ms')!==1000/60)throw Error('Live Advanced graph controls ignored real telemetry');
      const fgGraph=host.querySelector('[aria-label="Live generated-frame intervals"]');
      if(!fgGraph||fgGraph.getAttribute('data-graph-style')!=='bars'||fgGraph.querySelectorAll('[data-graph-series]').length!==1||fgGraph.querySelector('[data-graph-series=generated]').getAttribute('data-graph-sample-count')!=='3'||fgGraph.querySelectorAll('rect').length!==3)throw Error('Live Advanced FG graph is not generated-only');
      const reading=(key)=>host.querySelector('[data-node-id="fg-test-'+key+'"]').textContent;
      if(reading('game')!=='GAME 45'||reading('generated')!=='FG 45'||reading('output')!=='OUT 90')throw Error('FSR actual counters unavailable');
      window.fgMode='queued';
      for(let i=0;i<15&&!host.querySelector('[aria-label="SDK queued generated FPS history"]');i++)await settle();
      const queued=host.querySelector('[aria-label="SDK queued generated FPS history"]');
      if(!queued||queued.getAttribute('data-graph-range-fps')!=='120'||queued.hasAttribute('data-graph-range-ms')||queued.querySelectorAll('[data-graph-series]').length!==1||queued.querySelector('[data-graph-series=queued_fg]').getAttribute('data-graph-sample-count')!=='3'||queued.querySelector('[data-graph-target-fps]').getAttribute('data-graph-target-fps')!=='60'||queued.querySelector('[data-graph-target-ms]')||!queued.querySelector('[data-graph-overflow="true"][data-graph-raw-peak-fps="130"]')||queued.querySelector('[data-graph-raw-peak-ms]'))throw Error('SDK queued counts must render one FPS series with truthful controls');
      if(reading('game')!=='GAME 40'||reading('generated')!=='FG 40'||reading('output')!=='OUT 80')throw Error('SDK queued counters missing or marked as estimated');
      window.fgMode='estimated';
      for(let i=0;i<15&&!host.querySelector('[aria-label="Estimated generated FPS history"]');i++)await settle();
      const est=host.querySelector('[aria-label="Estimated generated FPS history"]');
      if(!est||est.textContent.includes('~ FG FPS')||est.getAttribute('data-graph-range-fps')!=='120'||est.hasAttribute('data-graph-range-ms')||est.querySelector('[data-graph-series=estimated_fg]').getAttribute('data-graph-sample-count')!=='3')throw Error('Estimated FG graph must switch to FPS units without visual legend');
      if(reading('game')!=='GAME ~30'||reading('generated')!=='FG ~30'||reading('output')!=='OUT 60')throw Error('Nominal estimates must retain explicit markers');
      window.fgMode='off';
      for(let i=0;i<15&&!host.querySelector('[aria-label="No frame data"]');i++)await settle();
      const empty=host.querySelector('[aria-label="No frame data"]');
      if(!empty||empty.querySelector('[data-graph-series]')||reading('game')!=='--'||reading('generated')!=='--'||reading('output')!=='--')throw Error('Missing FG telemetry fabricated live values');
      window.fgMode='measured';
      for(let i=0;i<15&&!host.querySelector('[aria-label="Live generated-frame intervals"]');i++)await settle();
      if(!host.querySelector('[aria-label="Live generated-frame intervals"]')||host.querySelector('[aria-label="Estimated generated FPS history"]'))throw Error('Measured FG graph did not take priority again');
      // Explicit authored template resolution and toggle apply through real
      // live React snapshot, and host resize is observed independently.
      const sourceLayout=window.settings.modular_layout;
      const check=async(w,h,factor)=>{
       Object.assign(host.style,{width:w+'px',height:h+'px'});
       // The Steam surface may throttle resize observer callbacks. Allow
       // a few telemetry frames to commit the new measured viewport, but
       // check the exact same geometry and report the observed dimensions.
       let detail='';
       for(let attempt=0;attempt<15;attempt++){
        await new Promise(r=>setTimeout(r,100));
        const root=host.querySelector('.modular-hud').getBoundingClientRect(),native=host.querySelector('[data-metric-icon="icon.cpu"]').getBoundingClientRect();
        const scale=+host.querySelector('[data-resolution-scale]').dataset.resolutionScale;
        detail=' actual viewport '+host.clientWidth+'x'+host.clientHeight+' scale '+scale+' icon '+native.width+' anchor '+root.x+','+root.y;
        if(Math.abs(scale-factor)<.001&&Math.abs(native.width-36*factor)<=.06&&Math.abs(root.x-10*factor)<=.06&&Math.abs(root.y-12*factor)<=.06)return;
       }
       throw Error('Incorrect scaled anchor/icon at '+w+'x'+h+' factor '+factor+detail);
      };
      await check(1280,800,2/3);
      await check(1920,1200,1);
      await check(1920,1080,.9);
      window.settings={...window.settings,modular_layout:{...sourceLayout,autoScale:true,referenceWidth:1280,referenceHeight:800}};
      await check(1280,800,1);
      await check(1920,1200,1.5);
      await check(1920,1080,1.35);
      window.settings={...window.settings,modular_layout:{...sourceLayout,autoScale:false}};
      await check(1280,800,1);
      if(sourceLayout.autoScale!==undefined||sourceLayout.referenceWidth!==undefined)throw Error('Runtime changed the saved authored layout');
      await new Promise(r=>setTimeout(r,550));
      if(!window.calls.some(x=>x[1]===999))throw Error('Lease not acknowledged');
      window.active=false;await new Promise(r=>setTimeout(r,650));
      if(document.querySelector('#claw-metrics-advanced')||window.requests.at(-1)[0]!=='remove')throw Error('Composition leaked');
      document.body.dataset.result='PASS '+Math.round(box.width)+'x'+Math.round(box.height)+' vector FPS; FSR intervals, XeSS queued rates, nominal estimates, no data';
    }catch(error){document.body.dataset.result='FAIL '+error.message}
  };
  fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#222;color:white}</style><div id="root"></div><script>'+bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
  if(process.argv[2]==='--emit'){console.log(html);return}
  try{
   const output=execFileSync(process.argv[2],['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--window-size=1280,800','--virtual-time-budget=20000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',timeout:60000,maxBuffer:10000000,stdio:['ignore','pipe','pipe']});
   const result=output.match(/data-result="([^"]+)"/)?.[1];
   assert.ok(result?.startsWith('PASS'),result||'Live browser geometry test did not finish');console.log(result);
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
  return;
 }
 const dom=new JSDOM('<div id="root"></div>',{runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;Object.assign(w,{structuredClone,TextEncoder,TextDecoder});w.eval(bundle.outputFiles[0].text);
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 try{
  for(let i=0;i<30&&!w.document.querySelector('#claw-metrics-advanced .modular-hud');i++)await wait(30);
  const host=w.document.querySelector('#claw-metrics-advanced');
  assert.ok(host);assert.equal(host.style.pointerEvents,'none');
  assert.equal(host.querySelector('[data-fps-ink]').getAttribute('aria-label'),'59 FPS');
  assert.match(host.textContent,/62/);assert.match(host.textContent,/--/);
  const liveGraph=host.querySelector('[aria-label="Live frametime graph"]');
  assert.ok(liveGraph);assert.equal(liveGraph.getAttribute('data-graph-range-ms'),'17');
  assert.equal(liveGraph.querySelector('[data-graph-line]').getAttribute('stroke-width'),'1');assert.ok(liveGraph.querySelector('[data-graph-overflow="true"][data-graph-raw-peak-ms="19"]'));
  assert.equal(host.querySelector('[data-metric-icon="icon.cpu"]').getAttribute('stroke'),'#ABCDEF');
  const gauge=host.querySelector('[data-metric-indicator="indicator.fps.value"]'),unavailable=host.querySelector('[data-metric-indicator="indicator.gpu.load"]');
  assert.equal(gauge.getAttribute('data-indicator-fraction'),'0.59');
  assert.equal(gauge.querySelector('[data-indicator-fill]').getAttribute('stroke'),'#00FF00');
  assert.equal(unavailable.getAttribute('data-indicator-value'),'unavailable');assert.equal(unavailable.querySelector('[data-indicator-fill]'),null);
  assert.ok(unavailable.querySelector('[data-indicator-unavailable]'));
  const bar=host.querySelector('[data-metric-indicator="indicator.fps.ms"]'),radial=host.querySelector('[data-metric-indicator="indicator.gpu.temp"]');
  assert.equal(bar.querySelectorAll('[data-indicator-segment]').length,12);assert.equal(bar.querySelectorAll('[data-indicator-fill]').length,4);
  assert.equal(radial.querySelectorAll('[data-indicator-segment]').length,16);assert.equal(radial.querySelectorAll('[data-indicator-fill]').length,10);assert.equal(radial.querySelector('[data-indicator-fill]').getAttribute('stroke'),'#FFAA00');
  assert.equal(w.calls[0][1],null);
  await wait(450);assert.ok(w.calls.some(c=>c[1]===999),'lease acknowledgement missing after mounted render');
  assert.equal(w.requests[0][0],'add');
  w.active=false;await wait(500);assert.equal(w.document.querySelector('#claw-metrics-advanced'),null);
  assert.equal(w.requests.at(-1)[0],'remove');
  w.unmount();
  console.log('PASS Advanced live React portal, real-only readings, vector graph, notification composition, mounted lease and native switch cleanup.');
 }finally{dom.window.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
