// SPDX-License-Identifier: GPL-3.0-only
// Shared canvas transforms are applied to the selected subtree roots only.
// The browser's measured box origin lets children of different parents use
// one physical frame, while stored coordinates stay relative to each parent.
import {find,flatten,isGraph,isIcon,isTextMetric,MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE,MAX_TEXT_DIMENSION,paddingSides,type Layout,type Node} from './model';
import {isCustom,isCustomText} from './custom-shapes';
import {distributionBoxes} from './align';
import {isAncestor,selectionFrame,translateSelection} from './selection';
import {resizeElement,type Boxes,type ResizeFactors} from './resize';
import type {Box} from './free-layout';

const near=(a:number,b:number)=>Math.abs(a-b)<.00001;
const validBox=(b:Box|undefined):b is Box=>!!b&&[b.x,b.y,b.width,b.height].every(Number.isFinite)&&b.width>=0&&b.height>=0;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const round=(v:number)=>Math.round(v*1000)/1000;
const pad=(n:Node,i:number)=>n[paddingSides[i]]??(i<2?n.paddingX:n.paddingY)??0;
const contentSize=(n:Node,b:Box)=>({width:Math.max(1,b.width-pad(n,0)-pad(n,1)),height:Math.max(1,b.height-pad(n,2)-pad(n,3))});

export function multiTransformBox(layout:Layout,ids:readonly string[],boxes:Boxes):Box|null{
 const unique=[...new Set(ids)];
 if(unique.length<2||!selectionFrame(layout,unique)||unique.some(id=>!validBox(boxes[id])))return null;
 const extents=distributionBoxes(layout,unique,boxes),selected=unique.map(id=>extents[id]);
 const x=Math.min(...selected.map(b=>b.x)),y=Math.min(...selected.map(b=>b.y));
 const right=Math.max(...selected.map(b=>b.x+b.width)),bottom=Math.max(...selected.map(b=>b.y+b.height));
 return right>x&&bottom>y?{x,y,width:right-x,height:bottom-y}:null;
}
/** Snap only to objects outside all selected subtrees and their ancestors. */
export function multiTransformPeers(layout:Layout,ids:readonly string[],boxes:Boxes):Box[]{
 return flatten(layout.root).filter(n=>n.visible&&validBox(boxes[n.id])&&!ids.some(id=>id===n.id||isAncestor(layout,id,n.id)||isAncestor(layout,n.id,id))).map(n=>boxes[n.id]);
}
export function moveSelectionBy(layout:Layout,ids:readonly string[],dx:number,dy:number):Layout{
 const frame=selectionFrame(layout,ids);
 if(!frame||ids.length<2||!Number.isFinite(dx)||!Number.isFinite(dy))return layout;
 // Constrain the common delta, not the positions of individual objects.
 return translateSelection(layout,ids,clamp(Math.round(dx),frame.x.min-frame.x.value,frame.x.max-frame.x.value),clamp(Math.round(dy),frame.y.min-frame.y.value,frame.y.max-frame.y.value));
}
export function snapSelectionMove(box:Box,dx:number,dy:number,peers:Box[],threshold:number,grid:{x:number;y:number}){
 const axis=(key:'x'|'y',delta:number)=>{
  const size=key==='x'?'width':'height';
  let nearest=threshold+1,guide:number|undefined,next=delta;
  const start=box[key]+delta;
  for(const p of peers)for(const edge of [p[key],p[key]+p[size]/2,p[key]+p[size]])for(const offset of [0,box[size]/2,box[size]]){
   const distance=Math.abs(edge-(start+offset));if(distance<nearest&&distance<=threshold){nearest=distance;guide=edge;next=edge-box[key]-offset;}
  }
  if(guide===undefined){const edge=grid[key]+Math.round((start-grid[key])/8)*8;if(Math.abs(edge-start)<=threshold){guide=edge;next=edge-box[key]}}
  return {delta:next,guide};
 };
 const x=axis('x',dx),y=axis('y',dy);
 return {dx:x.delta,dy:y.delta,guideX:x.guide,guideY:y.guide};
}

/** Limit the requested factor once across the selection. This avoids
 * independent scale clamping distorting gaps when an element reaches a
 * geometry limit. A value of 1 is always a valid fallback. */
