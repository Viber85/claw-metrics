// Exercise actual Chromium painting, including SVG image patterns and opacity.
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process'),esbuild=require(path.resolve('node_modules/esbuild'));
const fixture=`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {gradientTypes,gradientDefault,gradientCss} from './src/modular/gradient-spec';
import {GradientPaintDef} from './src/modular/GradientPaint';
import {Graph} from './src/modular/Hud';
import {graphDefault} from './src/modular/model';
const color=gradientDefault('#FF0000','#0000FF');
const line=gradientDefault('#FF0000','#0000FF'),fill=gradientDefault('#00FF00','#FFFF00');
const presentation={...graphDefault('graph'),style:'dual',axis:'fixed',maxMs:33.3,thickness:3};
const live={graph:Array(30).fill(16.65)};
const types=[...gradientTypes.map(type=>({type})),{type:'radial',aspect:200},{type:'diamond',aspect:50}].map(shape=>({...color,...shape,opacity:[{position:0,opacity:100},{position:50,opacity:100},{position:100,opacity:20}]}));
createRoot(document.getElementById('root')).render(<div style={{display:'grid',gridTemplateColumns:'200px 200px 200px 200px',gap:0}}>
{types.map((s,i)=><React.Fragment key={i}><div style={{width:200,height:100,backgroundImage:gradientCss(s,200,100),backgroundSize:'100% 100%'}}/><svg width={200} height={100} viewBox="0 0 1000 1000" preserveAspectRatio="none"><defs><GradientPaintDef id={'f'+i} spec={s} width={200} height={100} viewWidth={1000} viewHeight={1000}/></defs><rect width={1000} height={1000} fill={'url(#f'+i+')'}/></svg><svg width={200} height={100} style={{overflow:'visible'}} viewBox="0 0 1000 1000" preserveAspectRatio="none"><defs><GradientPaintDef id={'s'+i} spec={s} width={200} height={100} viewWidth={1000} viewHeight={1000} padding={10}/></defs><rect x={100} y={100} width={800} height={800} fill="none" stroke={'url(#s'+i+')'} strokeWidth={10} vectorEffect="non-scaling-stroke"/></svg><div style={{width:200,height:100,backgroundImage:gradientCss({...s,dither:true},200,100),backgroundSize:'100% 100%'}}/></React.Fragment>)}
<Graph width={200} height={100} color="#101010" kind="dual" presentation={presentation} live={live}/>
<Graph width={200} height={100} color="#101010" kind="dual" presentation={presentation} live={live} strokeGradient={line} fillGradient={fill}/>
<Graph width={200} height={100} color="#101010" kind="bars" presentation={{...presentation,style:'bars'}} live={live} fillGradient={fill}/>
<Graph width={200} height={100} color="#101010" kind="framegen" presentation={{...presentation,maxFps:60}} live={{'graph.queued_fg':Array(30).fill(30)}} strokeGradient={line} fillGradient={fill}/>
</div>);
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
const near=(a,b,tol,msg)=>assert.ok(a.every((v,i)=>Math.abs(v-b[i])<=tol),msg+': '+a+' != '+b);
const browser=process.argv[2];assert.ok(browser,'Pass actual Chromium executable');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-grad-render-'));
try{
 const app=esbuild.buildSync({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:fixture},bundle:true,jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
 const html=path.join(dir,'fixture.html'),png=path.join(dir,'fixture.png');
 fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#fff}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>');
 execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--window-size=800,800','--virtual-time-budget=3000','--user-data-dir='+path.join(dir,'profile'),'--screenshot='+png,'file://'+html],{timeout:60000,stdio:['ignore','pipe','pipe']});
 const p=pixels(fs.readFileSync(png));
 for(let row=0;row<7;row++){
  const y=row*100;
  for(const [x,dy] of [[10,40],[50,60],[90,30],[120,70],[190,40]]){
   near(p(x,y+dy),p(200+x,y+dy),5,'CSS vs SVG gradient row '+row);
   near(p(x,y+dy),p(600+x,y+dy),10,'CSS vs dithered gradient row '+row);
  }
  near(p(20,y+40),p(420,y+40),8,'Gradient stroke left row '+row);
  near(p(180,y+40),p(580,y+40),8,'Gradient stroke right row '+row);
  near(p(500,y+50),[255,255,255],2,'Stroke interior unaffected');
 }
 // Linear starts red and ends translucent blue over white. Other modes center red.
 near(p(10,50),[241,0,13],5,'Linear left');
 assert.ok(p(190,50)[1]>170&&p(190,50)[2]>240,'Independent alpha at end');
 for(const row of [1,3,4])assert.ok(p(100,row*100+50)[0]>245,'Radial/reflected/diamond center red');
 // The stretched radial gradient is redder at a vertical offset; the
 // compressed diamond reaches its outer color/opacity earlier.
 assert.ok(p(100,510)[2]<p(100,110)[2]-25,'Radial secondary axis expands vertically');
 assert.ok(p(100,620)[2]>p(100,420)[2]+25,'Diamond secondary axis contracts vertically');
 // The graph uses the entire graph's coordinate space. Neither each bar
 // nor every line slice should restart the gradient at its own local bounds.
 for(const x of [200,600]){
  near(p(x+20,752),[229,0,26],18,'Graph gradient line left');
  near(p(x+180,752),[25,0,230],18,'Graph gradient line right');
  near(p(x+20,780),[26,255,0],10,'Independent fill left');
  near(p(x+180,780),[230,255,0],10,'Independent fill right');
  near(p(x+20,725),[255,255,255],2,'No gradient outside series area');
 }
 near(p(423,780),[30,255,0],10,'Histogram fill left');
 near(p(581,780),[231,255,0],10,'Histogram fill right');
 near(p(20,780),[202,202,202],8,'Legacy solid fill opacity retained');
 console.log('PASS real Chromium: gradients CSS and SVG fill/stroke, alpha, dithering; graph gradient line, area, histogram, SDK queued history, legacy fallback');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
