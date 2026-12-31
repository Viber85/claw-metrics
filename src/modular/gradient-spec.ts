// SPDX-License-Identifier: GPL-3.0-only
// Detached, bounded data model; no arbitrary CSS, SVG or image URLs are accepted.
export const gradientTypes=['linear','radial','angle','reflected','diamond'] as const;
export type GradientType=typeof gradientTypes[number];
export type GradientColorStop={position:number;color:string;midpoint?:number};
export type GradientOpacityStop={position:number;opacity:number;midpoint?:number};
export type GradientSpec={
 type:GradientType;colors:GradientColorStop[];opacity:GradientOpacityStop[];
 angle:number;scale:number;offsetX:number;offsetY:number;
 // Optional ellipse/diamond secondary axis relative to the original aspect.
 aspect?:number;
 reverse:boolean;repeat:boolean;interpolation:'linear'|'smooth';dither:boolean;
};
export const MAX_GRADIENT_STOPS=16;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const finite=(v:unknown,min:number,max:number):number=>{
 if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw new Error('Invalid gradient number');
 return v;
};
const record=(v:unknown):Record<string,unknown>=>{
 if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid gradient object');
 return v as Record<string,unknown>;
};
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw new Error('Invalid gradient flag');return v;};
const hex=(v:unknown):string=>{if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))throw new Error('Invalid gradient color');return v;};
function stops<T extends GradientColorStop|GradientOpacityStop>(v:unknown,read:(s:Record<string,unknown>)=>T):T[]{
 if(!Array.isArray(v)||v.length<2||v.length>MAX_GRADIENT_STOPS)throw new Error('Invalid gradient stops');
 const result=v.map(s=>read(record(s)));
 if(result[0].position!==0||result[result.length-1].position!==100||result.some((s,i)=>i>0&&s.position<=result[i-1].position))throw new Error('Gradient stops must be strictly sorted from 0 to 100');
 return result;
}
const point=(s:Record<string,unknown>)=>({position:finite(s.position,0,100),...(s.midpoint===undefined?{}:{midpoint:finite(s.midpoint,1,99)})});
export function validateGradient(v:unknown):GradientSpec{
 const s=record(v);
 if(!gradientTypes.includes(s.type as GradientType)||!['linear','smooth'].includes(s.interpolation as string))throw new Error('Invalid gradient type');
 return {
  type:s.type as GradientType,
  colors:stops(s.colors,c=>({...point(c),color:hex(c.color)})),
  opacity:stops(s.opacity,c=>({...point(c),opacity:finite(c.opacity,0,100)})),
  angle:finite(s.angle,-180,360),scale:finite(s.scale,1,400),
  ...(s.aspect===undefined?{}:{aspect:finite(s.aspect,25,400)}),
  offsetX:finite(s.offsetX,-100,100),offsetY:finite(s.offsetY,-100,100),
  reverse:bool(s.reverse),repeat:bool(s.repeat),
  interpolation:s.interpolation as GradientSpec['interpolation'],dither:bool(s.dither),
 };
}
export function gradientDefault(startColor='#5E6AD2',endColor='#A1D678',angle=0):GradientSpec{
 return validateGradient({type:'linear',colors:[{position:0,color:startColor},{position:100,color:endColor}],
  opacity:[{position:0,opacity:100},{position:100,opacity:100}],angle,scale:100,offsetX:0,offsetY:0,
  reverse:false,repeat:false,interpolation:'linear',dither:false});
}
type Channels=[number,number,number,number];
const colorsRGB=(c:string)=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
function blendFraction(t:number,midpoint:number,mode:GradientSpec['interpolation']){
 if(t<=0||t>=1)return t;
 const m=midpoint/100;
 // The midpoint is the point at which the two adjacent stops contribute equally.
 const z=midpoint===50?t:Math.pow(t,Math.log(.5)/Math.log(m));
 return mode==='smooth'?z*z*(3-2*z):z;
}
function stopPair<T extends GradientColorStop|GradientOpacityStop>(stops:T[],p:number,mode:GradientSpec['interpolation']):[T,T,number]{
 let i=0;
 while(i+2<stops.length&&stops[i+1].position<p)i++;
 const a=stops[i],b=stops[i+1];
 return [a,b,blendFraction(clamp((p-a.position)/(b.position-a.position),0,1),a.midpoint??50,mode)];
}
function rawSample(spec:GradientSpec,position:number):Channels{
 const p=spec.reverse?100-clamp(position,0,100):clamp(position,0,100);
 const [a,b,t]=stopPair(spec.colors,p,spec.interpolation);
 const [oa,ob,ot]=stopPair(spec.opacity,p,spec.interpolation);
 const ac=colorsRGB(a.color),bc=colorsRGB(b.color);
 return [...ac.map((v,i)=>v+(bc[i]-v)*t),(oa.opacity+(ob.opacity-oa.opacity)*ot)/100] as Channels;
}
const asHex=(channels:number[])=>'#'+channels.slice(0,3).map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase();
export function sampleGradient(spec:GradientSpec,position:number):{color:string;opacity:number}{
 const c=rawSample(spec,position);
 return {color:asHex(c),opacity:c[3]*100};
}
export function gradientStops(spec:GradientSpec):{position:number;color:string;opacity:number}[]{
 // Preserve every exact position; subdivide non-linear segments so midpoint/smooth
 // rendering remains accurate using ordinary browser SVG linear/radial gradients.
 const positions=new Set<number>([0,100]);
 for(const list of [spec.colors,spec.opacity]){
  for(let i=0;i<list.length;i++){
   const a=list[i],b=list[i+1];
   positions.add(a.position);
   if(b&&(spec.interpolation==='smooth'||(a.midpoint??50)!==50)){
    positions.add(a.position+(b.position-a.position)*(a.midpoint??50)/100);
    for(let k=1;k<16;k++)positions.add(a.position+(b.position-a.position)*k/16);
   }
  }
 }
 return [...positions].map(p=>spec.reverse?100-p:p).sort((a,b)=>a-b).map(position=>({position,...sampleGradient(spec,position)}));
}
// Renderer: cached vector SVG for 4 analytic gradient types; bounded raster for
// conic and explicit dithering, with a vector sector fallback outside a browser.
const pi=Math.PI;
const mod=(a:number,b:number)=>((a%b)+b)%b;
const fmt=(n:number)=>String(Number(n.toFixed(5)));
function geometry(s:GradientSpec,w:number,h:number){
 const rad=s.angle*pi/180,cos=Math.cos(rad),sin=Math.sin(rad),scale=s.scale/100;
 const cx=w*(.5+s.offsetX/100),cy=h*(.5+s.offsetY/100),half=(Math.abs(w*cos)+Math.abs(h*sin))*scale/2;
 const aspect=s.type==='radial'||s.type==='diamond'?(s.aspect??100)/100:1;
 return {cx,cy,cos,sin,half,rx:w*scale/2,ry:h*scale*aspect/2,rad,scale};
}
function samplePosition(s:GradientSpec,w:number,h:number,x:number,y:number,g=geometry(s,w,h)){
 const dx=x-g.cx,dy=y-g.cy,localX=dx*g.cos+dy*g.sin,localY=-dx*g.sin+dy*g.cos;
 let t:number;
 if(s.type==='linear')t=.5+localX/(2*g.half);
 else if(s.type==='reflected')t=Math.abs(localX/g.half);
 else if(s.type==='radial')t=Math.hypot(localX/g.rx,localY/g.ry);
 else if(s.type==='diamond')t=Math.abs(localX/g.rx)+Math.abs(localY/g.ry);
 else t=mod(Math.atan2(dy,dx)-g.rad,2*pi)/(2*pi*g.scale);
 return 100*(s.repeat?mod(t,1):clamp(t,0,1));
}
function vectorImage(s:GradientSpec,w:number,h:number,pad:number){
 const g=geometry(s,w,h),box=[-pad,-pad,w+2*pad,h+2*pad].map(fmt).join(' ');
 const stops=gradientStops(s).map(c=>`<stop offset="${fmt(c.position/100)}" stop-color="${c.color}" stop-opacity="${fmt(c.opacity/100)}"/>`).join('');
 const spread=s.repeat?'repeat':'pad';
 const transform=`translate(${fmt(g.cx)} ${fmt(g.cy)}) rotate(${fmt(s.angle)})`;
 const limits=4+(w+h+Math.abs(g.cx)+Math.abs(g.cy)+pad*4)/Math.min(g.half,g.rx,g.ry);
 let defs='',body='';
 if(s.type==='linear'){
  defs=`<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${fmt(g.cx-g.cos*g.half)}" y1="${fmt(g.cy-g.sin*g.half)}" x2="${fmt(g.cx+g.cos*g.half)}" y2="${fmt(g.cy+g.sin*g.half)}" spreadMethod="${spread}">${stops}</linearGradient>`;
  body=`<rect x="${-pad}" y="${-pad}" width="${w+2*pad}" height="${h+2*pad}" fill="url(#g)"/>`;
 }else if(s.type==='radial'){
  defs=`<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="${transform} scale(${fmt(g.rx)} ${fmt(g.ry)})" spreadMethod="${spread}">${stops}</radialGradient>`;
  body=`<rect x="${-pad}" y="${-pad}" width="${w+2*pad}" height="${h+2*pad}" fill="url(#g)"/>`;
 }else if(s.type==='reflected'){
  defs=`<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="0" spreadMethod="${spread}">${stops}</linearGradient>`;
  body=`<g transform="${transform} scale(${fmt(g.half)})"><rect y="${fmt(-limits)}" width="${fmt(limits)}" height="${fmt(2*limits)}" fill="url(#g)"/><rect transform="scale(-1 1)" y="${fmt(-limits)}" width="${fmt(limits)}" height="${fmt(2*limits)}" fill="url(#g)"/></g>`;
 }else if(s.type==='diamond'){
  // Four local quadrants: the .5/.5 gradient vector yields |x|+|y|.
  defs=`<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2=".5" y2=".5" spreadMethod="${spread}">${stops}</linearGradient>`;
  body=`<g transform="${transform} scale(${fmt(g.rx)} ${fmt(g.ry)})">`+[[1,1],[-1,1],[1,-1],[-1,-1]].map(([x,y])=>`<rect transform="scale(${x} ${y})" width="${fmt(limits)}" height="${fmt(limits)}" fill="url(#g)"/>`).join('')+'</g>';
 }else{
  // DOM-free fallback for export/test contexts where a canvas cannot be made.
  // All sectors meet precisely at the same center; bounded half-degree resolution.
  const radius=w+h+Math.abs(g.cx)+Math.abs(g.cy)+pad*4,count=720;
  const point=(a:number)=>fmt(g.cx+Math.cos(a)*radius)+' '+fmt(g.cy+Math.sin(a)*radius);
  body=Array.from({length:count},(_,i)=>{
   const a=g.rad+i*2*pi/count,b=g.rad+(i+1)*2*pi/count,portion=(i+.5)/count/g.scale;
   const c=sampleGradient(s,100*(s.repeat?mod(portion,1):clamp(portion,0,1)));
   return `<path d="M${fmt(g.cx)} ${fmt(g.cy)} L${point(a)} L${point(b)} Z" fill="${c.color}" fill-opacity="${fmt(c.opacity/100)}"/>`;
  }).join('');
 }
 return 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w+2*pad}" height="${h+2*pad}" viewBox="${box}" preserveAspectRatio="none"><defs>${defs}</defs>${body}</svg>`);
}
// Ordered dithering changes RGB quantization only, never the independent alpha.
// Rasterize only for conic or requested dithering; use a fixed sample lookup and
// cap total pixels. Cached URL avoids work on subsequent telemetry renders.
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
function rasterImage(s:GradientSpec,w:number,h:number,pad:number):string|undefined{
 if(typeof document==='undefined')return;
 try {
  const cw=w+2*pad,ch=h+2*pad,max=Math.max(cw,ch);
  const a=Math.max(16,Math.min(384,Math.ceil(cw/max*384)));
  const b=Math.max(16,Math.min(384,Math.ceil(ch/max*384)));
  const canvas=document.createElement('canvas');canvas.width=a;canvas.height=b;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const image=ctx.createImageData(a,b),g=geometry(s,w,h);
  const count=2048,lut=Array.from({length:count+1},(_,i)=>rawSample(s,i/count*100));
  for(let j=0;j<b;j++)for(let i=0;i<a;i++){
   const p=samplePosition(s,w,h,(i+.5)/a*cw-pad,(j+.5)/b*ch-pad,g)*count/100;
   const n=Math.min(count-1,Math.floor(p)),f=p-n,left=lut[n],right=lut[n+1],k=4*(j*a+i);
   const shift=s.dither?(bayer[(j%4)*4+i%4]+.5)/16-.5:0;
   for(let c=0;c<3;c++)image.data[k+c]=Math.round(left[c]*(1-f)+right[c]*f+shift);
   image.data[k+3]=Math.round(255*(left[3]*(1-f)+right[3]*f));
  }
  ctx.putImageData(image,0,0);
  return canvas.toDataURL('image/png');
 }catch{return;}
}
const cache=new Map<string,string>();
let cacheBytes=0;
// At most two gradients per each of the 96 layout nodes; hard byte cap also
// bounds the aggregate cache when gradients rasterize to larger PNGs.
const CACHE_ENTRIES=192,CACHE_BYTES=12*1024*1024;
function dimension(v:number){return Number.isFinite(v)?clamp(Math.round(v*100)/100,1,4096):256;}
export function gradientImage(spec:GradientSpec,width=256,height=256,padding=0):string{
 const w=dimension(width),h=dimension(height),pad=Number.isFinite(padding)?clamp(padding,0,200):0;
 const key=JSON.stringify(spec)+'|'+w+'|'+h+'|'+pad;
 const hit=cache.get(key);
 if(hit!==undefined){cache.delete(key);cache.set(key,hit);return hit;}
 const s=validateGradient(spec);
 const image=((s.dither||s.type==='angle')?rasterImage(s,w,h,pad):undefined)??vectorImage(s,w,h,pad);
 if(image.length<=CACHE_BYTES){
  cache.set(key,image);cacheBytes+=image.length;
  while(cache.size>CACHE_ENTRIES||cacheBytes>CACHE_BYTES){const first=cache.keys().next().value!;cacheBytes-=cache.get(first)!.length;cache.delete(first);}
 }
 return image;
}
export function gradientCss(spec:GradientSpec,width=256,height=256):string{
 return 'url("'+gradientImage(spec,width,height)+'")';
}
