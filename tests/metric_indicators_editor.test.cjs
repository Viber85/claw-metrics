const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
(async()=>{
 const app=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio} from './src/modular/Studio';
import {group,metric} from './src/modular/model';
import {MetricIndicator} from './src/modular/MetricIndicator';
import {defaults} from './src/controller';
const fps=metric('fps.value',{scale:100,freeX:20,freeY:20}),graph=metric('graph',{width:120,height:40,freeX:30,freeY:110});
const row=group('Readings',[fps,graph],{free:true,gap:10,freeX:70,freeY:60});
const specimen=document.createElement('div');specimen.id='gradient-specimen';document.body.appendChild(specimen);
const gradientRoot=createRoot(specimen);
window.renderGradient=(shape,reading,reverse=false,tiny=false)=>{const n=metric('indicator.cpu.load',{width:tiny?1:120,height:tiny?1:120});n.indicator={...n.indicator,shape,thickness:12,rounded:false,segmentCount:12,segmentGap:2,gradient:{colors:['#FF0000','#00FF00','#0000FF'],reverse}};gradientRoot.render(<MetricIndicator node={n} reading={reading} color="#FFFFFF"/>)};
window.ids={fps:fps.id,graph:graph.id,row:row.id};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[row],{free:true})};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={{...defaults,fontsize:20,font_weight:'bold'}} onApply={doc=>window.applied=doc}/>);
`},write:false,bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@decky\//},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='@decky/ui'?"export * from './devlab/decky-ui';export const GamepadButton={DIR_LEFT:1,DIR_RIGHT:2,DIR_UP:3,DIR_DOWN:4};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>,PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};":"export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};",loader:'tsx',resolveDir:process.cwd()}))}}]});
 const probe=async()=>{
  const settle=()=>new Promise(r=>setTimeout(r,80)),q=s=>document.querySelector(s),buttons=()=>[...document.querySelectorAll('button')];
  const click=async text=>{const el=buttons().find(b=>b.textContent.trim()===text||b.getAttribute('aria-label')===text);if(!el||el.disabled)throw Error('Missing button: '+text);el.click();await settle()};
  const check=(yes,msg)=>{if(!yes)throw Error(msg)};
  const get=(n,token)=>n.token===token?n:n.children.map(c=>get(c,token)).find(Boolean);
  try{
   for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
   await document.fonts.ready;await settle();
   const change=async(label,value)=>{
    const choice=buttons().find(b=>b.getAttribute('aria-label')===label);check(choice,'Missing compact menu '+label);choice.click();await settle();
    const item=[...document.querySelectorAll('[role=menuitem]')].find(e=>e.textContent.trim()===value);check(item,'Missing menu option '+value);item.click();await settle();
   };
   const adjust=async(label,value)=>{
    await click(label+' exact value');
    const el=q('[aria-label="'+label+' exact value"][value]')||[...document.querySelectorAll('input')].find(e=>e.getAttribute('aria-label')===label+' exact value');
    check(el,'Missing numeric input '+label);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(value));el.dispatchEvent(new Event('input',{bubbles:true}));await settle();
    await click('Set');
   };
   await click('Readings');await click('X Add element');await click('Indicators');
   await change('Metric','CPU load indicator');await click('Add indicator');
   const gauge=()=>q('.claw-builder-stage [data-metric-indicator="indicator.cpu.load"]');
   check(gauge()?.getAttribute('width')==='96'&&gauge()?.getAttribute('height')==='16','Missing default bar');
   check(Number(gauge().dataset.indicatorFraction)>0,'Preview reading missing');
   await change('Indicator style','Circular gauge');
   check(gauge()?.getAttribute('width')==='56'&&gauge()?.getAttribute('height')==='56','Ring size');
   await click('Style');
   await adjust('Thickness (px)',10);
   check(gauge()?.querySelector('path[data-indicator-fill]')?.getAttribute('stroke-width')==='10','Gauge thickness did not update');
   const thresholdButton=buttons().find(b=>b.textContent.trim().startsWith('Threshold colors'));
   check(thresholdButton,'Missing threshold disclosure');thresholdButton.click();await settle();
   await click('Add threshold');await adjust('Threshold 1 value',20);
   check(gauge()?.querySelector('[data-indicator-fill]')?.getAttribute('stroke')?.toUpperCase()==='#D7A642','Threshold did not change fill color');
   await click('Data');await adjust('Maximum value',72);
   check(Math.abs(Number(gauge().dataset.indicatorFraction)-.5)<.05,'Live range not updated');
   await click('Apply layout');
   const node=get(window.applied.root,'indicator.cpu.load');
   check(node?.indicator?.shape==='ring'&&node.indicator.thickness===10&&node.indicator.max===72&&node.indicator.thresholds[0]?.value===20,'Indicator settings not persisted '+JSON.stringify(node?.indicator));
   await click('Size & position');await change('Indicator style','Segmented bar');
   check(gauge()?.querySelectorAll('[data-indicator-segment]').length===16,'Segmented bar not painted');
   await click('Style');await adjust('Segments',12);await adjust('Segment gap (px)',3);
   check(gauge()?.querySelectorAll('[data-indicator-segment]').length===12,'Count did not update');
   check(gauge()?.querySelectorAll('[data-indicator-fill]').length===Math.round(Number(gauge().dataset.indicatorFraction)*12),'Lit count incorrect');
   await click('Apply layout');
   let segmented=get(window.applied.root,'indicator.cpu.load');
   check(segmented.indicator.shape==='segmented'&&segmented.indicator.segmentCount===12&&segmented.indicator.segmentGap===3,'Segment settings not persisted');
   await click('Size & position');await change('Indicator style','Radial segments');
   check(gauge()?.getAttribute('width')==='72'&&gauge()?.querySelectorAll('[data-indicator-segment] path:not([data-indicator-fill])').length===12,'Radial segment paths missing');
   await click('Apply layout');segmented=get(window.applied.root,'indicator.cpu.load');
   check(segmented.indicator.shape==='radial-segments'&&segmented.indicator.segmentCount===12&&segmented.indicator.segmentGap===3,'Radial settings not retained');
   await click('Style');await change('Fill style','Gradient');await change('Gradient colors','3 colors');await click('Apply layout');
   const saved=get(window.applied.root,'indicator.cpu.load');
   check(saved.indicator.gradient.colors.length===3,'Gradient colors not saved');
   await click('More');await click('Duplicate reading');
   check(document.querySelectorAll('[data-metric-indicator="indicator.cpu.load"]').length===2,'Indicator duplicate failed');
   await click('Undo');check(document.querySelectorAll('[data-metric-indicator="indicator.cpu.load"]').length===1,'Undo duplicate failed');
   const readRaster=async(shape,reading,reverse=false,tiny=false)=>{
    window.renderGradient(shape,reading,reverse,tiny);await settle();
    const svg=q('#gradient-specimen svg').cloneNode(true);svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
    check(!/NaN|Infinity/.test(svg.outerHTML),'Invalid gradient geometry');
    const canvas=document.createElement('canvas');canvas.width=Number(svg.getAttribute('width'));canvas.height=Number(svg.getAttribute('height'));
    const img=new Image(),url=URL.createObjectURL(new Blob([svg.outerHTML],{type:'image/svg+xml'}));
    await new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail;img.src=url});const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);URL.revokeObjectURL(url);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data,count=[0,0,0];
    for(let i=0;i<pixels.length;i+=4)for(let c=0;c<3;c++)if(pixels[i+3]>128&&pixels[i+c]>115&&pixels[i+c]>pixels[i+(c+1)%3]+20&&pixels[i+c]>pixels[i+(c+2)%3]+20)count[c]++;
    return count;
   };
   for(const shape of ['horizontal','vertical','ring','semicircle','segmented','radial-segments']){
    const full=await readRaster(shape,'100%'),half=await readRaster(shape,'40%'),reverse=await readRaster(shape,'40%',true),missing=await readRaster(shape,'--');
    check(full.every(n=>n>10),shape+' missing gradient colors '+full);
    check(half[0]>10&&half[1]>10&&half[2]===0,shape+' partial fraction color wrong '+half);
    check(reverse[2]>10&&reverse[1]>10&&reverse[0]===0,shape+' reverse fraction color wrong '+reverse);
    check(missing.every(n=>n===0),shape+' missing reading drew a gradient '+missing);
    await readRaster(shape,'75%',false,true);
   }
   document.body.dataset.result='PASS Add indicator, all segment shapes/count/gap, live thresholds, data bounds, Apply, Duplicate, Undo, gradient persistence, pixel colors across six shapes';
  }catch(e){document.body.dataset.result='FAIL '+e.message}
 };
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-indicators-'));const html=path.join(dir,'editor.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
 if(process.argv[2]==='--emit'){console.log(html);return}
 if(process.env.CLAW_ICONS_FIXTURE){fs.copyFileSync(html,process.env.CLAW_ICONS_FIXTURE)}
 try{
  const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
  const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size=1280,800','--virtual-time-budget=15000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Metric indicators browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exit(1)});
