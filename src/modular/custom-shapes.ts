// SVG geometry uses a bounded, normalized 1000 × 1000 coordinate space.
// No imported SVG markup or arbitrary path commands are ever evaluated.
export type Point={x:number;y:number};
export type PathNode=Point & {mode:'corner'|'smooth'|'symmetric';incoming?:Point;outgoing?:Point};
export const shapes=['rectangle','rounded','ellipse','triangle','line','slanted','path'] as const;
export type ShapeKind=typeof shapes[number];
// The two legacy shape kinds remain valid for imported/saved artwork, but
// new artwork uses Rectangle with the same independent styling controls.
export const creatableShapes=['rectangle','ellipse','triangle','line'] as const;
export type ShapeSpec={kind:ShapeKind;fill:'solid'|'gradient'|'none';endColor:string;angle:number;radius:number;slant:number;cornerRadius?:number;lineCap?:'butt'|'round';closed:boolean;nodes?:PathNode[]};
export type TextSpec={content:string;size:number;spacing:number;alignment:'left'|'center'|'right';opacity:number};
export const shapeNames:Record<ShapeKind,string>={rectangle:'Rectangle',rounded:'Rounded rectangle',ellipse:'Ellipse',triangle:'Triangle',line:'Line',slanted:'Slanted',path:'Custom path'};
export const shapeDefault=(kind:ShapeKind='rectangle'):ShapeSpec=>({kind,fill:kind==='line'?'none':'solid',endColor:'#293677',angle:0,radius:12,slant:16,closed:kind!=='line',...(kind==='path'?{nodes:[corner(0,0),corner(1000,0),corner(1000,1000),corner(0,1000)]}:{})});
export const textDefault=():TextSpec=>({content:'PERFORMANCE',size:24,spacing:0,alignment:'left',opacity:100});
export const corner=(x:number,y:number):PathNode=>({x,y,mode:'corner'});
export const canRoundCorners=(kind:ShapeKind)=>kind!=='ellipse'&&kind!=='line';
export const shapeCornerRadius=(shape:ShapeSpec)=>shape.cornerRadius??(shape.kind==='rounded'?shape.radius:0);
export function customTransform(rotation=0,skew=0){return [rotation?'rotate('+rotation+'deg)':'',skew?'skewX('+skew+'deg)':''].filter(Boolean).join(' ')||undefined;}
export const MAX_PATH_NODES=64;
const clamp=(v:number,min=0,max=1000)=>Math.max(min,Math.min(max,v));
export const normalized=(p:Point):Point=>({x:clamp(p.x),y:clamp(p.y)});
const cp=(n:Point,x:number,y:number)=>({x:n.x+x,y:n.y+y});
const lerp=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
export function primitiveNodes(s:ShapeSpec,width:number,height:number):PathNode[]{
 if(s.kind==='path')return structuredClone(s.nodes??[]);
 if(s.kind==='line')return [corner(0,500),corner(1000,500)];
 if(s.kind==='triangle')return [corner(500,0),corner(1000,1000),corner(0,1000)];
 if(s.kind==='slanted'){const a=Math.min(450,Math.abs(Math.tan(s.slant*Math.PI/180)*height/width)*1000);return s.slant>=0?[corner(a,0),corner(1000,0),corner(1000-a,1000),corner(0,1000)]:[corner(0,0),corner(1000-a,0),corner(1000,1000),corner(a,1000)]}
 const k=.5522847498;
 if(s.kind==='ellipse')return [
  {x:500,y:0,mode:'smooth',incoming:{x:500-500*k,y:0},outgoing:{x:500+500*k,y:0}},
  {x:1000,y:500,mode:'smooth',incoming:{x:1000,y:500-500*k},outgoing:{x:1000,y:500+500*k}},
  {x:500,y:1000,mode:'smooth',incoming:{x:500+500*k,y:1000},outgoing:{x:500-500*k,y:1000}},
  {x:0,y:500,mode:'smooth',incoming:{x:0,y:500+500*k},outgoing:{x:0,y:500-500*k}}];
 if(s.kind==='rounded'&&shapeCornerRadius(s)>0){
  const radius=shapeCornerRadius(s),x=Math.min(500,radius/width*1000),y=Math.min(500,radius/height*1000);
  return [{...corner(x,0),incoming:{x:x*(1-k),y:0}},{...corner(1000-x,0),outgoing:{x:1000-x*(1-k),y:0}},{...corner(1000,y),incoming:{x:1000,y:y*(1-k)}},{...corner(1000,1000-y),outgoing:{x:1000,y:1000-y*(1-k)}},{...corner(1000-x,1000),incoming:{x:1000-x*(1-k),y:1000}},{...corner(x,1000),outgoing:{x:x*(1-k),y:1000}},{...corner(0,1000-y),incoming:{x:0,y:1000-y*(1-k)}},{...corner(0,y),outgoing:{x:0,y:y*(1-k)}}];
 }
 return [corner(0,0),corner(1000,0),corner(1000,1000),corner(0,1000)];
}
const loc=(p:Point)=>`${Number(p.x.toFixed(5))} ${Number(p.y.toFixed(5))}`;
export function segment(a:PathNode,b:PathNode){return a.outgoing||b.incoming?`C ${loc(a.outgoing??a)} ${loc(b.incoming??b)} ${loc(b)}`:`L ${loc(b)}`;}
export function pathData(nodes:PathNode[],closed:boolean){
 if(!nodes.length)return '';
 return `M ${loc(nodes[0])} ${nodes.slice(1).map((b,i)=>segment(nodes[i],b)).join(' ')}${closed&&nodes.length>2?' '+segment(nodes[nodes.length-1],nodes[0])+' Z':''}`;
}
// Radius is measured in element pixels, not in the normalized path units.
// The original edit nodes and Bézier handles remain unchanged. Trim only the
// two segments at each sharp corner and connect their tangents with a cubic
// fillet; smooth/symmetric points and open endpoints are never rounded.
type Cubic=[Point,Point,Point,Point];
const vector=(a:Point,b:Point):Point=>({x:b.x-a.x,y:b.y-a.y});
const plus=(a:Point,b:Point,k:number):Point=>({x:a.x+b.x*k,y:a.y+b.y*k});
const unit=(a:Point):Point=>{const len=Math.hypot(a.x,a.y);return len>1e-8?{x:a.x/len,y:a.y/len}:{x:0,y:0}};
const magnitude=(a:Point)=>Math.hypot(a.x,a.y);
function split(c:Cubic,t:number):[Cubic,Cubic]{
 const a=lerp(c[0],c[1],t),b=lerp(c[1],c[2],t),d=lerp(c[2],c[3],t),e=lerp(a,b,t),f=lerp(b,d,t),p=lerp(e,f,t);
 return [[c[0],a,e,p],[p,f,d,c[3]]];
}
function tangent(c:Cubic,end:boolean):Point{
 const [a,b,d,e]=c;
 const choices=end?[vector(d,e),vector(b,e),vector(a,e)]:[vector(a,b),vector(a,d),vector(a,e)];
 return unit(choices.find(p=>magnitude(p)>1e-8)??{x:0,y:0});
}
function subcurve(c:Cubic,start:number,end:number):Cubic{
 return split(split(c,end)[0],end>0?start/end:0)[1];
}
export function roundedPathData(nodes:PathNode[],closed:boolean,width:number,height:number,radius:number){
 if(radius<=0||nodes.length<(closed?3:2))return pathData(nodes,closed);
 const w=Math.max(1,width)/1000,h=Math.max(1,height)/1000;
 const physical=(p:Point)=>({x:p.x*w,y:p.y*h});
 const coords=(p:Point)=>loc({x:p.x/w,y:p.y/h});
 const count=nodes.length-(closed?0:1);
 const edges=Array.from({length:count},(_,i)=>{
  const a=nodes[i],b=nodes[(i+1)%nodes.length],p=physical(a),q=physical(b);
  const curved=!!(a.outgoing||b.incoming);
  const c:Cubic=[p,curved?physical(a.outgoing??a):lerp(p,q,1/3),curved?physical(b.incoming??b):lerp(p,q,2/3),q];
  const steps=curved?32:1,cumulative=[0];let prev=p;
  for(let j=1;j<=steps;j++){const point=split(c,j/steps)[0][3];cumulative.push(cumulative[j-1]+magnitude(vector(prev,point)));prev=point}
  const length=cumulative[steps];
  const parameter=(distance:number)=>{if(distance<=0)return 0;if(distance>=length)return 1;const j=cumulative.findIndex(v=>v>=distance),delta=cumulative[j]-cumulative[j-1];return (j-1+(delta>0?(distance-cumulative[j-1])/delta:0))/steps};
  return {c,curved,length,parameter,start:0,end:length};
 });
 const rounds=nodes.map((n,i)=>{
  if(n.mode!=='corner'||!closed&&(i===0||i===nodes.length-1))return 0;
  const incoming=edges[(i-1+count)%count],outgoing=edges[i];
  const u=tangent(incoming.c,true),v=tangent(outgoing.c,false);
  if(!magnitude(u)||!magnitude(v))return 0;
  const turn=Math.acos(clamp(u.x*v.x+u.y*v.y,-1,1));
  if(turn<.001||turn>Math.PI-.001)return 0;
  // Limit each fillet to half of both adjacent arc lengths, so neighboring
  // corners never overlap, even for an extremely large requested radius.
  const tan=Math.tan(turn/2),distance=Math.min(radius*tan,incoming.length/2,outgoing.length/2);
  if(distance<1e-6)return 0;
  incoming.end=incoming.length-distance;outgoing.start=distance;
  return 4/3*(distance/tan)*Math.tan(turn/4);
 });
 if(!rounds.some(v=>v>0))return pathData(nodes,closed);
 const trimmed=edges.map(e=>({...e,c:subcurve(e.c,e.parameter(e.start),e.parameter(e.end))}));
 let d='M '+coords(trimmed[0].c[0]);
 for(let i=0;i<count;i++){
  const e=trimmed[i],c=e.c;
  d+=e.curved?' C '+coords(c[1])+' '+coords(c[2])+' '+coords(c[3]):' L '+coords(c[3]);
  const j=(i+1)%nodes.length,k=rounds[j],next=trimmed[(i+1)%count];
  if(k>0&&(closed||i<count-1)){
   const a=c[3],b=next.c[0],chord=magnitude(vector(a,b)),length=Math.min(k,chord);
   // An edge trimmed to a point still has a stable tangent on its original
   // curve. This covers very short sides between two large fillets.
   const u=magnitude(tangent(c,true))?tangent(c,true):tangent(edges[i].c,true);
   const v=magnitude(tangent(next.c,false))?tangent(next.c,false):tangent(edges[(i+1)%count].c,false);
   d+=' C '+coords(plus(a,u,length))+' '+coords(plus(b,v,-length))+' '+coords(b);
  }
 }
 return d+(closed?' Z':'');
}
export function shapePathData(shape:ShapeSpec,width:number,height:number){
 const nodes=primitiveNodes(shape,width,height);
 // Legacy rounded rectangles retain their original curve generator, including
 // its historical treatment of very wide/narrow boxes.
 return shape.kind==='rounded'||!canRoundCorners(shape.kind)?pathData(nodes,shape.closed):roundedPathData(nodes,shape.closed,width,height,shapeCornerRadius(shape));
}
export function moveNode(nodes:PathNode[],index:number,p:Point):PathNode[]{
 return nodes.map((n,i)=>{if(i!==index)return n;const next=normalized(p),dx=next.x-n.x,dy=next.y-n.y;return {...n,...next,...(n.incoming?{incoming:handleBound(cp(n.incoming,dx,dy))}:{}),...(n.outgoing?{outgoing:handleBound(cp(n.outgoing,dx,dy))}:{})}});
}
function handleBound(p:Point){return {x:clamp(p.x,-2000,3000),y:clamp(p.y,-2000,3000)}}
export function setHandle(nodes:PathNode[],index:number,side:'incoming'|'outgoing',p:Point){
 return nodes.map((n,i)=>{if(i!==index)return n;const value=handleBound(p),other=side==='incoming'?'outgoing':'incoming',dx=value.x-n.x,dy=value.y-n.y,len=Math.hypot(dx,dy),old=n[other],ratio=n.mode==='symmetric'?1:old&&len>0?Math.hypot(old.x-n.x,old.y-n.y)/len:1;
 return {...n,[side]:value,...(n.mode!=='corner'?{[other]:handleBound({x:n.x-dx*ratio,y:n.y-dy*ratio})}:{})};});
}
export function setNodeMode(nodes:PathNode[],index:number,mode:PathNode['mode'],closed:boolean):PathNode[]{
 const n=nodes[index];if(!n)return nodes;if(mode==='corner')return nodes.map((v,i)=>i===index?{...v,mode}:v);
 const prev=nodes[index-1]??(closed?nodes[nodes.length-1]:n),next=nodes[index+1]??(closed?nodes[0]:n);
 const dx=next.x-prev.x,dy=next.y-prev.y;
 const out=n.outgoing??(n.incoming?{x:n.x*2-n.incoming.x,y:n.y*2-n.incoming.y}:cp(n,dx/6,dy/6));
 return setHandle(nodes.map((v,i)=>i===index?{...v,mode}:v),index,'outgoing',out);
}
export function segmentPoint(a:PathNode,b:PathNode,t:number):Point{
 const p=a.outgoing??a,q=b.incoming??b;
 if(!a.outgoing&&!b.incoming)return lerp(a,b,t);
 return lerp(lerp(lerp(a,p,t),lerp(p,q,t),t),lerp(lerp(p,q,t),lerp(q,b,t),t),t);
}
// de Casteljau subdivision exactly preserves the original cubic when inserting.
export function insertNode(nodes:PathNode[],index:number,t:number,closed:boolean):PathNode[]{
 const j=(index+1)%nodes.length,a=nodes[index],b=nodes[j];if(!a||!b||(!closed&&j===0)||nodes.length>=MAX_PATH_NODES)return nodes;
 t=clamp(t,.001,.999);const result=structuredClone(nodes);
 if(!a.outgoing&&!b.incoming){const p=lerp(a,b,t);result.splice(index+1,0,corner(p.x,p.y));return result}
 const ab=lerp(a,a.outgoing??a,t),bc=lerp(a.outgoing??a,b.incoming??b,t),cd=lerp(b.incoming??b,b,t),e=lerp(ab,bc,t),f=lerp(bc,cd,t),p=lerp(e,f,t);
 if(p.x<0||p.x>1000||p.y<0||p.y>1000)return nodes;
 result[index].outgoing=ab;result[j].incoming=cd;result.splice(index+1,0,{...normalized(p),mode:'smooth',incoming:e,outgoing:f});return result;
}
export function deleteNode(nodes:PathNode[],index:number,closed:boolean){return nodes.length<=(closed?3:2)?nodes:nodes.filter((_,i)=>i!==index)}
export function bendSegment(nodes:PathNode[],index:number,p:Point,closed:boolean,t=.5){
 const j=(index+1)%nodes.length,a=nodes[index],b=nodes[j];if(!a||!b||(!closed&&j===0))return nodes;
 const base=segmentPoint(a,b,t),dx=(p.x-base.x)/(3*t*(1-t)),dy=(p.y-base.y)/(3*t*(1-t));
 const straight=!a.outgoing&&!b.incoming;const out=structuredClone(nodes);out[index].outgoing=handleBound(cp(a.outgoing??(straight?lerp(a,b,1/3):a),dx,dy));out[j].incoming=handleBound(cp(b.incoming??(straight?lerp(a,b,2/3):b),dx,dy));out[index].mode=out[j].mode='corner';return out;
}
export function nearestSegment(nodes:PathNode[],p:Point,closed:boolean,ratio=1){
 let best={index:-1,t:0,distance:Infinity};for(let i=0;i<nodes.length-(closed?0:1);i++){
  const a=nodes[i],b=nodes[(i+1)%nodes.length];
  for(let k=0;k<=64;k++){const t=k/64,q=segmentPoint(a,b,t),distance=Math.hypot((q.x-p.x)*ratio,q.y-p.y);if(distance<best.distance)best={index:i,t,distance}}
 }return best;
}
export function snapPoint(p:Point,width:number,height:number,spacing:number,on:boolean):Point{
 const snap=(v:number,dim:number)=>on?Math.round(v*dim/1000/spacing)*spacing*1000/dim:v;
 return normalized({x:snap(p.x,width),y:snap(p.y,height)});
}
export const isCustomShape=(token:string)=>token==='custom.shape';
export const isCustomText=(token:string)=>token==='custom.text';
export const isCustom=(token:string)=>isCustomShape(token)||isCustomText(token);
