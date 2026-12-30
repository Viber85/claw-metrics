// SPDX-License-Identifier: GPL-3.0-only
// Free positions are physical pixels relative to the parent group's content box.
import {find,parent,flatten,isGraph,type Layout,type Node} from './model';
export type PreviewSize={width:number;height:number};
// Steam's embedded Chromium can report screen.width/height as 1 × 1.
// Use the editor's owning window viewport in that case, never a 1px canvas.
// Keep the two dimensions from the same source so aspect ratio remains valid.
export function resolvePreviewScreen(win?: Pick<Window,'screen'|'innerWidth'|'innerHeight'>|null):PreviewSize{
 const valid=(width:number|undefined,height:number|undefined)=>Number.isFinite(width)&&Number.isFinite(height)&&width!>=320&&height!>=200;
 const screen=win?.screen;
 if(valid(screen?.width,screen?.height))return {width:screen!.width,height:screen!.height};
 if(valid(win?.innerWidth,win?.innerHeight))return {width:win!.innerWidth,height:win!.innerHeight};
 return {width:1280,height:800};
}
export type Box={x:number;y:number;width:number;height:number};
export const bounded=(v:number)=>Math.max(-2000,Math.min(2000,Math.round(v)));
const insets=(l:Layout,n:Node)=>{
 const p=n.id===l.root.id?l:n;
 return {left:p.paddingLeft??p.paddingX??0,top:p.paddingTop??p.paddingY??0};
};
export function enableFree(l:Layout,id:string,boxes:Record<string,Box>):Layout{
 const next=structuredClone(l),n=find(next.root,id);
 if(!n||n.kind!=='group')return l;
 if(n.free){n.free=false;return next}
 const host=boxes[id],pad=insets(l,n);
 n.children.forEach((c,i)=>{
   const b=boxes[c.id];
   if(host&&b){c.freeX=bounded(b.x-host.x-pad.left);c.freeY=bounded(b.y-host.y-pad.top)}
   else {c.freeX=c.freeX??(n.axis==='row'?Math.min(2000,i*120):0);c.freeY=c.freeY??(n.axis==='column'?Math.min(2000,i*40):0)}
 });
 n.free=true;
 // Top-left makes pixel placement stable as the bounds grow.
 if(n.id===next.root.id){next.anchor='top-left';next.y=Math.max(0,next.y)}
 return next;
}
/** Convert the visible group's measured geometry, not approximate row sizes.
 * Hidden groups are left unchanged until explicitly edited. An existing
 * structured style is never automatically overwritten by this draft operation.
 */
export function convertMeasuredFree(l:Layout,boxes:Record<string,Box>,includeRoot:boolean):Layout{
 let next=l;
 const groups=flatten(l.root).filter(n=>n.kind==='group'&&!n.free&&(includeRoot||n.id!==l.root.id));
 for(const original of groups){
  if(original.children.length>0&&(!boxes[original.id]||original.children.some(c=>c.visible&&!boxes[c.id])))continue;
  const before=next;next=enableFree(next,original.id,boxes);
  if(original.id===l.root.id){next={...next,anchor:before.anchor,x:before.x,y:before.y}}
  const node=find(next.root,original.id)!;
  // A graph fitted to a structured group's reading width must retain the
  // measured width when separated from that flow.
  for(const child of node.children){
   if(child.kind==='metric'&&isGraph(child.token)&&child.width===0&&boxes[child.id]){
    const left=child.paddingLeft??child.paddingX??0,right=child.paddingRight??child.paddingX??0;
    child.width=Math.min(1000,Math.max(1,Math.round(boxes[child.id].width-left-right)));
   }
  }
 }
 return next;
}
export function placeFree(l:Layout,id:string,x:number,y:number):Layout{
 const p=parent(l.root,id);if(!p?.free||find(l.root,id)?.positionLocked)return l;
 const next=structuredClone(l),n=find(next.root,id)!;
 n.freeX=bounded(x);n.freeY=bounded(y);return next;
}
export function nudgeFree(l:Layout,id:string,dx:number,dy:number):Layout{
 const n=find(l.root,id);return n?placeFree(l,id,(n.freeX??0)+dx,(n.freeY??0)+dy):l;
}
export function snapFree(raw:Box,peers:Box[],threshold=6){
 // Compare corresponding and opposite edges/centres. Origin also snaps.
 const snap=(value:number,size:number,edges:number[])=>{
   let pos=value,best=threshold+1,guide:number|undefined;
   for(const edge of edges)for(const offset of [0,size/2,size]){
     const target=edge-offset,dist=Math.abs(target-value);
     if(target>=-2000&&target<=2000&&dist<=threshold&&dist<best){pos=target;best=dist;guide=edge}
   }
   if(guide===undefined){const grid=Math.round(value/8)*8;if(Math.abs(grid-value)<=threshold){pos=grid;guide=grid}}
   return {pos:bounded(pos),guide};
 };
 const x=snap(raw.x,raw.width,[0,...peers.flatMap(b=>[b.x,b.x+b.width/2,b.x+b.width])]);
 const y=snap(raw.y,raw.height,[0,...peers.flatMap(b=>[b.y,b.y+b.height/2,b.y+b.height])]);
 return {x:x.pos,y:y.pos,guideX:x.guide,guideY:y.guide};
}
export function readFreeBoxes(element:HTMLElement|null,zoom:number):Record<string,Box>{
 const boxes:Record<string,Box>={};if(!element||zoom<=0)return boxes;
 for(const n of element.querySelectorAll<HTMLElement>('.hud-node[data-node-id]')){
   const b=n.getBoundingClientRect();if(b.width||b.height)boxes[n.dataset.nodeId!]={x:b.left/zoom,y:b.top/zoom,width:b.width/zoom,height:b.height/zoom};
 }
 return boxes;
}
