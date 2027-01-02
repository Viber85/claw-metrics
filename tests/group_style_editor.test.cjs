const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {gradientDefault} from './src/modular/gradient-spec';
const gradient=gradientDefault('#22CC55','#2244AA'),ink={color:'#112233',width:1.75};
import {defaults} from './src/controller';
const a=group('CPU',[metric('cpu.load',{freeX:10,positionLocked:true,color:'#22CC55',fillGradient:gradient,textOutline:ink,fontFamily:'archivo',fontStyle:'italic'})],{free:true,freeX:20,freeY:90,background:'#112233',opacity:65,cornerRadius:5,backgroundSkew:12,outline:true,outlineColor:'#abcdef',outlineWidth:3,outlineOpacity:75,fontWeight:'semibold'}),b=group('GPU',[metric('gpu.load',{color:'#AB5511'})],{free:true,freeX:160,freeY:20,background:'#445566',opacity:30,cornerRadius:14}),c=group('RAM',[metric('ram.value')],{free:true,freeX:100,freeY:180,background:'#667788',opacity:90}),locked=group('Battery',[metric('battery.value')],{free:true,freeX:300,freeY:260,positionLocked:true,background:'#223344',opacity:25});
const custom=metric('custom.text',{name:'Standalone text',freeX:425,freeY:120,width:160,height:44,color:'#DDAAFF',customText:{content:'TEST TEXT',size:24,spacing:0,alignment:'left',opacity:90}}),graph=metric('graph',{name:'Target graph',freeX:420,freeY:170,width:150,height:22});
window.ids={a:a.id,b:b.id,c:c.id,locked:locked.id,child:a.children[0].id,gpu:b.children[0].id,custom:custom.id,graph:graph.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[a,b,c,locked,custom,graph],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,70)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const node=id=>q('[data-node-id="'+id+'"]'),bounds=id=>node(id).getBoundingClientRect();
  const setField=(label,value)=>{const input=[...document.querySelectorAll('label')].find(l=>l.textContent.trim()===label)?.querySelector('input');check(input,'Missing field '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,String(value));input.dispatchEvent(new Event('input',{bubbles:true}));};
  const get=(n,id)=>n.id===id?n:n.children.map(c=>get(c,id)).find(Boolean);
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const {a,b,c,locked,child,gpu,custom,graph}=window.ids;
   const checkbox=name=>q('[aria-label="Select group '+name+'"]');
   const field=name=>q('[aria-label="Paste '+name+'"]');
   const button=text=>buttons().find(b=>b.textContent.trim()===text);
   const pick=async name=>{const el=checkbox(name);check(el&&!el.disabled,'Missing group '+name);el.click();await settle();};
   const bg=id=>getComputedStyle(node(id).querySelector(':scope > [data-group-background]')||node(id)).backgroundColor;
   const initial=[bg(a),bg(b),bg(c),bg(locked)];const pos=[bounds(b),bounds(c),bounds(locked)];
   await click('CPU');await click('Edit');await click('Style');
   const groupBox=bounds(a),childBox=bounds(child);
   const layer=()=>node(a).querySelector(':scope > [data-group-background]');
   const skew=()=>new DOMMatrix(getComputedStyle(layer()).transform).c;
   check(Math.abs(skew()-Math.tan(12*Math.PI/180))<.00001,'Initial skew missing');
   q('[aria-label="Background skew (°) decrease"]').click();await settle();
   check(Math.abs(skew()-Math.tan(11*Math.PI/180))<.00001,'Skew adjustment failed');
   check(JSON.stringify(bounds(a))===JSON.stringify(groupBox)&&JSON.stringify(bounds(child))===JSON.stringify(childBox),'Skew changed group or child layout');
   check(getComputedStyle(node(child)).transform==='none'&&getComputedStyle(layer()).pointerEvents==='none','Content or input was transformed');
   check(getComputedStyle(layer()).borderRadius==='5px'&&getComputedStyle(layer()).boxShadow!=='none','Rounded outline lost');
   await click('Undo');check(Math.abs(skew()-Math.tan(12*Math.PI/180))<.00001,'Skew undo failed');
   const handle=q('[data-move-handle]'),scale=q('[data-resize-handle]');
   for(const h of [handle,scale]){check(h&&h.getBoundingClientRect().width===44,'44px touch zone missing');check(getComputedStyle(h,'::before').width==='22px','Visible handle is not 22px');check(h.querySelector('svg').getBoundingClientRect().width===12,'Glyph is not 12px');}
   await click('Copy style');
   check(q('.cm-style-clipboard').textContent.includes('CPU'),'No clipboard status');
   check(checkbox('CPU').disabled,'Source should not be a paste target');
   await pick('GPU');check(button('Paste style'),'Single target must support paste');
   await pick('RAM');await pick('Battery');check(!button('Align'),'Locked group must not be alignable');
   await click('Paste style');check(button('Apply to 3 groups').disabled,'Must require a checked property');
   field('Background opacity').click();await settle();
   check(bg(b).endsWith('0.65)')&&bg(c).endsWith('0.65)')&&bg(locked).endsWith('0.65)'),'Preview opacity did not update');
   check(bg(b).startsWith('rgba(68, 85, 102'),'Other background color changed');
   await click('Cancel');check(bg(b)===initial[1]&&bg(c)===initial[2]&&bg(locked)===initial[3],'Cancel changed actual draft');
   await click('Paste style');check(field('Background opacity').getAttribute('aria-checked')==='true','Previous selective paste checks lost');
   await click('Apply to 3 groups');await click('Apply layout');
   let saved=window.applied.root;check(get(saved,b).opacity===65&&get(saved,c).opacity===65&&get(saved,locked).opacity===65,'Opacity commit failed');
   check(get(saved,b).background==='#445566'&&get(saved,b).cornerRadius===14&&get(saved,b).freeX===160,'Other properties changed');
   check(get(saved,locked).positionLocked&&get(saved,locked).freeX===300,'Locked group changed position');
   check(get(saved,a).children[0].id===child&&get(saved,a).opacity===65,'Source modified');
   await click('Undo');check(bg(b)===initial[1]&&bg(c)===initial[2]&&bg(locked)===initial[3],'One undo did not restore all targets');
   await click('Redo');check(bg(b).endsWith('0.65)'),'Redo failed');
   await click('Paste style');field('Child text color').click();await settle();
   check(getComputedStyle(node(gpu)).color==='rgb(34, 204, 85)','Child font color did not preview');
   await click('Cancel');check(getComputedStyle(node(gpu)).color==='rgb(171, 85, 17)','Cancel changed child font color');
   await click('Paste style');await click('Select all');q('.cm-style-detail-toggle').click();await settle();check(document.querySelectorAll('.cm-style-paste-fields [aria-checked=true]').length===14&&field('Background gradient').getAttribute('aria-checked')==='true','Select all missed style fields');
   await click('Apply to 3 groups');await click('Apply layout');
   saved=window.applied.root;check(get(saved,b).background==='#112233'&&get(saved,b).cornerRadius===5&&get(saved,b).backgroundSkew===12&&get(saved,b).outlineWidth===3&&get(saved,b).outlineOpacity===75&&get(saved,b).fontWeight==='semibold','All style paste failed');
   check(get(saved,b).freeY===20&&get(saved,b).children[0].token==='gpu.load','All style paste copied geometry/data');
   check(get(saved,gpu).color==='#22CC55'&&get(saved,gpu).fillGradient&&get(saved,gpu).textOutline.color==='#112233'&&get(saved,gpu).fontFamily==='archivo','Group child font color / gradient / outline / font not saved');
   q('[aria-label="Clear copied style"]').click();await settle();
   check(!q('.cm-style-clipboard')&&checkbox('Battery').disabled,'Clear clipboard did not restore normal align selection');
   const expand=q('[aria-label="Expand CPU"]');if(expand){expand.click();await settle()}
   await click('CPU load');await click('Edit');await click('Style');await click('Copy style');
   const target=q('[aria-label="Select element Standalone text"]'),incompatible=q('[aria-label="Select element Target graph"]');
   check(target&&!target.disabled&&incompatible&&incompatible.disabled,'Compatibility of individual targets not enforced');
   check(q('[aria-label="Select element CPU load"]').disabled,'Source individual should be disabled');
   target.click();await settle();await click('Paste style');
   check(button('Apply to 1 element').disabled,'Individual paste must require explicit fields');
   for(const name of ['Text color','Text gradient','Text outline','Font family','Font style']){field(name).click();await settle()}
   check(getComputedStyle(node(custom)).color==='rgb(34, 204, 85)','Individual color preview failed');
   await click('Apply to 1 element');await click('Apply layout');
   saved=window.applied.root;const pasted=get(saved,custom);
   check(pasted.color==='#22CC55'&&pasted.fillGradient&&pasted.textOutline.color==='#112233'&&pasted.fontFamily==='archivo'&&pasted.fontStyle==='italic','Individual paste not saved');
   check(pasted.customText.content==='TEST TEXT'&&pasted.customText.opacity===90&&pasted.freeX===425&&pasted.width===160,'Individual paste changed content or geometry');
   check(!get(saved,graph).fillGradient,'Incompatible graph modified');
   await click('Undo');check(getComputedStyle(node(custom)).color==='rgb(221, 170, 255)','Individual undo failed');
   document.body.dataset.result='PASS individual and group color / gradient / glyph outlines, 22px visual / 44px touch, clipboard, single and multi-target, preview/cancel, selective and full paste, one undo, locked groups';

  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-style-copy-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_STYLE_COPY_FIXTURE){fs.copyFileSync(html,process.env.CLAW_STYLE_COPY_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size='+(process.env.CLAW_STYLE_VIEWPORT||'1280,800'),'--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Group style browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
