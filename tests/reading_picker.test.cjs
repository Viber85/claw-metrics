const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,catalog,isIcon,isIndicator} from './src/modular/model';
import {isCustom} from './src/modular/custom-shapes';
import {readingGroups} from './src/modular/reading-catalog';
import {defaults} from './src/controller';
window.readingGroups=readingGroups;
window.expected=Object.keys(catalog).filter(t=>!isIcon(t)&&!isIndicator(t)&&!isCustom(t));
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} topSafeInset={56} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,85)),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const click=async(el)=>{check(el&&!el.disabled,'Missing or disabled control');el.click();await settle()};
  const label=s=>q('button[aria-label="'+s+'"]')||all('button').find(b=>b.textContent.trim()===s);
  const search=async(value)=>{const input=q('[aria-label="Search readings"]');check(input,'Missing search');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));await settle()};
  const press=async(key)=>{document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));await settle()};
  try{
   for(let i=0;i<80&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const groups=window.readingGroups();
   check(groups.map(g=>g.readings.length).join(',')==='6,4,5,8,8,4,3,2','Catalog counts incorrect');
   const actual=groups.flatMap(g=>g.readings.map(r=>r.token));check(actual.length===40&&new Set(actual).size===40&&actual.every(t=>window.expected.includes(t))&&window.expected.every(t=>actual.includes(t)),'Missing or duplicate reading');
   await click(label('Add element'));await click(label('Reading'));
   let modal=q('.cm-reading-dialog');check(modal,'Missing grouped modal');
   let bounds=modal.getBoundingClientRect();check(bounds.left>=0&&bounds.right<=innerWidth+.5&&bounds.top>=0&&bounds.bottom<=innerHeight+.5,'Modal outside viewport '+JSON.stringify(bounds));
   check(all('[data-reading-category]').length===8&&all('[data-reading-token]').length===6,'Initial groups wrong');
   check(!q('.web-modal')&&q('.cm-reading-screen'),'Picker still uses a constrained native dialog');
   if(innerWidth>=1000&&innerHeight>=700){
    check(bounds.width>=innerWidth*.85,'Reading panel too narrow: '+bounds.width);
    const categoryBox=q('.cm-reading-categories').getBoundingClientRect();
    check(all('[data-reading-category]').every(e=>e.getBoundingClientRect().top>=categoryBox.top&&e.getBoundingClientRect().bottom<=categoryBox.bottom+.5),'Not all eight categories fit on handheld viewport');
   }
   check(document.activeElement.dataset.readingToken==='fps.value','Initial reading focus wrong');
   const horizontal=innerWidth<=600;
   const rail=q('.cm-reading-categories');
   // On smaller windows, scroll is intentional: verify the actual focused
   // category becomes fully visible, not just that hidden controls exist.
   if(innerWidth<1000||innerHeight<700){
    const first=q('[data-reading-category="fps"]');first.focus();await click(first);
    const forward=horizontal?'ArrowRight':'ArrowDown',backward=horizontal?'ArrowLeft':'ArrowUp';
    for(let i=1;i<groups.length;i++){
     await press(forward);const current=document.activeElement,box=current.getBoundingClientRect(),area=rail.getBoundingClientRect();
     check(current.dataset.readingCategory===groups[i].id,'Compact focus skipped '+groups[i].id);
     check(horizontal?(box.left>=area.left-.5&&box.right<=area.right+.5):(box.top>=area.top-.5&&box.bottom<=area.bottom+.5),'Focus clipped in compact category rail: '+groups[i].id);
    }
    check(horizontal?rail.scrollLeft>0:rail.scrollTop>0,'Compact category rail did not scroll');
    for(let i=groups.length-2;i>=0;i--){await press(backward);check(document.activeElement.dataset.readingCategory===groups[i].id,'Reverse compact navigation skipped '+groups[i].id)}
    const startBox=first.getBoundingClientRect(),railBox=rail.getBoundingClientRect();check(horizontal?(startBox.left>=railBox.left-.5&&startBox.right<=railBox.right+.5):(startBox.top>=railBox.top-.5&&startBox.bottom<=railBox.bottom+.5),'Reverse compact navigation did not reveal first category');
   }
   for(const group of groups){
    await click(q('[data-reading-category="'+group.id+'"]'));
    check(all('[data-reading-token]').map(b=>b.dataset.readingToken).join(',')===group.readings.map(r=>r.token).join(','),'Category content wrong: '+group.id);
    for(const entry of all('[data-reading-token]'))check(entry.getBoundingClientRect().height>=44,'Touch target below 44px');
   }
   await click(q('[data-reading-category="gpu"]'));check(all('[data-reading-token]').length===8,'GPU readings lost');
   q('[data-reading-category="gpu"]').focus();await press(horizontal?'ArrowDown':'ArrowRight');check(document.activeElement.dataset.readingToken==='gpu.label','Keyboard did not enter category results');await press('ArrowDown');check(document.activeElement.dataset.readingToken==='gpu.load','Keyboard down did not select next result');if(horizontal)await press('ArrowUp');await press(horizontal?'ArrowUp':'ArrowLeft');check(document.activeElement.dataset.readingCategory==='gpu','Keyboard did not return to category');
   // The real Decky callback contract is exercised; native controller focus
   // remains a device validation. The injected browser harness dispatches it.
   q('[data-reading-category="framegen"]').dispatchEvent(new CustomEvent('decky-focus',{bubbles:true,detail:{source:0}}));await settle();
   check(q('[data-reading-category="framegen"]').getAttribute('aria-pressed')==='true','Gamepad focus did not switch category');
   modal.dispatchEvent(new CustomEvent('decky-options',{bubbles:true,cancelable:true,detail:{button:4}}));await settle();check(document.activeElement.getAttribute('aria-label')==='Search readings','Y search focus failed');
   await search('gpu temp');check(all('[data-reading-token]').map(b=>b.dataset.readingToken).join(',')==='gpu.temp','Global filtered search failed');
   await search('missing nonsense');check(q('.cm-reading-empty')&&all('[data-reading-token]').length===0,'No-results state failed');
   await search('generated fps');check(all('[data-reading-token]').length===1&&q('[data-reading-token]').dataset.readingToken==='fps.generated','Cross-category query failed');
   await click(q('[data-reading-token="fps.generated"]'));check(!q('.cm-reading-dialog')&&label('Reading').textContent.includes('Generated FPS'),'Select did not update inspector');
   check(document.activeElement===label('Reading'),'Focus did not return to inspector');
   await click(label('Reading'));check(q('[data-reading-category="framegen"]').getAttribute('aria-pressed')==='true','Reopen did not restore category');
   await click(q('[data-reading-category="battery"]'));await click(q('.cm-reading-back'));check(label('Reading').textContent.includes('Generated FPS'),'Cancel changed selected reading');
   await click(label('Reading'));await search('frametime graph');await click(q('[data-reading-token="graph"]'));
   await click(label('Add reading'));await click(label('Apply layout'));
   check(window.applied.root.children.length===1&&window.applied.root.children[0].token==='graph','Selected graph was not added to layout');
   document.body.dataset.result='PASS all 40 readings exactly once, 8 categories, search, selection, cancel, keyboard/Decky callbacks, layout add, viewport';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bo-reading-')),html=path.join(dir,'editor.html');
 const viewport=(process.env.CLAW_READING_VIEWPORT||'1280,800').split(',').map(Number);
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}.web-modal{position:fixed;inset:0;display:grid;place-items:center;background:#000a;z-index:9999}.web-custom-modal{max-width:100%;min-width:0}</style><div id="root"></div><script>Object.defineProperties(screen,{width:{value:1},height:{value:1}})</script><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script><script>const timer=setInterval(()=>{if(document.body.dataset.result){window.parent.postMessage(document.body.dataset.result,"*");clearInterval(timer)}},40)</script>');
 const wrapper=path.join(dir,'frame.html');fs.writeFileSync(wrapper,'<!doctype html><style>body{margin:0}iframe{display:block;border:0;width:'+viewport[0]+'px;height:'+viewport[1]+'px}</style><iframe src="editor.html"></iframe><script>addEventListener("message",e=>{if(e.source===document.querySelector("iframe").contentWindow&&typeof e.data==="string"&&/^(PASS|FAIL) /.test(e.data))document.body.dataset.result=e.data})</script>');
 try{const chrome=process.argv[2];assert.ok(chrome,'Pass actual Chromium executable');const output=execFileSync(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1400,1000','--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+wrapper],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});const result=output.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'No browser result');console.log(viewport.join('x'),result)}finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exit(1)});
