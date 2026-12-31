import {isCustom,isCustomText} from './custom-shapes';
// SPDX-License-Identifier: GPL-3.0-only
// Resize the saved geometry, not a raster or CSS transform. The same v1
// document continues to be rendered by both Native and Advanced.
import {MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE,MAX_TEXT_DIMENSION,find,flatten,isTextMetric,isGraph,isIcon,isIndicator,parent,type Layout,type Node} from './model';
import type {Box} from './free-layout';

export type Handle='nw'|'n'|'ne'|'e'|'se'|'s'|'sw'|'w';
export const handles:Handle[]=['nw','n','ne','e','se','s','sw','w'];
// Placement in screen pixels. Keep controls within the preview even at the edge.
export function touchHandlePositions(box:Box,viewport:{width:number;height:number}){
 const clamp=(x:number,y:number)=>({x:Math.max(22,Math.min(viewport.width-22,x)),y:Math.max(22,Math.min(viewport.height-22,y))});
 const move=clamp(box.x,box.y-30),preferred=clamp(box.x+box.width,box.y+box.height+30);
 const apart=(a:{x:number;y:number})=>Math.abs(a.x-move.x)>=48||Math.abs(a.y-move.y)>=48;
 const scale=[preferred,clamp(box.x+box.width+30,box.y+box.height),clamp(box.x+box.width,box.y-30),clamp(box.x,box.y+box.height+30),clamp(move.x+48,move.y),clamp(move.x-48,move.y),clamp(move.x,move.y+48),clamp(move.x,move.y-48)].find(apart)??preferred;
 return {move,scale};
}
export type Boxes=Record<string,Box>;
export type ResizeFactors={x:number;y:number};
const bounded=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(value)));
const factor=(v:number)=>Number.isFinite(v)?Math.max(.000001,Math.min(1000000,v)):1;
const graphical=(n:Node)=>n.kind==='metric'&&(isGraph(n.token)||isIcon(n.token)||isIndicator(n.token)||isCustom(n.token)||n.token==='separator');
const text=(n:Node)=>n.kind==='metric'&&!graphical(n);
const hasText=(n:Node)=>flatten(n).some(text);
const nearly=(a:number,b:number)=>Math.abs(a-b)<.00001;
const sides=['paddingLeft','paddingRight','paddingTop','paddingBottom'] as const;
const pad=(n:Node|Layout,i:number)=>n[sides[i]]??(i<2?n.paddingX:n.paddingY)??0;

