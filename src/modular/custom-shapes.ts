// SVG geometry uses a bounded, normalized 1000 × 1000 coordinate space.
// No imported SVG markup or arbitrary path commands are ever evaluated.
export type Point={x:number;y:number};
export type PathNode=Point & {mode:'corner'|'smooth'|'symmetric';incoming?:Point;outgoing?:Point};
export const shapes=['rectangle','rounded','ellipse','triangle','line','slanted','path'] as const;
export type ShapeKind=typeof shapes[number];
export type ShapeSpec={kind:ShapeKind;fill:'solid'|'gradient'|'none';endColor:string;angle:number;radius:number;slant:number;closed:boolean;nodes?:PathNode[]};
export type TextSpec={content:string;size:number;spacing:number;alignment:'left'|'center'|'right';opacity:number};
export const shapeNames:Record<ShapeKind,string>={rectangle:'Rectangle',rounded:'Rounded rectangle',ellipse:'Ellipse',triangle:'Triangle',line:'Line',slanted:'Slanted',path:'Custom path'};
export const shapeDefault=(kind:ShapeKind='rectangle'):ShapeSpec=>({kind,fill:kind==='line'?'none':'solid',endColor:'#293677',angle:0,radius:12,slant:16,closed:kind!=='line',...(kind==='path'?{nodes:[corner(0,0),corner(1000,0),corner(1000,1000),corner(0,1000)]}:{})});
export const textDefault=():TextSpec=>({content:'PERFORMANCE',size:24,spacing:0,alignment:'left',opacity:100});
export const corner=(x:number,y:number):PathNode=>({x,y,mode:'corner'});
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
 if(s.kind==='rounded'&&s.radius>0){
  const x=Math.min(500,s.radius/width*1000),y=Math.min(500,s.radius/height*1000);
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
