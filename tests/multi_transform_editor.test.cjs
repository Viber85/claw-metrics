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
const graph=metric('graph',{name:'Inner graph',width:120,height:50,freeX:10,freeY:20}),temp=metric('cpu.temp',{name:'Nested temp',freeX:80,freeY:70});
const cpu=group('CPU',[graph,temp],{free:true,freeX:200,freeY:170}),shape=metric('custom.shape',{name:'Standalone shape',width:80,height:50,freeX:500,freeY:300}),locked=metric('battery.value',{name:'Locked battery',freeX:800,freeY:300,positionLocked:true});
window.ids={cpu:cpu.id,graph:graph.id,temp:temp.id,shape:shape.id,locked:locked.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[cpu,shape,locked],{free:true})};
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
  const [width,height]=(process.env.CLAW_MULTI_VIEWPORT||'1280,800').split(',').map(Number);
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
  const ids=await evalJS('window.ids');
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  const close=(actual,expected,tol=1.5,msg='')=>assert.ok(Math.abs(actual-expected)<=tol,msg+' '+actual+' vs '+expected);
  const snapDoc=async()=>JSON.parse(await snapshot());
  const frame='[data-multi-transform=true]';
  const handle=mode=>'[data-multi-transform-handle="'+mode+'"]';
  const drag=async(mode,dx,dy,finish='touchEnd')=>{
   const begin={id:1,...point(await rect(handle(mode)))};
   const end={...begin,x:begin.x+dx,y:begin.y+dy};
   await touch('touchStart',[begin]);await touch('touchMove',[end]);await touch(finish,[]);
  };
  const initial=await snapshot(),base=JSON.parse(initial);
  await click('Select group CPU');await click('Select element Standalone shape');
  assert.equal(await evalJS("document.querySelectorAll('[data-multi-transform-handle]').length"),2);
  assert.equal(await evalJS("document.querySelectorAll('[data-move-handle],[data-resize-handle]').length"),0,'Single controls leaked into multi selection');
  const common=await rect(frame),moveHandle=await rect(handle('move')),scaleHandle=await rect(handle('scale'));
  assert.ok(common.width>0&&common.height>0,'Missing measured frame');
  assert.ok(moveHandle.width>=44&&moveHandle.height>=44&&scaleHandle.width>=44&&scaleHandle.height>=44,'Touch targets too small');
  await click('Toggle snap');let z=(await geometry()).zoom;
  await drag('move',50*z,30*z);
  let moved=await snapDoc();
  for(const id of [ids.cpu,ids.shape]){
   close(get(moved.root,id).freeX-get(base.root,id).freeX,50,3,'Common X move');
   close(get(moved.root,id).freeY-get(base.root,id).freeY,30,3,'Common Y move');
  }
  assert.deepEqual(get(moved.root,ids.cpu).children,get(base.root,ids.cpu).children,'Group children moved twice');
  assert.deepEqual(get(moved.root,ids.locked),get(base.root,ids.locked));
  await click('Undo');assert.equal(await snapshot(),initial,'Move must be one atomic undo step');
  await click('Edit');assert.equal(await evalJS("document.querySelector('[aria-label=\"Lock proportions\"]').getAttribute('aria-pressed')"),'true');
  let measured=await rect(frame);
  await drag('scale',measured.width*.4,measured.height*.4);
  let scaled=await snapDoc(),factor=get(scaled.root,ids.cpu).scale/100;
  close(factor,1.4,.025,'Locked shared ratio');
  close(get(scaled.root,ids.graph).width,120*factor,2,'Group graph width');
  close(get(scaled.root,ids.graph).height,50*factor,2,'Group graph height');
  close(get(scaled.root,ids.shape).width,80*factor,2,'Standalone width');
  close(get(scaled.root,ids.shape).height,50*factor,2,'Standalone height');
  close(get(scaled.root,ids.shape).freeX-get(scaled.root,ids.cpu).freeX,(500-200)*factor,4,'Relative X');
  close(get(scaled.root,ids.shape).freeY-get(scaled.root,ids.cpu).freeY,(300-170)*factor,4,'Relative Y');
  assert.deepEqual(get(scaled.root,ids.locked),get(base.root,ids.locked));
  await click('Undo');assert.equal(await snapshot(),initial,'Scale must be one atomic undo step');
  await click('Lock proportions');assert.equal(await evalJS("document.querySelector('[aria-label=\"Lock proportions\"]').getAttribute('aria-pressed')"),'false');
  measured=await rect(frame);await drag('scale',measured.width*.5,0);
  scaled=await snapDoc();
  close(get(scaled.root,ids.shape).width,120,2,'Unlocked width scale');
  close(get(scaled.root,ids.shape).height,50,1,'Unlocked height must remain unchanged');
  close(get(scaled.root,ids.graph).width,180,4,'Nested graph width');
  assert.ok(get(scaled.root,ids.temp).textSize,'Nested text did not receive explicit stretch geometry');
  await click('Undo');assert.equal(await snapshot(),initial);
  // A second finger takes over and discards a staged edit, just like the
  // single-element transform. Capture/cancel must not leak a layout commit.
  let start={id:1,...point(await rect(handle('move')))},movedFinger={...start,x:start.x+24,y:start.y+10};
  const before=await rect(frame);
  await touch('touchStart',[start]);await touch('touchMove',[movedFinger]);
  assert.ok((await rect(frame)).x>before.x+10,'No visible shared move draft');
  const second={id:2,x:movedFinger.x+50,y:movedFinger.y+20};
  await touch('touchStart',[movedFinger,second]);await touch('touchMove',[{...movedFinger,x:movedFinger.x-8},{...second,x:second.x+8}]);await touch('touchEnd',[]);
  assert.equal(await snapshot(),initial,'Pinch committed unwanted shared move');
  await click('Fit to view');
  start={id:1,...point(await rect(handle('scale')))};movedFinger={...start,x:start.x+20,y:start.y+10};
  await touch('touchStart',[start]);await touch('touchMove',[movedFinger]);await touch('touchCancel',[]);
  assert.equal(await snapshot(),initial,'Cancelled scale modified layout');
  await click('Elements');await click('Clear');assert.equal(await evalJS("!!document.querySelector('[data-multi-transform]')"),false,'Frame remained after selection cleared');
  assert.equal(events.length,0,'Unexpected Chromium exceptions '+events.join(';'));
  console.log('PASS genuine Chromium CDP shared move and scale, 44px handles, lock/unlock, nested/standalone geometry, atomic undo, pinch takeover, pointer cancel and clear');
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
