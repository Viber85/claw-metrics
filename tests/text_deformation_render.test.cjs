// Actual Chromium verifies independent deformation of visible gradient/outline glyphs and FPS reservation.
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
const fixture=`

import React from 'react';
import {createRoot} from 'react-dom/client';
import {ModularHud,initialData} from './src/modular/Hud';
import {gradientDefault} from './src/modular/gradient-spec';
import {group,metric} from './src/modular/model';
const grad=gradientDefault('#FF0000','#0000FF'),outline={width:2,color:'#00FF00'};
const customGrad={...grad,colors:[{position:0,color:'#FF0000'},{position:35,color:'#0000FF'},{position:100,color:'#0000FF'}]};
const custom=(id,x,y,w,h)=>metric('custom.text',{id,freeX:x,freeY:y,width:200,height:45,textSize:{width:w,height:h},color:'#FFFFFF',fillGradient:customGrad,textOutline:outline,customText:{content:'WIDE',size:34,spacing:0,alignment:'left',opacity:100}});
const wide=custom('wide',20,30,300,24),tall=custom('tall',350,30,100,150);
const fps=metric('fps.value',{id:'fps',freeX:20,freeY:130,textSize:{width:180,height:65},fillGradient:grad,textOutline:outline});
const label=metric('gpu.label',{id:'label',freeX:230,freeY:130,textSize:{width:85,height:35},fillGradient:grad,textOutline:outline});
const plug=metric('battery.time',{id:'plug',freeX:480,freeY:130,textSize:{width:100,height:10}});
const layout={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:group('Overlay',[wide,tall,fps,label,plug],{free:true})};
const s={enabled:true,fontsize:48,sans:false,font_weight:'regular',colors:{text:'FFFFFF',cpu:'FFFFFF',gpu:'FFFFFF',fps_value:'FFFFFF'},unit_superscript:true,rounding:0,background:{color:'000000',mode:'solid',stops:[],outline_enabled:false},opacity:100};
const root=createRoot(document.getElementById('root'));
const show=value=>root.render(<ModularHud layout={layout} settings={s} data={{...initialData,liveReadings:{'fps.value':value,'gpu.label':'GPU','battery.plugged':'1','battery.time':''}}} selected="" onSelect={()=>{}} editing={false}/>);
show('84');
const settle=()=>new Promise(r=>setTimeout(r,80));
(async()=>{
 try{
  const q=(id,selector='')=>document.querySelector('[data-node-id="'+id+'"] '+selector);
  for(let i=0;i<60&&!q('fps','[data-text-size-ink]');i++)await settle();
  await document.fonts.ready;await settle();await settle();
  const dimensions=()=>{const r=q('fps','[data-text-size]').getBoundingClientRect(),ink=q('fps','[data-fps-ink]').getBoundingClientRect(),matrix=new DOMMatrix(getComputedStyle(q('fps','[data-text-size-ink]')).transform);return {w:r.width,h:r.height,iw:ink.width,ih:ink.height,x:matrix.a,y:matrix.d,neighbor:q('label','[data-text-size]').getBoundingClientRect().x}};
  const a=dimensions();show('123');await settle();await settle();const b=dimensions();
  const eq=(x,y)=>Math.abs(x-y)<.15;
  if(!eq(a.w,180)||!eq(b.w,a.w)||!eq(b.h,a.h)||!eq(a.x,b.x)||!eq(a.y,b.y)||b.iw<=a.iw*1.25||!eq(a.neighbor,b.neighbor))throw Error('FPS three-digit envelope drift '+JSON.stringify([a,b]));
  const pm=new DOMMatrix(getComputedStyle(q('plug','[data-text-size-ink]')).transform);
  if(!eq(pm.a,pm.d))throw Error('Plug icon proportions distorted');
  document.body.dataset.result='PASS';
 }catch(e){document.body.dataset.result='FAIL '+e.message}
})();
`;
function pixels(buf){
 assert.ok(buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
 let off=8,width,height,bpp,chunks=[];
 while(off<buf.length){
  const n=buf.readUInt32BE(off),type=buf.toString('ascii',off+4,off+8),d=buf.subarray(off+8,off+8+n);off+=12+n;
  if(type==='IHDR'){width=d.readUInt32BE(0);height=d.readUInt32BE(4);assert.equal(d[8],8);assert.ok(d[9]===2||d[9]===6,'Expected RGB/RGBA screenshot');bpp=d[9]===2?3:4;assert.equal(d[12],0);}
  if(type==='IDAT')chunks.push(d);
 }
 const stride=width*bpp,raw=zlib.inflateSync(Buffer.concat(chunks)),out=Buffer.alloc(height*stride);
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<height;y++){
  const filter=raw[y*(stride+1)];assert.ok(filter<5);
  for(let x=0;x<stride;x++){
   const k=y*stride+x,a=x>=bpp?out[k-bpp]:0,b=y?out[k-stride]:0,c=y&&x>=bpp?out[k-stride-bpp]:0;
   out[k]=(raw[y*(stride+1)+x+1]+[0,a,b,(a+b)>>1,paeth(a,b,c)][filter])&255;
  }
 }
 return (x,y)=>[...out.subarray((y*width+x)*bpp,(y*width+x)*bpp+3)];
}
const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-text-deform-pixels-'));
try{
 const app=esbuild.buildSync({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:fixture},bundle:true,jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const html=path.join(dir,'fixture.html'),png=path.join(dir,'fixture.png');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#202020;color:#fff}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>');
 const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--window-size=640,300','--virtual-time-budget=3000','--user-data-dir='+path.join(dir,'profile'),'--screenshot='+png,'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:12000000,timeout:60000,stdio:['ignore','pipe','pipe']});
 const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.equal(result,'PASS',result||'Live FPS reservation test did not finish');
 const p=pixels(fs.readFileSync(png));
 const green=(r,g,b)=>g>145&&g>r*1.5&&g>b*1.5,red=(r,g,b)=>r>110&&r>g*1.5&&r>b*1.15,blue=(r,g,b)=>b>110&&b>g*1.5&&b>r*1.15;
 function ink(r){let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,colors=[0,0,0];for(let y=r[1];y<r[3];y++)for(let x=r[0];x<r[2];x++){const c=p(x,y);const flags=[green(...c),red(...c),blue(...c)];if(!flags.some(Boolean))continue;flags.forEach((v,i)=>{if(v)colors[i]++});x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)}return {width:x1-x0+1,height:y1-y0+1,colors}}
 const a=ink([10,15,340,110]),b=ink([340,15,475,190]);
 assert.ok(a.width>b.width*2.7&&b.height>a.height*4,'Actual glyph pixels did not stretch independently '+JSON.stringify([a,b]));
 for(const [name,r] of [['wide',a],['tall',b],['FPS',ink([10,115,220,210])],['label',ink([220,115,330,190])]])assert.ok(r.colors.every(n=>n>10),name+' gradient or glyph outline missing '+JSON.stringify(r));
 console.log('PASS real Chromium: independently distorted glyph pixels and preserved gradient/outline, 2→3 digit FPS envelope and neighbour position, proportional plug icon');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
