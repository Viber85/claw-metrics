// Exercise the real plugin restart-confirmation entry point with Decky's
// modal, event listener, callable and timer interfaces mocked. No service is
// restarted by any test.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const esbuild=require('esbuild');
(async()=>{
  const bundle=await esbuild.build({
    entryPoints:['src/restart-confirmation.tsx'],
    bundle:true,jsx:'automatic',write:false,platform:'node',format:'cjs',
    define:{'process.env.NODE_ENV':'"production"'},
    plugins:[{name:'mock-decky',setup(b){
      b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));
      b.onLoad({filter:/.*/,namespace:'mock'},a=>({
        contents:a.path==='@decky/api'
          ? 'export const callable=(name)=>(...args)=>globalThis.__rpc(name,...args)'
          : 'export const ConfirmModal=()=>null;export const showModal=(...args)=>globalThis.__show(...args)',
        loader:'js'
      }));
    }}]
  });
  const module={exports:{}};
  new Function('module','exports','require',bundle.outputFiles[0].text)(module,module.exports,require);
  const {installRestartConfirmation}=module.exports;
  // Verify integration is global, not tied to opening the plugin QAM menu.
  const source=fs.readFileSync('src/index.tsx','utf8');
  assert.match(source,/definePlugin\(\(\) => \{\s*const disposeRestartConfirmation=installRestartConfirmation\(\)/);
  assert.match(source,/onDismount\(\) \{ disposeRestartConfirmation\(\)/);
  let millis=0,next=1;
  const timers=new Map();
  const originalSetTimeout=global.setTimeout,originalClearTimeout=global.clearTimeout;
  global.setTimeout=(fn,delay)=>{const id=next++;timers.set(id,{fn,at:millis+delay});return id};
  global.clearTimeout=id=>timers.delete(id);
  const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
  const advance=async delta=>{
    const goal=millis+delta;
    while(true){
      const entry=[...timers].filter(([,v])=>v.at<=goal).sort((a,b)=>a[1].at-b[1].at)[0];
      if(!entry)break;
      const [id,{fn,at}]=entry;timers.delete(id);millis=at;fn();await settle();
    }
    millis=goal;await settle();
  };

  let pending=true,id='a'.repeat(64),version='0.4.6',ackFails=false;
  const calls=[],modals=[],listeners=new Map();
  global.__rpc=async(name,...args)=>{
    calls.push([name,...args]);
    if(name==='get_restart_offer')return {pending,version,install_id:id};
    if(name==='acknowledge_restart_offer'){
      if(ackFails||args[0]!==id)return {acknowledged:false};
      pending=false;return {acknowledged:true};
    }
    throw Error(name);
  };
  global.__show=(element,parent,options)=>{
    const modal={element,parent,options,closed:false,Close(){
      if(this.closed)return;this.closed=true;options?.fnOnClose?.();
    }};
    modals.push(modal);return modal;
  };
  global.window={DeckyBackend:{
    addEventListener(name,fn){listeners.set(name,fn)},
    removeEventListener(name,fn){if(listeners.get(name)===fn)listeners.delete(name)},
    callable(route){
      assert.equal(route,'updater/do_restart');
      return async (...args)=>{assert.deepEqual(args,[]);calls.push([route])};
    }
  }};
  const fire=name=>listeners.get(name)?.('Claw Metrics');
  const restarts=()=>calls.filter(x=>x[0]==='updater/do_restart').length;
  try {
    let dispose=installRestartConfirmation();
    fire('loader/plugin_download_finish');
    await advance(1799);assert.equal(modals.length,0);
    // Another installation is still active; wait until it is finished.
    fire('loader/plugin_download_info');await advance(2000);assert.equal(modals.length,0);
    fire('loader/plugin_download_finish');await advance(1800);
    assert.equal(modals.length,1);assert.equal(restarts(),0);
    assert.equal(modals[0].element.props.strTitle,'BetterOverlay 0.4.6 installed');
    assert.equal(modals[0].element.props.strOKButtonText,'Restart Decky');
    assert.equal(modals[0].element.props.strCancelButtonText,'Later');
    modals[0].element.props.onCancel();await settle();
    assert.equal(pending,false);assert.equal(restarts(),0);
    assert.equal(calls.filter(x=>x[0]==='acknowledge_restart_offer').length,1);
    fire('loader/plugin_download_finish');await advance(10000);assert.equal(modals.length,1);
    dispose();assert.equal(listeners.size,0);

    // Decky/Steam/UI reload of exactly the same install is silent.
    dispose=installRestartConfirmation();await advance(5000);
    assert.equal(modals.length,1);assert.equal(restarts(),0);dispose();

    // A reinstall or newer ZIP is offered. Confirmation persists BEFORE the
    // standard loader restart RPC is dispatched; no route on double-click.
    pending=true;id='b'.repeat(64);version='0.4.7';
    dispose=installRestartConfirmation();await advance(5000);
    assert.equal(modals.length,2);
    modals[1].element.props.onOK();modals[1].element.props.onOK();await settle();
    assert.equal(restarts(),1);assert.equal(pending,false);
    assert.deepEqual(calls.slice(-2),[['acknowledge_restart_offer',id],['updater/do_restart']]);
    dispose();

    // Closing by any other UI mechanism is Later, never a service restart.
    pending=true;id='c'.repeat(64);
    dispose=installRestartConfirmation();await advance(5000);modals[2].Close();await settle();
    assert.equal(pending,false);assert.equal(restarts(),1);dispose();

    // Stale install identity / unavailable persistence blocks restart.
    pending=true;id='d'.repeat(64);ackFails=true;
    dispose=installRestartConfirmation();await advance(5000);
    modals[3].element.props.onOK();await settle();
    assert.equal(restarts(),1);assert.equal(pending,true);
    assert.equal(modals[4].element.props.bAlertDialog,true);dispose();

    // Unloading the plugin while the prompt is open must not mark Later or
    // restart. A genuine choice can still be made on the next import.
    ackFails=false;dispose=installRestartConfirmation();await advance(5000);
    const before=calls.length;dispose();await advance(10000);
    assert.equal(calls.length,before);assert.equal(restarts(),1);assert.equal(pending,true);
    assert.equal(listeners.size,0);
    console.log('Post-install restart: deferred, explicit, persisted, no duplicate prompt, safe cancellation');
  } finally {global.setTimeout=originalSetTimeout;global.clearTimeout=originalClearTimeout}
})().catch(err=>{console.error(err);process.exitCode=1});
