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
// A legacy mixed or structured document may be loaded, but every editable
// group must have explicit child positions and every graph a fixed width.
export function needsFreeMigration(l:Layout):boolean{
 return flatten(l.root).some(n=>n.kind==='group'?!n.free:isGraph(n.token)&&n.width===0);
}
export function measurableLegacy(l:Layout,allVisible=false):Layout{
 const out=structuredClone(l);out.anchor='top-left';out.x=0;out.y=0;
 if(allVisible)for(const n of flatten(out.root))n.visible=true;
 return out;
}
/** Capture each visible group from the actual original flow. Hidden nodes
 * use a separately measured all-visible copy so they never displace visible
 * siblings or lose their future editable geometry. Keep every appearance
 * property and object ID; migration is a single detached draft operation. */
export function convertMeasuredFree(l:Layout,boxes:Record<string,Box>,includeRoot:boolean,hiddenBoxes:Record<string,Box>={}):Layout{
 const next=structuredClone(l);let changed=false;
 // The measured browser coordinates are quantized only once, to the nearest
 // editable physical pixel. Existing already-free coordinates remain intact.
 const pos=bounded;
 const visibleBox=(id:string)=>boxes[id]??hiddenBoxes[id];
 const visit=(original:Node,node:Node)=>{
  if(original.kind!=='group')return;
  if(!original.free&&(includeRoot||original.id!==l.root.id)){
   const host=visibleBox(original.id);
   if(original.children.length&&(!host||original.children.some(c=>!visibleBox(c.id))))return;
   const pad=insets(l,original);
   node.children.forEach(c=>{
    const real=boxes[c.id]&&boxes[original.id];
    const b=real?boxes[c.id]:hiddenBoxes[c.id],p=real?boxes[original.id]:hiddenBoxes[original.id];
    if(b&&p){c.freeX=pos(b.x-p.x-pad.left);c.freeY=pos(b.y-p.y-pad.top)}
   });
   node.free=true;changed=true;
  }
  for(let i=0;i<original.children.length;i++){
   const child=original.children[i],item=node.children[i];
   if(node.free&&child.kind==='metric'&&isGraph(child.token)&&child.width===0){
    // In a previously free group width zero already draws as 180; in a
    // structured column, preserve the actual fitted graph content width.
    const b=visibleBox(child.id);
    if(b){
     const left=child.paddingLeft??child.paddingX??0,right=child.paddingRight??child.paddingX??0;
     item.width=Math.min(1000,Math.max(1,Math.round(b.width-left-right)));changed=true;
    }
   }
   visit(child,item);
  }
 };
 visit(l.root,next.root);
 // An incomplete measurement must never leave a partially converted draft.
 if(includeRoot&&needsFreeMigration(next))return l;
 return changed?next:l;
}
/** Preserve old root fill/outline exactly in Advanced while supplying a
 * solid fallback for the Native reader. Global legacy gradient settings
 * remain in the saved appearance; changing the root fill clears the flag. */
export function preserveLegacyRootPaint(original:Layout,next:Layout,s:any,transparentNew=false):Layout{
 if(original.root.free||!next.root.free||transparentNew)return next;
 const root=next.root,b=s.background;
 if(!b)return next;
 if(!root.background&&!root.backgroundGradient){
  const color=/^[0-9a-f]{6}$/i.test(b.color)?'#'+b.color:'#161820';
  root.background=color;root.opacity=s.opacity??80;
  if(b.mode!=='solid')next.legacyRootBackground=true;
 }
 if(!root.outline&&b.outline_enabled){
  root.outline=true;root.outlineColor=/^[0-9a-f]{6}$/i.test(b.outline_color)?'#'+b.outline_color:'#8FB8D9';
  root.outlineWidth=b.outline_width;root.outlineOpacity=b.outline_opacity;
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
export function readFreeBoxes(element:HTMLElement|null,zoom:number,includeZero=false):Record<string,Box>{
 const boxes:Record<string,Box>={};if(!element||zoom<=0)return boxes;
 for(const n of element.querySelectorAll<HTMLElement>('.hud-node[data-node-id]')){
   const b=n.getBoundingClientRect();if(includeZero||b.width||b.height)boxes[n.dataset.nodeId!]={x:b.left/zoom,y:b.top/zoom,width:b.width/zoom,height:b.height/zoom};
 }
 return boxes;
}