export function selectionFactors(layout:Layout,ids:readonly string[],boxes:Boxes,f:ResizeFactors,locked=false):ResizeFactors{
 const frame=multiTransformBox(layout,ids,boxes);
 if(!frame||!Number.isFinite(f.x)||!Number.isFinite(f.y)||f.x<=0||f.y<=0)return {x:1,y:1};
 const ranges={x:{min:.000001,max:1e6},y:{min:.000001,max:1e6}};
 const limit=(axis:'x'|'y',value:number|undefined,min:number,max:number)=>{
  if(value!==undefined&&value>0){const r=ranges[axis];r.min=Math.max(r.min,min/value);r.max=Math.min(r.max,max/value)}
 };
 const local=(axis:'x'|'y',value:number,distance:number)=>{
  if(distance<=0)return;const r=ranges[axis];
  r.min=Math.max(r.min,1+(-2000-value)/distance);
  r.max=Math.min(r.max,1+(2000-value)/distance);
 };
 for(const id of new Set(ids)){
  const root=find(layout.root,id)!;
  local('x',root.freeX??0,boxes[id].x-frame.x);local('y',root.freeY??0,boxes[id].y-frame.y);
  if(root.kind==='group')limit('y',root.scale,MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE);
  for(const n of flatten(root)){
   for(let i=0;i<4;i++)limit(i<2?'x':'y',pad(n,i),0,160);
   if(n.id!==id){limit('x',Math.abs(n.freeX??0),0,2000);limit('y',Math.abs(n.freeY??0),0,2000)}
   if(n.kind==='group'){limit(n.axis==='row'?'x':'y',n.gap,0,240);continue;}
   if(isTextMetric(n.token)){
    const c=validBox(boxes[n.id])?contentSize(n,boxes[n.id]):n.textSize;
    if(c){limit('x',c.width,1,MAX_TEXT_DIMENSION);limit('y',c.height,1,MAX_TEXT_DIMENSION);}
    // Preserve the usual native-compatible text scale path within its
    // limits; later text deformation stores a separate logical box.
    if(n.minWidth!==undefined)limit('x',n.minWidth,0,240);
    if(isCustomText(n.token)&&!n.textSize&&root.kind==='group'){
     limit('x',n.width,1,1000);limit('y',n.height,1,1000);
    }
    continue;
   }
   const vertical=n.token==='separator'&&n.axis==='column';
   const widthAxis=vertical?'y':'x',heightAxis=vertical?'x':'y';
   const w=isGraph(n.token)&&n.width===0?(validBox(boxes[n.id])?contentSize(n,boxes[n.id]).width:180):n.width;
   limit(widthAxis,w,1,isIcon(n.token)?240:1000);
   limit(heightAxis,n.height,1,isCustom(n.token)?1000:240);
  }
 }
 if(locked||near(f.x,f.y)){
  const lo=Math.min(1,Math.max(ranges.x.min,ranges.y.min)),hi=Math.max(1,Math.min(ranges.x.max,ranges.y.max));
  const uniform=clamp(f.x,lo,hi);return {x:uniform,y:uniform};
 }
 const constrained=(axis:'x'|'y')=>clamp(f[axis],Math.min(1,ranges[axis].min),Math.max(1,ranges[axis].max));
 return {x:constrained('x'),y:constrained('y')};
}

/** Rescale every selection root from the same immutable snapshot and move
 * its origin relative to the measured outer frame. Children of a selected
 * group are resized exactly once through the existing single resize model. */
export function scaleSelection(layout:Layout,ids:readonly string[],boxes:Boxes,requested:ResizeFactors,locked=false):Layout{
 const frame=multiTransformBox(layout,ids,boxes);if(!frame)return layout;
 const f=selectionFactors(layout,ids,boxes,requested,locked);
 if(near(f.x,1)&&near(f.y,1))return layout;
 const next=structuredClone(layout);
 for(const id of new Set(ids)){
  const original=find(layout.root,id)!,current=find(next.root,id)!;
  const resized=resizeElement(layout,id,f,boxes),changed=structuredClone(find(resized.root,id)!);
  // A non-uniform group transform should stretch the actual glyphs, not just
  // add vacant right padding to the old intrinsic text width. Keep the
  // original custom text flow and use the explicit text geometry already
  // supported by the Advanced renderer.
  if(!near(f.x,f.y)&&original.kind==='group'){
   for(const source of flatten(original)){
    const b=boxes[source.id],t=find(changed,source.id);
    if(!t||!isTextMetric(source.token)||source.kind!=='metric'||!validBox(b))continue;
    for(const [i,key] of paddingSides.entries())if(source[key]===undefined)delete t[key];else t[key]=round(source[key]!*(i<2?f.x:f.y));
    for(const [key,factor] of [['paddingX',f.x],['paddingY',f.y]] as const)if(source[key]===undefined)delete t[key];else t[key]=round(source[key]!*factor);
    if(isCustomText(source.token)){t.width=source.width;t.height=source.height;t.customText=structuredClone(source.customText);}
    const size=contentSize(source,b);t.textSize={width:clamp(round(size.width*f.x),1,MAX_TEXT_DIMENSION),height:clamp(round(size.height*f.y),1,MAX_TEXT_DIMENSION)};
    if(source.minWidth===undefined)delete t.minWidth;else t.minWidth=clamp(round(source.minWidth*f.x),0,Math.min(240,t.textSize.width));
   }
  }
  // Coordinates can have legitimate subpixel precision in saved groups.
  // Quantize only once and leave the fixed axis intact.
  if(!near(f.x,1))changed.freeX=clamp(round((original.freeX??0)+(boxes[id].x-frame.x)*(f.x-1)),-2000,2000);
  if(!near(f.y,1))changed.freeY=clamp(round((original.freeY??0)+(boxes[id].y-frame.y)*(f.y-1)),-2000,2000);
  Object.assign(current,changed);
 }
 return next;
}
