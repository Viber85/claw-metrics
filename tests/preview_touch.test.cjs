const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('node:child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {defaults} from './src/controller';
const graph=metric('graph',{width:180,height:60,freeX:400,freeY:350}),fps=metric('fps.value',{freeX:600,freeY:400});
window.graphId=graph.id;
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[graph,fps],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-pinch-')),html=path.join(dir,'editor.html'),profile=path.join(dir,'profile');fs.mkdirSync(profile);
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>');
 const child=spawn(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1280,800','file://'+html],{stdio:['ignore','ignore','pipe'],detached:process.platform!=='win32'});
 const closed=new Promise(resolve=>child.once('close',resolve));
 let errors='';child.stderr.on('data',data=>{errors=(errors+data.toString()).slice(-4000)});
 let ws,port,seq=0,pending=new Map(),events=[];
 try{
  // Use Chromium DevTools Protocol touch input, not synthetic DOM events.
  for(let i=0;i<200;i++){try{port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);if(port)break}catch{}if(child.exitCode!==null)break;await sleep(50)}
  assert.ok(port,'Chromium remote debugging port unavailable: '+errors);
  let page;
  for(let i=0;i<100;i++){try{page=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');if(page?.webSocketDebuggerUrl)break}catch{}await sleep(50)}
  assert.ok(page?.webSocketDebuggerUrl,'Chromium page unavailable');
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('CDP connection timeout')),5000);ws.addEventListener('open',()=>{clearTimeout(timeout);resolve()},{once:true});ws.addEventListener('error',()=>{clearTimeout(timeout);reject(Error('CDP connection error'))},{once:true})});
  ws.addEventListener('message',e=>{const message=JSON.parse(e.data);if(message.id){const callback=pending.get(message.id);if(callback){pending.delete(message.id);clearTimeout(callback.timer);message.error?callback.reject(Error(JSON.stringify(message.error))):callback.resolve(message.result)}}else if(message.method==='Runtime.exceptionThrown')events.push(message.params.exceptionDetails.text)});
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},10000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}))});
  const evalJS=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  const settle=()=>sleep(130);
  await call('Runtime.enable');
  const [width,height]=(process.env.CLAW_TEST_WINDOW||'1280,800').split(',').map(Number);
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
  for(let i=0;i<100;i++){if(await evalJS("!!document.querySelector('.cm-tabs')"))break;await sleep(100)}
  await evalJS('document.fonts.ready.then(()=>true)');await settle();
  const click=async name=>{const clicked=await evalJS(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===${JSON.stringify(name)}||x.getAttribute('aria-label')===${JSON.stringify(name)});if(!b||b.disabled)return false;b.click();return true})()`);assert.ok(clicked,'Missing button '+name);await settle()};
  const geometry=()=>evalJS(`(()=>{const s=document.querySelector('.claw-builder-stage'),g=document.querySelector('.claw-builder-game-screen'),a=s.getBoundingClientRect(),b=g.getBoundingClientRect(),z=new DOMMatrix(getComputedStyle(g.firstElementChild).transform).a;return {zoom:z,left:a.left,top:a.top,width:a.width,height:a.height,gx:b.left,gy:b.top,sx:s.scrollLeft,sy:s.scrollTop}})()`);
  const world=(g,p)=>({x:(p.x-g.gx)/g.zoom,y:(p.y-g.gy)/g.zoom});
  const focused=(g,w,p,msg)=>{assert.ok(Math.abs(g.gx+w.x*g.zoom-p.x)<3&&Math.abs(g.gy+w.y*g.zoom-p.y)<3,msg+' '+JSON.stringify({g,w,p}))};
  const mid=g=>({x:g.left+g.width*.55,y:g.top+g.height*.55});
  const fingers=(m,d)=>[{id:1,x:m.x-d/2,y:m.y},{id:2,x:m.x+d/2,y:m.y}];
  const touch=async(type,points)=>{await call('Input.dispatchTouchEvent',{type,touchPoints:points});await settle()};
  const pinch=async(start,end)=>{await touch('touchStart',start);await touch('touchMove',end);await touch('touchEnd',[])};
  const snapshot=async()=>{await click('Apply layout');return evalJS('JSON.stringify(window.applied)')};
  const rect=selector=>evalJS(`(()=>{const b=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}})()`);
  const point=r=>({x:r.x+r.width/2,y:r.y+r.height/2});
  const node=await evalJS("'[data-node-id=\"'+window.graphId+'\"]'");
  const initial=await snapshot();
  const start=await geometry(),m=mid(start),w=world(start,m);
  const d=Math.min(start.width*.23,150);
  await pinch(fingers(m,d),fingers(m,d*2));
  let current=await geometry();assert.ok(Math.abs(current.zoom-start.zoom*2)<.01,'Midpoint pinch did not enlarge');
  focused(current,w,m,'Pinch midpoint was not preserved after scaling');
  const panMid={x:m.x-42,y:m.y-30},wPan=world(current,m),beforePan=current;
  await pinch(fingers(m,d),fingers(panMid,d));
  current=await geometry();assert.ok(Math.abs(current.zoom-beforePan.zoom)<.003,'Parallel touch pan changed zoom');
  assert.ok(current.sx>beforePan.sx+35&&current.sy>beforePan.sy+24,'Two fingers did not pan canvas');
  focused(current,wPan,panMid,'Parallel touch pan lost the original focal point');
  assert.equal(await snapshot(),initial,'Zoom and pan mutated the applied layout');
  assert.equal(await evalJS("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Undo').disabled"),true,'View gestures created an undo step');
  // Explicit zoom buttons and Fit remain independent, including 500% bound.
  await click('Zoom in');const plus=await geometry();assert.ok(plus.zoom>current.zoom,'Zoom + stopped working');
  await click('Zoom out');assert.ok((await geometry()).zoom<plus.zoom,'Zoom - stopped working');
  let g=await geometry(),middle=mid(g);
  await pinch(fingers(middle,12),fingers(middle,Math.min(g.width*.75,440)));
  assert.equal((await geometry()).zoom,5,'Maximum pinch zoom must be 500%');
  g=await geometry();middle=mid(g);
  await pinch(fingers(middle,Math.min(g.width*.7,400)),fingers(middle,1));
  assert.ok(Math.abs((await geometry()).zoom-.1)<.0001,'Minimum pinch zoom must be 10%');
  await click('Fit to view');assert.ok(Math.abs((await geometry()).zoom-start.zoom)<.001,'Fit to view regressed');
  // Start one finger on a genuine move handle, stage a move, then add a
  // second finger before release. The staged layout must be discarded.
  await evalJS(`document.querySelector(${JSON.stringify(node)}).click();true`);await settle();
  let r=await rect('[data-move-handle]'),first={id:1,...point(r)},moved={...first,x:first.x+35,y:first.y+20};
  let graphBefore=await rect(node);
  await touch('touchStart',[first]);await touch('touchMove',[moved]);
  assert.ok((await rect(node)).x>graphBefore.x+20,'Single touch move draft was not created');
  let second={id:2,x:moved.x+65,y:moved.y+20};
  await touch('touchStart',[moved,second]);await touch('touchMove',[{...moved,x:moved.x-12},{...second,x:second.x+12}]);await touch('touchEnd',[]);
  assert.equal(await snapshot(),initial,'Pinch converted a staged move into a committed edit');
  await click('Fit to view');
  // Same takeover while scaling a graph; no leaked pointer or layout draft.
  r=await rect('[data-resize-handle]');first={id:1,...point(r)};moved={...first,x:first.x+40,y:first.y+30};
  graphBefore=await rect(node);
  await touch('touchStart',[first]);await touch('touchMove',[moved]);
  assert.ok((await rect(node)).width>graphBefore.width+10,'Single touch scale draft was not created');
  second={id:2,x:moved.x+75,y:moved.y+20};
  await touch('touchStart',[moved,second]);await touch('touchMove',[{...moved,x:moved.x-10},{...second,x:second.x+10}]);await touch('touchEnd',[]);
  assert.equal(await snapshot(),initial,'Pinch converted a staged scale into a committed edit');
  // Real capture is held on stable preview. A cancellation/lost capture must
  // stop the gesture and never turn a remaining finger into a layout edit.
  await click('Fit to view');
  g=await geometry();middle=mid(g);
  await evalJS(`(()=>{const preview=document.querySelector('.cm-preview');window.captureIds=[];preview.addEventListener('gotpointercapture',e=>{if(e.target===preview)window.captureIds.push(e.pointerId)});return true})()`);
  await touch('touchStart',fingers(middle,d));await touch('touchMove',fingers(middle,d*1.35));
  const captureIds=await evalJS('window.captureIds');assert.ok(captureIds.length>=2,'Both touch pointers must be captured on the preview');
  const beforeLost=(await geometry()).zoom;
  await evalJS(`document.querySelector('.cm-preview').releasePointerCapture(${captureIds.at(-1)});true`);
  await touch('touchMove',fingers(middle,d*1.9));await touch('touchEnd',[]);
  assert.ok(Math.abs((await geometry()).zoom-beforeLost)<.001,'Lost pointer capture failed to terminate pinch');
  assert.equal(await snapshot(),initial,'Lost capture changed layout');
  await click('Fit to view');
  g=await geometry();middle=mid(g);await touch('touchStart',fingers(middle,d));await touch('touchMove',fingers(middle,d*1.5));await touch('touchCancel',[]);
  assert.equal(await snapshot(),initial,'Pointer cancellation changed layout');
  // A fresh pinch and normal one-finger move work after previous cancellation.
  await click('Fit to view');g=await geometry();middle=mid(g);await pinch(fingers(middle,d),fingers(middle,d*1.4));assert.ok((await geometry()).zoom>start.zoom*1.3,'New pinch was blocked after cancellation');
  await click('Fit to view');
  r=await rect('[data-move-handle]');first={id:1,...point(r)};
  await touch('touchStart',[first]);await touch('touchMove',[{...first,x:first.x+32,y:first.y+12}]);await touch('touchEnd',[]);
  assert.notEqual(await snapshot(),initial,'One-finger move no longer commits after pinch');
  await click('Undo');assert.equal(await snapshot(),initial,'One-finger Undo failed');
  assert.equal(events.length,0,'Unexpected Chromium exceptions '+events.join(';'));
  console.log('PASS genuine Chromium CDP multi-touch: midpoint zoom, two-finger pan, 10–500%, +/- and Fit, move/scale takeover, capture/cancel/loss, no layout/undo mutation, one-finger move');
 }finally{
  if(ws)ws.close();
  for(const p of pending.values())clearTimeout(p.timer);
  // Chrome's browser process may exit before its profile-writing children.
  // Stop the isolated process group and await stdio closure before deleting
  // its temporary profile. Retry only transient filesystem cleanup errors;
  // the CDP assertions above still fail the test normally.
  const signalBrowser=signal=>{
   if(!child.pid)return;
   try{if(process.platform!=='win32')process.kill(-child.pid,signal);else if(child.exitCode===null&&child.signalCode===null)child.kill(signal)}
   catch(error){if(error.code!=='ESRCH')throw error}
  };
  signalBrowser('SIGTERM');
  await Promise.race([closed,sleep(2000)]);
  signalBrowser('SIGKILL');
  await Promise.race([closed,sleep(2000)]);
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100});
 }
})().catch(err=>{console.error(err);process.exit(1)});
