// Actual Chromium verifies gradient glyph fill and real ink outline, not box borders.
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
const fixture=`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {ModularHud,initialData} from './src/modular/Hud';
import {gradientDefault} from './src/modular/gradient-spec';
import {group,metric} from './src/modular/model';
const grad=gradientDefault('#FF0000','#0000FF'),outline={width:3,color:'#00FF00'};
const label=metric('cpu.label',{id:'label',freeX:20,freeY:90,color:'#FFFFFF',fillGradient:grad,textOutline:outline});
const reading=metric('gpu.load',{id:'reading',freeX:230,freeY:90,color:'#FFFFFF',fillGradient:grad,textOutline:outline});
const fps=metric('fps.value',{id:'fps',freeX:430,freeY:90,color:'#FFFFFF',fillGradient:grad,textOutline:outline});
const text=metric('custom.text',{id:'text',freeX:20,freeY:200,width:260,height:85,color:'#FFFFFF',fillGradient:grad,textOutline:outline,customText:{content:'HELLO',size:64,spacing:0,alignment:'left',opacity:100}});
const plain=metric('cpu.label',{id:'plain',freeX:300,freeY:200,color:'#FFFFFF',textOutline:outline});
const badge=group('Badge',[metric('custom.text',{id:'badge-text',width:200,height:45,customText:{content:'BADGE',size:22,spacing:0,alignment:'center',opacity:100},color:'#FFFFFF'})],{id:'badge',freeX:20,freeY:20,background:'#FF0000',backgroundGradient:gradientDefault('#FFFF00','#00FFFF'),opacity:50,outline:true,outlineColor:'#FFFFFF',outlineWidth:2,outlineOpacity:100,cornerRadius:5});
const layout={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:group('Overlay',[badge,label,reading,fps,text,plain],{free:true})};
const s={enabled:true,fontsize:48,sans:false,font_weight:'regular',colors:{text:'FFFFFF',cpu:'FFFFFF',fps_value:'FFFFFF'},unit_superscript:true,rounding:0,background:{color:'000000',mode:'solid',stops:[],outline_enabled:false},opacity:100};
createRoot(document.getElementById('root')!).render(<ModularHud layout={layout} settings={s} data={initialData} selected="" onSelect={()=>{}} editing={false}/>);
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
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-text-render-'));
try{
 const app=esbuild.buildSync({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:fixture},bundle:true,jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const html=path.join(dir,'fixture.html'),png=path.join(dir,'fixture.png');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#202020;color:#fff}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>');
 execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--window-size=700,350','--virtual-time-budget=3000','--user-data-dir='+path.join(dir,'profile'),'--screenshot='+png,'file://'+html],{timeout:60000,stdio:['ignore','pipe','pipe']});
 const p=pixels(fs.readFileSync(png));
 const count=(r,f)=>{let n=0;for(let y=r[1];y<r[3];y++)for(let x=r[0];x<r[2];x++)if(f(...p(x,y)))n++;return n};
 const green=(r,g,b)=>g>160&&g>r*1.5&&g>b*1.5,red=(r,g,b)=>r>120&&r>g*1.5&&r>b*1.15,blue=(r,g,b)=>b>120&&b>g*1.5&&b>r*1.15;
 for(const [name,region] of [['metric label',[15,80,150,155]],['value and unit',[220,80,350,155]],['FPS SVG',[420,75,520,155]],['custom text',[15,190,290,285]]]){
  assert.ok(count(region,green)>100,name+' glyph stroke missing');
  assert.ok(count(region,red)>20&&count(region,blue)>20,name+' gradient fill missing');
 }
 const plain=[295,190,440,275];assert.ok(count(plain,green)>100&&count(plain,(r,g,b)=>Math.min(r,g,b)>210)>100,'Solid text fill was eaten by stroke');
 for(const [x,y] of [[15,90],[20,90],[230,90],[425,145],[15,203],[295,200]])assert.deepEqual(p(x,y),[32,32,32],'Unexpected bounding box outline');
 const left=p(30,55),right=p(210,55);
 assert.ok(left[0]>110&&left[2]<55&&right[0]<55&&right[2]>110,'Group gradient missing or incorrect opacity');
 assert.ok(left[1]>120&&left[1]<180&&right[1]>120&&right[1]<180,'Group opacity not respected');
 assert.ok(Math.max(...p(25,20))>220,'Opaque border no longer independent of fill opacity');
 console.log('PASS real Chromium: group background gradient + independent opacity/border; actual outlined metric label/value/unit, FPS SVG and custom text glyphs with solid/gradient fills');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
