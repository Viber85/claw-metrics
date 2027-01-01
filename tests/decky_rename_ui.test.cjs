// Actual QAM entrypoint and update controller: manual same-version rename,
// no cross-identity installer request, same-identity future update and digest.
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require('esbuild');
(async()=>{
const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import pkg from './package.json';
import plugin from './src/index';
import {defaults} from './src/controller';
const settings={...defaults,enabled:false};
const identity=new URLSearchParams(location.search).get('identity')||'Claw Metrics';
const next=identity==='Claw Metrics'?pkg.version:pkg.version.replace(/\\d+$/,n=>String(Number(n)+1));
const release={version:next,tag:'v'+next,notes:'New test release',install_name:'BetterOverlay',asset_url:'https://github.com/Viber85/claw-metrics/releases/download/v'+next+'/BetterOverlay-v'+next+'.zip',sha256:'b'.repeat(64)};
window.installCalls=[];window.releases=release;window.checkCalls=0;window.clip='';
window.DeckyBackend={callable:route=>async(...args)=>{
 if(route==='utilities/http_request')return {status:200,body:'mock validated release feed'};
 if(route==='utilities/install_plugin')window.installCalls.push(args);
 else throw Error('Unexpected loader RPC '+route);
}};
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.clip=text}}});
document.execCommand=()=>false;
window.rpc=async(name,...args)=>{
 if(name==='get_settings')return structuredClone(settings);
 if(name==='get_info')return {config_readable:true,layout_spacing_supported:true};
 if(name==='get_installed_version')return {version:pkg.version,identity};
 if(name==='get_restart_offer')return {pending:false};
 if(name==='validate_github_releases'){window.checkCalls++;return {ok:true,current:pkg.version,current_identity:identity,migration_required:identity==='Claw Metrics',available:identity==='BetterOverlay',latest:release};}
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
   const wait=()=>new Promise(r=>setTimeout(r,60)),q=(s,root=document)=>root.querySelector(s),all=(s,root=document)=>[...root.querySelectorAll(s)];
   const check=(yes,msg)=>{if(!yes)throw Error(msg)};
   const click=async(el)=>{check(el&&!el.disabled,'missing/disabled button');el.click();await wait()};
   const button=(text)=>all('button').find(b=>b.textContent===text);
   try{
     const legacy=new URLSearchParams(location.search).get('identity')==='Claw Metrics';
     for(let i=0;i<80&&(!q('.cm-open:not(:disabled)')||!button('Setup'));i++)await wait();
     await click(button('Setup'));
     await click(q('[data-section="advanced"] .claw-accordion-header button'));
     const advanced=q('[data-section="advanced"]');
     check(advanced?.textContent.includes('Installed version'),'Updates not open');
     check(advanced.textContent.includes('Rename to BetterOverlay')===legacy,'Legacy rename notice incorrect');
     await click(button('Check for updates'));
     for(let i=0;i<80&&!window.checkCalls;i++)await wait();
     await wait();
     check(window.checkCalls===1,'Release check not sent once');
     check(window.installCalls.length===0,'Update installed without consent');
     if(legacy){
       check(advanced.textContent.includes('One-time rename')&&advanced.textContent.includes('Uninstall Claw Metrics'),'Migration steps missing');
       check(advanced.textContent.includes('~/.config/ClawMetrics')&&advanced.textContent.includes(window.releases.asset_url),'Preservation details or validated URL absent');
       check(!q('[role="dialog"]'),'Cross-identity install confirmation displayed');
       await click(button(' Copy download URL')||all('button').find(b=>b.textContent.includes('Copy download URL')));
       check(window.clip===window.releases.asset_url,'Migration URL not copied');
       check(window.installCalls.length===0,'Manual migration requested automatic install');
     }else{
       const modal=q('[role="dialog"]');
       check(modal?.textContent.includes('New test release'),'Validated same-name update confirmation missing');
       await click(button('Install'));
       check(window.installCalls.length===1,'Install not issued exactly once');
       const args=window.installCalls[0];
       check(args[0]===window.releases.asset_url&&args[1]==='BetterOverlay'&&args[2]===window.releases.version&&args[3]===window.releases.sha256&&args[4]===2,'Updater did not pass exact branded name/digest');
     }
     document.body.dataset.result='PASS '+(legacy?'manual legacy same-version rename, copy URL, never invokes installer':'branded update confirms exact BetterOverlay name and SHA-256');
   }catch(e){document.body.dataset.result='FAIL '+e.message}
   finally{window.plugin?.onDismount();document.getElementById('root').remove();}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bo-decky-rename-')),html=path.join(dir,'rename.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}#root{width:320px;max-width:100%}button{color:inherit}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 try{
   const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
   for(const [index,name] of ['Claw Metrics','BetterOverlay'].entries()){
     const output=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=30000','--user-data-dir='+path.join(dir,'profile'+index),'--dump-dom','file://'+html+'?identity='+encodeURIComponent(name)],{encoding:'utf8',maxBuffer:40000000,timeout:65000,stdio:['ignore','pipe','pipe']});
     const result=output.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Rename QAM test did not finish');console.log(result);
   }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