export function handleFactors(box:Box,handle:Handle,dx:number,dy:number):ResizeFactors{
 if(box.width<=0||box.height<=0)return {x:1,y:1};
 const hx=handle.includes('e')?1:handle.includes('w')?-1:0;
 const hy=handle.includes('s')?1:handle.includes('n')?-1:0;
 const x=1+hx*dx/box.width,y=1+hy*dy/box.height;
 // Orthogonal projection onto the original aspect ratio. This also makes
 // diagonal touch drags stable for extremely wide or short elements.
 if(hx&&hy){const k=factor((x*box.width**2+y*box.height**2)/(box.width**2+box.height**2));return {x:k,y:k}}
 return {x:factor(x),y:factor(y)};
}
export function dimensionFactors(box:Box,width:number|undefined,height:number|undefined,locked:boolean):ResizeFactors{
 const x=width===undefined?1:factor(width/Math.max(1,box.width));
 const y=height===undefined?1:factor(height/Math.max(1,box.height));
 if(locked){const k=width!==undefined?x:y;return {x:k,y:k}}
 return {x,y};
}
// Snap the moving edge, not the original element origin. Use real preview
// positions, including nested groups, and a screen-space tolerance.
export function snapResize(box:Box,handle:Handle,dx:number,dy:number,peers:Box[],threshold=6,locked=true,gridOrigin?:{x:number;y:number}){
 const edge=(axis:'x'|'y',v:number)=>{
  const dim=axis==='x'?'width':'height';
  let best=threshold+1,guide:number|undefined;
  for(const p of peers)for(const e of [p[axis],p[axis]+p[dim]/2,p[axis]+p[dim]]){
   const d=Math.abs(e-v);if(d<=threshold&&d<best){best=d;guide=e}
  }
  if(guide===undefined&&gridOrigin){const grid=gridOrigin[axis]+Math.round((v-gridOrigin[axis])/8)*8;if(Math.abs(v-grid)<=threshold)guide=grid}
  return guide;
 };
 const hx=handle.includes('e')?1:handle.includes('w')?-1:0;
 const hy=handle.includes('s')?1:handle.includes('n')?-1:0;
 const ex=box.x+(hx>0?box.width:0),ey=box.y+(hy>0?box.height:0);
 let gx=hx?edge('x',ex+dx):undefined,gy=hy?edge('y',ey+dy):undefined;
 if(hx&&hy&&locked){
  // A locked corner can satisfy only one independent constraint. Prefer
  // the closer edge and project onto the original ratio exactly.
  if(gx!==undefined&&gy!==undefined){if(Math.abs(gx-ex-dx)<=Math.abs(gy-ey-dy))gy=undefined;else gx=undefined}
  if(gx!==undefined){const k=(gx-ex)*hx/box.width;dx=gx-ex;dy=k*box.height*hy}
  else if(gy!==undefined){const k=(gy-ey)*hy/box.height;dy=gy-ey;dx=k*box.width*hx}
 }else{if(gx!==undefined)dx=gx-ex;if(gy!==undefined)dy=gy-ey}
 return {dx,dy,guideX:gx,guideY:gy};
}
export function resizeElement(layout:Layout,id:string,factors:ResizeFactors,boxes:Boxes={}):Layout{
 const original=find(layout.root,id);
 if(!original||!original.visible||original.positionLocked)return layout;
 // Group increments must retain subpixel geometry. Rounding each 1% step
 // to an integer freezes small offsets/padding and accumulates distortion.
 // Individual resize handles still use precise integer pixel dimensions.
 const scaled=(v:number,x:number,min:number,max:number)=>original.kind==='group'
   ?Math.max(min,Math.min(max,Math.round(v*x*1000)/1000))
   :bounded(v*x,min,max);
 let x=factor(factors.x),y=factor(factors.y);
 const proportional=nearly(x,y);
 if(nearly(x,1)&&nearly(y,1))return layout;
 // Direct text resize can stretch glyphs, not just increase its surrounding
 // minimum width. Capture the existing real content box once; this also lets
 // proportional resize go beyond the native font-size range when requested.
 const directText=original.kind==='metric'&&isTextMetric(original.token);
 const customText=directText&&isCustomText(original.token);
 const outsideFontRange=customText
   ?(original.customText!.size*y<1||original.customText!.size*y>300||original.width*x>1000||original.height*y>1000||original.width*x<1||original.height*y<1)
   :original.scale*y<MIN_ELEMENT_SCALE||original.scale*y>MAX_ELEMENT_SCALE;
 const measured=boxes[original.id];
 const useExplicitText=directText&&(original.textSize!==undefined||!proportional||outsideFontRange);
 if(useExplicitText&&(measured||original.textSize||customText)){
  const next=structuredClone(layout),changed=find(next.root,id)!;
  // Existing node padding resizes independently, and the final total box is
  // exactly the user's Width/Height request (up to the documented bounds).
  const oldWidth=measured?.width??((original.textSize?.width??original.width)+pad(original,0)+pad(original,1));
  const oldHeight=measured?.height??((original.textSize?.height??original.height)+pad(original,2)+pad(original,3));
  if(proportional){
   const cw=Math.max(1,oldWidth-pad(original,0)-pad(original,1)),ch=Math.max(1,oldHeight-pad(original,2)-pad(original,3));
   x=y=Math.max(Math.max(1/cw,1/ch),Math.min(Math.min(MAX_TEXT_DIMENSION/cw,MAX_TEXT_DIMENSION/ch),y));
  }
  for(let i=0;i<4;i++){const f=i<2?x:y,k=sides[i];if(!nearly(f,1)&&original[k]!==undefined)changed[k]=scaled(original[k]!,f,0,160)}
  for(const [k,f] of [['paddingX',x],['paddingY',y]] as const)if(original[k]!==undefined&&!nearly(f,1))changed[k]=scaled(original[k]!,f,0,160);
  changed.textSize={
   width:bounded(oldWidth*x-pad(changed,0)-pad(changed,1),1,MAX_TEXT_DIMENSION),
   height:bounded(oldHeight*y-pad(changed,2)-pad(changed,3),1,MAX_TEXT_DIMENSION)
  };
  if(original.outlineWidth!==undefined&&!nearly(Math.min(x,y),1))changed.outlineWidth=scaled(original.outlineWidth,Math.min(x,y),0,12);
  return next;
 }
 // Only the native-compatible intrinsic font path and whole-group scale have
 // the old font-size bounds. Explicit text boxes above are independent.
 if((original.kind==='group'||hasText(original))){
  y=Math.max(MIN_ELEMENT_SCALE/original.scale,Math.min(MAX_ELEMENT_SCALE/original.scale,y));
  if(proportional)x=y;
 }
 if(proportional){
  let low=.001,high=1000;
  const bound=(value:number|undefined,min:number,max:number)=>{if(value!==undefined&&value>0){low=Math.max(low,min/value);high=Math.min(high,max/value)}};
  if((original.kind==='group'||hasText(original)))bound(original.scale,MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE);
  for(const n of flatten(original)){
   const insets=n.id===layout.root.id?layout:n;
   for(let i=0;i<4;i++)bound(pad(insets,i),0,160);
   if(n.id!==id){bound(Math.abs(n.freeX??0),0,2000);bound(Math.abs(n.freeY??0),0,2000)}
   if(n.kind==='group')bound(n.gap,0,240);
   else if(n.textSize){bound(n.textSize.width,1,MAX_TEXT_DIMENSION);bound(n.textSize.height,1,MAX_TEXT_DIMENSION)}
   else if(graphical(n)){
    if(n.width!==0)bound(n.width,1,isIcon(n.token)?240:1000);
    else if(n.id===id||parent(layout.root,n.id)?.free)bound(Math.max(1,(boxes[n.id]?.width??180)-pad(n,0)-pad(n,1)),1,1000);
    bound(n.height,1,isCustom(n.token)?1000:240);
   }else bound(n.minWidth,0,240);
  }
  x=y=Math.max(low,Math.min(high,y));
 }
 if(nearly(x,1)&&nearly(y,1))return layout;
 const next=structuredClone(layout),selected=find(next.root,id)!;
 const uniform=proportional;
 const walk=(n:Node,source:Node,isSelected:boolean)=>{
  if(isSelected&&(source.kind==='group'||hasText(source))&&!nearly(y,1))n.scale=scaled(source.scale,y,MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE);
  if(!isSelected){
   if(source.freeX!==undefined&&!nearly(x,1))n.freeX=scaled(source.freeX,x,-2000,2000);
   if(source.freeY!==undefined&&!nearly(y,1))n.freeY=scaled(source.freeY,y,-2000,2000);
  }
  const insets=n.id===next.root.id?next:n;
  const old=source.id===layout.root.id?layout:source;
  for(let i=0;i<4;i++){const f=i<2?x:y,k=sides[i];if(!nearly(f,1)&&old[k]!==undefined)insets[k]=scaled(old[k]!,f,0,160)}
  for(const [k,f] of [['paddingX',x],['paddingY',y]] as const)if(old[k]!==undefined&&!nearly(f,1))insets[k]=scaled(old[k]!,f,0,160);
  if(source.kind==='group'){
   const f=source.axis==='row'?x:y;
   if(!nearly(f,1))n.gap=scaled(source.gap,f,0,240);
   source.children.forEach((c,i)=>walk(n.children[i],c,false));
  }else if(source.textSize){
   n.textSize={width:scaled(source.textSize.width,x,1,MAX_TEXT_DIMENSION),height:scaled(source.textSize.height,y,1,MAX_TEXT_DIMENSION)};
  }else if(graphical(source)){
   const graph=isGraph(source.token),icon=isIcon(source.token),indicator=isIndicator(source.token),vertical=!graph&&!icon&&!indicator&&!isCustom(source.token)&&source.axis==='column';
   const wx=vertical?y:x,hy=vertical?x:y;
   if(!nearly(wx,1)){
    if(source.width===0&&graph){
     // Preserve a structured group's auto-size behavior when resizing the
     // group. Directly dragging an auto-sized graph creates an explicit width.
     if(isSelected||parent(layout.root,source.id)?.free){
      const measured=boxes[source.id]?.width;
      n.width=scaled(measured?Math.max(1,measured-pad(old,0)-pad(old,1)):180,wx,1,1000);
     }
    }else n.width=scaled(source.width,wx,1,icon?240:1000);
   }
   if(!nearly(hy,1))n.height=scaled(source.height,hy,1,isCustom(source.token)?1000:240);
   if(isCustomText(source.token)&&source.customText&&uniform)n.customText={...source.customText,size:scaled(source.customText.size,hy,1,300),spacing:scaled(source.customText.spacing,hy,-5,40)};
  }else if(text(source)){
   if(uniform){
    if(source.minWidth!==undefined&&!nearly(x,1))n.minWidth=scaled(source.minWidth,x,0,240);
   }else{
    // Group-only legacy width behavior. Direct text resizing is handled
    // above, while legacy non-deformed group geometry stays compatible.
    const b=boxes[source.id];
    const canMin=source.token!=='tdp.value';
    if(b&&(!nearly(x,1)||!nearly(y,1))){
     const desired=Math.max(0,b.width*x-pad(insets,0)-pad(insets,1));
     if(canMin)n.minWidth=bounded(desired,0,240);
     // Keep the 240px minimum-width limit; additional box width is padding.
     const natural=Math.max(0,b.width-pad(old,0)-pad(old,1))*y;
     const extra=Math.max(0,desired-Math.max(natural,canMin?n.minWidth??0:0));
     if(extra>0)insets.paddingRight=bounded(pad(insets,1)+extra,0,160);
    }else if(canMin&&source.minWidth!==undefined&&!nearly(x,1))n.minWidth=scaled(source.minWidth,x,0,240);
   }
  }
  const visual=Math.min(x,y);
  if(source.indicator&&!nearly(visual,1))n.indicator={...source.indicator,thickness:scaled(source.indicator.thickness,visual,1,120),...(source.indicator.segmentGap!==undefined?{segmentGap:scaled(source.indicator.segmentGap,visual,0,24)}:{})};
  if(source.shape&&!nearly(visual,1)&&(source.shape.cornerRadius!==undefined||source.shape.kind==='rounded'))n.shape={...source.shape,...(source.shape.cornerRadius!==undefined?{cornerRadius:scaled(source.shape.cornerRadius,visual,0,500)}:{radius:scaled(source.shape.radius,visual,0,500)})};
  if(source.cornerRadius!==undefined&&!nearly(visual,1))n.cornerRadius=scaled(source.cornerRadius,visual,0,1000);
  if(source.outlineWidth!==undefined&&!nearly(visual,1))n.outlineWidth=scaled(source.outlineWidth,visual,0,12);
 };
 walk(selected,original,true);
 return next;
}
// In Free Layout the opposite edge stays fixed when dragging west/north.
// Structured groups retain their normal flow and alignment instead.
export function anchorResize(doc:Layout,base:Layout,id:string,handle:Handle,before:Box,after:Box):Layout{
 const n=find(doc.root,id),start=find(base.root,id),owner=parent(base.root,id);
 if(!n||!start||!owner?.free)return doc;
 const x=handle.includes('w')?bounded((start.freeX??0)+before.width-after.width,-2000,2000):(start.freeX??0);
 const y=handle.includes('n')?bounded((start.freeY??0)+before.height-after.height,-2000,2000):(start.freeY??0);
 if(x===(n.freeX??0)&&y===(n.freeY??0))return doc;
 const next=structuredClone(doc),changed=find(next.root,id)!;changed.freeX=x;changed.freeY=y;return next;
}
