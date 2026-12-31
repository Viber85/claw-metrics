const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('node:child_process'),esbuild=require('esbuild');
const fixture=`
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ModularHud,initialData} from './src/modular/Hud';
import {gradientDefault} from './src/modular/gradient-spec';
import {group,metric} from './src/modular/model';
import {previewFontCSS} from './src/modular/preview-fonts';
const gradient=gradientDefault('#FF0000','#0000FF'),outline={width:2,color:'#00FF00'};
const battery=(id,x,y,extra={})=>metric('battery.value',{id,freeX:x,freeY:y,...extra});
const rows=[
 battery('reserved',20,20),battery('fit',20,60,{textWidthMode:'fit'}),
 metric('gpu.label',{id:'neighbor',freeX:68,freeY:60}),
 battery('left',200,20,{textWidthMode:'fit',textAlignment:'left',minWidth:100,paddingLeft:3,paddingRight:7}),
 battery('center',200,60,{textWidthMode:'fit',textAlignment:'center',minWidth:100,paddingLeft:3,paddingRight:7}),
 battery('right',200,100,{textWidthMode:'fit',textAlignment:'right',minWidth:100,paddingLeft:3,paddingRight:7,fillGradient:gradient,textOutline:outline}),
 battery('reserved-right',200,140,{textAlignment:'right',minWidth:100}),
 metric('cpu.label',{id:'label',freeX:200,freeY:180,textAlignment:'right',minWidth:100}),
 metric('fps.value',{id:'fps',freeX:20,freeY:110,textWidthMode:'fit'}),
 metric('fps.value',{id:'fps-fixed',freeX:110,freeY:110,textWidthMode:'fit',textAlignment:'right',minWidth:70}),
 metric('fps.value',{id:'fps-stretch',freeX:20,freeY:160,textWidthMode:'fit',textSize:{width:80,height:20},fillGradient:gradient,textOutline:outline}),
 metric('battery.time',{id:'plug',freeX:20,freeY:200,textWidthMode:'fit',textAlignment:'right',minWidth:80}),
 metric('battery.time',{id:'plug-fit',freeX:20,freeY:240,textWidthMode:'fit'}),
 metric('battery.time',{id:'plug-reserve',freeX:120,freeY:240}),
 battery('stretch',350,20,{textWidthMode:'fit',textAlignment:'right',minWidth:100,textSize:{width:70,height:40},fillGradient:gradient,textOutline:outline})
];
const layout={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:group('Overlay',rows,{free:true})};
const s={enabled:true,fontsize:26,sans:true,font_weight:'regular',colors:{text:'FFFFFF',gpu:'FFFFFF',cpu:'FFFFFF',fps_value:'FFFFFF'},unit_superscript:true,rounding:0,background:{color:'000000',mode:'solid',stops:[],outline_enabled:false},opacity:100};
const root=createRoot(document.getElementById('root'));
const show=(battery='79%',fps='99',plugged=false)=>flushSync(()=>root.render(<><style>{previewFontCSS}</style><ModularHud layout={layout} settings={s} data={{...initialData,liveReadings:{'battery.value':battery,'fps.value':fps,'gpu.label':'GPU','cpu.label':'CPU','battery.time':plugged?'':'02:15','battery.plugged':plugged?'1':'0'}}} selected="" onSelect={()=>{}} editing={false}/></>));
const settle=()=>new Promise(r=>setTimeout(r,90));
(async()=>{
 try{
  show();await document.fonts.ready;await settle();await settle();
  const q=(id,sel='')=>document.querySelector('[data-node-id="'+id+'"] '+sel);
  const box=(id,sel='')=>q(id,sel).getBoundingClientRect();
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const eq=(x,y)=>Math.abs(x-y)<.2;
  const reading=id=>q(id,'[data-text-paint]')??q(id,'span:not([aria-hidden])');
  const fit=box('fit'),reserved=box('reserved'),neighbor=box('neighbor'),fps=box('fps');
  check(fit.width<reserved.width-3,'Fit retains hidden battery width '+fit.width+' / '+reserved.width);
  check(!q('fit','[aria-hidden]'),'Fit retains hidden reading reservation');
  check(eq(box('left').width,110)&&eq(box('center').width,110)&&eq(box('right').width,110),'Padding or minimum width lost');
  for(const [id,p] of [['left',0],['center',.5],['right',1]]){
   const b=box(id),glyph=reading(id).getBoundingClientRect();
   check(eq(glyph.left,b.left+3+(100-glyph.width)*p),id+' wrong alignment '+JSON.stringify([b.toJSON(),glyph.toJSON()]));
  }
  const aligned=q('reserved-right','span[style*="position: absolute"]'),rect=box('reserved-right'),ink=aligned.firstElementChild.getBoundingClientRect();
  check(eq(ink.right,rect.right),'Reserved right alignment failed');
  check(eq(reading('label').getBoundingClientRect().right,box('label').right),'Label right alignment failed');
  check(eq(box('fps-fixed','svg').right,box('fps-fixed').right),'FPS alignment failed');
  check(eq(box('stretch','[data-text-size]').right,box('stretch').right)&&eq(box('stretch','[data-text-size]').width,70),'Deformed text box/minwidth not retained');
  check(q('right','[data-text-outline]')&&q('right','[data-text-paint]'),'Gradient/outline missing');
  check(q('fps-stretch','[data-fps-ink] pattern image')&&q('fps-stretch','[data-fps-ink] g[stroke]'),'FPS gradient/outline missing');
  show('100%','100',true);
  check(eq(box('fps-stretch','[data-fps-ink]').width,80)&&eq(box('fps-stretch','[data-fps-ink]').height,20),'Deformed FPS must retain exact dimensions in the live update commit');
  check(eq(box('stretch','[data-text-paint]').width,70)&&eq(box('stretch','[data-text-paint]').height,40),'Deformed reading must retain its exact dimensions in the live update commit');
  await settle();await settle();
  check(box('fit').width>fit.width+3,'100% did not expand');
  check(eq(box('reserved').width,reserved.width),'Old reserved width changed');
  check(eq(box('neighbor').left,neighbor.left),'Fit unexpectedly moved authored neighboring element');
  check(box('fps').width>fps.width+2,'3 digit FPS did not grow');
  check(eq(box('fps-stretch','[data-fps-ink]').width,80)&&eq(box('fps-stretch','[data-fps-ink]').height,20),'Deformed FPS changed dimensions on live digits '+JSON.stringify([box('fps-stretch','[data-fps-ink]').toJSON(),box('fps-stretch','[data-text-size-ink]').toJSON(),getComputedStyle(q('fps-stretch','[data-text-size-ink]')).transform,q('fps-stretch','[data-fps-ink]').outerHTML.slice(0,200)]));
  check(box('plug-fit').width<box('plug-reserve').width,'Plug fit still reserves the timer width');
  check(eq(box('plug','span').right,box('plug').right),'Plug icon alignment missing');
  document.body.dataset.result='PASS fit 79→100%, FPS 99→100, explicit padding/minimum width, left/center/right, gradient/outline, stretched box, plug, fixed coordinates';
 }catch(e){document.body.dataset.result='FAIL '+e.message}
})();
`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-text-width-'));
try{
 const app=esbuild.buildSync({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:fixture},bundle:true,jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const html=path.join(dir,'fixture.html');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0}.modular-hud{width:max-content}.hud-node{white-space:nowrap;min-width:0;box-sizing:border-box}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>');
 const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
 const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--window-size=1280,800','--virtual-time-budget=5000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',timeout:60000,maxBuffer:16000000,stdio:['ignore','pipe','pipe']});
 const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Browser test did not finish');console.log(result);
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100})}
