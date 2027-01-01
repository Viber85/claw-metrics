// SPDX-License-Identifier: GPL-3.0-only
// Grouping changes ownership, not viewport geometry. Measure the live Free
// Layout boxes before the move and express every reading in the destination
// content coordinate system. Never silently clamp a partially applied move.
import {find,parent,flatten,group,uid,validate,isTextMetric,MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE,type FontWeight,type Layout,type Node} from './model';
import {selectableElement} from './selection';
import {isCustomText} from './custom-shapes';
import type {Box} from './free-layout';

type FontDefaults={font_weight:FontWeight;token_weights:Partial<Record<string,FontWeight>>};
export type GroupSelectionAction={kind:'existing';targetId:string}|{kind:'new';name?:string};
export type GroupSelectionResult={layout:Layout;error?:string;groupId?:string};

function selectedMetrics(l:Layout,ids:readonly string[]):Node[]|null{
 const unique=new Set(ids);
 if(unique.size<2)return null;
 const nodes=flatten(l.root).filter(n=>unique.has(n.id));
 return nodes.length===unique.size&&nodes.every(n=>n.kind==='metric'&&selectableElement(l,n))?nodes:null;
}
export function canGroupSelection(l:Layout,ids:readonly string[]):boolean{return selectedMetrics(l,ids)!==null}
function chain(l:Layout,n:Node):Node[]{
 const out:Node[]=[];
 for(let node:Node|undefined=n;node;node=parent(l.root,node.id))out.unshift(node);
 return out;
}
function editableGroup(l:Layout,n:Node):boolean{
 return n.kind==='group'&&chain(l,n).every(p=>p.visible&&!p.positionLocked&&p.free);
}
function sharedOwner(l:Layout,nodes:readonly Node[]):Node|undefined{
 const paths=nodes.map(n=>chain(l,n).slice(0,-1));
 return paths[0].filter(n=>paths.every(p=>p.some(v=>v.id===n.id))).slice(-1)[0];
}
function origin(l:Layout,n:Node,b:Box){
 const inset=n.id===l.root.id?l:n;
 return {x:b.x+(inset.paddingLeft??inset.paddingX??0),y:b.y+(inset.paddingTop??inset.paddingY??0)};
}
const validBox=(b:Box|undefined):b is Box=>!!b&&[b.x,b.y,b.width,b.height].every(Number.isFinite)&&b.width>=0&&b.height>=0;
// CSS is subpixel. Keep the document's permitted decimal coordinates instead
// of repeatedly rounding on multiple successive reparent operations.
const clean=(v:number)=>Math.round(v*1000)/1000;
const inPositionRange=(v:number)=>Number.isFinite(v)&&v>=-2000&&v<=2000;
const scaleOf=(nodes:readonly Node[])=>nodes.reduce((s,n)=>s*n.scale/100,1);
const inheritedWeight=(nodes:readonly Node[])=>[...nodes].reverse().find(n=>n.fontWeight)?.fontWeight;
function weightFor(n:Node,path:Node[],s:FontDefaults){
 return n.fontWeight??inheritedWeight(path)??s.token_weights[n.token]??s.token_weights[n.token==='tdp.reading'?'tdp.value':n.token]??s.font_weight;
}
function targetLabel(l:Layout,n:Node){
 return chain(l,n).map(node=>node.name||'Unnamed group').join(' / ');
}
export function groupSelectionTargets(l:Layout,ids:readonly string[]):{data:string;label:string}[]{
 const selected=selectedMetrics(l,ids);if(!selected)return [];
 return flatten(l.root).filter(n=>editableGroup(l,n)&&selected.some(m=>parent(l.root,m.id)?.id!==n.id)).map(n=>({data:n.id,label:targetLabel(l,n)}));
}
/** Single-object Data / Move to group uses the same measured-coordinate
 * transaction as multi-element grouping. Never use model.move(), which is
 * intended for layer ordering and initializes a new parent's local offsets. */
export function reparentTargets(l:Layout,id:string):{data:string;label:string}[]{
 const n=find(l.root,id),source=n&&parent(l.root,id);
 if(!n||!source||!selectableElement(l,n)||!editableGroup(l,source))return [];
 return flatten(l.root).filter(g=>g.id!==source.id&&editableGroup(l,g)&&!find(n,g.id)).map(g=>({data:g.id,label:targetLabel(l,g)}));
}
export function reparentElement(l:Layout,id:string,boxes:Record<string,Box>,targetId:string,settings:FontDefaults={font_weight:'regular',token_weights:{}}):GroupSelectionResult{
 const n=find(l.root,id),source=n&&parent(l.root,id);
 if(!n||!source||!selectableElement(l,n))return {layout:l,error:'Select a visible, unlocked element.'};
 if(targetId===source.id)return {layout:l,groupId:targetId};
 if(find(n,targetId))return {layout:l,error:'An element cannot move into itself or its descendants.'};
 return moveSelected(l,[n],boxes,{kind:'existing',targetId},settings);
}
export function groupSelection(l:Layout,ids:readonly string[],boxes:Record<string,Box>,action:GroupSelectionAction,settings:FontDefaults={font_weight:'regular',token_weights:{}}):GroupSelectionResult{
 const selected=selectedMetrics(l,ids);
 if(!selected)return {layout:l,error:'Select at least two visible, unlocked metrics.'};
 return moveSelected(l,selected,boxes,action,settings);
}
function moveSelected(l:Layout,selected:Node[],boxes:Record<string,Box>,action:GroupSelectionAction,settings:FontDefaults):GroupSelectionResult{
 const fail=(error:string)=>({layout:l,error});
 const creating=action.kind==='new';
 const destination=creating?sharedOwner(l,selected):find(l.root,action.targetId);
 if(!destination||selected.some(n=>!!find(n,destination.id))||!editableGroup(l,destination))return fail('Choose a visible, unlocked Free Layout group.');
 if(selected.some(n=>!editableGroup(l,parent(l.root,n.id)!)))return fail('Unlock the source groups before moving their metrics.');
 const destinationBox=boxes[destination.id];
 if(!validBox(destinationBox)||selected.some(n=>!validBox(boxes[n.id])))return fail('Wait for the preview to finish measuring.');
 if(!creating&&selected.every(n=>parent(l.root,n.id)?.id===destination.id))return {layout:l,groupId:destination.id};
 if(creating&&flatten(l.root).length>=96)return fail('Limit: 96 elements. Remove an element first.');
 // A group occupies the frontmost selected branch in the common parent.
 // Within it, preserve the original document/paint order, independent of
 // which checkbox was selected first.
 const order=flatten(l.root).map(n=>n.id),selectedIds=new Set(selected.map(n=>n.id));
 const destOrigin=origin(l,destination,destinationBox);
 const localOrigin=creating?{x:Math.min(...selected.map(n=>boxes[n.id].x)),y:Math.min(...selected.map(n=>boxes[n.id].y))}:destOrigin;
 const newPos={x:clean(localOrigin.x-destOrigin.x),y:clean(localOrigin.y-destOrigin.y)};
 if(creating&&(!inPositionRange(newPos.x)||!inPositionRange(newPos.y)))return fail('The new group is outside the editable position range.');
 const destPath=chain(l,destination);
 const prepared=new Map<string,Partial<Node>>();
 for(const node of selected){
  if(!creating&&parent(l.root,node.id)?.id===destination.id)continue; // existing members retain authored coordinates
  const srcPath=chain(l,node).slice(0,-1);
  const x=clean(boxes[node.id].x-localOrigin.x),y=clean(boxes[node.id].y-localOrigin.y);
  if(!inPositionRange(x)||!inPositionRange(y))return fail('A metric is outside the destination position range.');
  const change:Partial<Node>={freeX:x,freeY:y};
  // The rendered font size depends on the ancestor scale. A group can
  // preserve every descendant with one compensated multiplier. For metrics,
  // only regular text uses this inherited CSS scale; other sizes are px.
  if(node.kind==='group'||(isTextMetric(node.token)&&!isCustomText(node.token))){
   const scale=clean(node.scale*scaleOf(srcPath)/scaleOf(destPath));
   if(scale<MIN_ELEMENT_SCALE||scale>MAX_ELEMENT_SCALE)return fail('Destination font scaling cannot preserve every metric. Choose a group with similar scaling.');
   if(Math.abs(scale-node.scale)>.0005)change.scale=scale;
  }
  const reweight=(n:Node,oldPath:Node[],newPath:Node[]):Node=>{
   if(n.kind==='group')return {...n,children:n.children.map(child=>reweight(child,[...oldPath,n],[...newPath,n]))};
   if(!isTextMetric(n.token))return n;
   const before=weightFor(n,oldPath,settings),after=weightFor(n,newPath,settings);
   if(before===after)return n;
   if(n.token==='tdp.value'&&!n.fontWeight&&!inheritedWeight(oldPath)&&(settings.token_weights['tdp.label']??settings.font_weight)!==before)throw Error('Split the combined TDP reading before moving it to a differently styled group.');
   return {...n,fontWeight:before};
  };
  try{
   const styled=reweight(node,srcPath,destPath);
   if(styled.fontWeight!==node.fontWeight)change.fontWeight=styled.fontWeight;
   if(node.kind==='group')change.children=styled.children;
  }catch(e){return fail(e instanceof Error?e.message:'Cannot preserve the existing text style.')}
  prepared.set(node.id,change);
 }
 const next=structuredClone(l);
 const target=find(next.root,destination.id)!;
 const moved=selected.map(n=>({...find(next.root,n.id)!,...prepared.get(n.id)}));
 const topBranch=(n:Node)=>{
  const path=chain(l,n),index=path.findIndex(v=>v.id===destination.id);
  return path[index+1]?.id;
 };
 const branches=new Set(creating?selected.map(topBranch):[]);
 const front=creating?destination.children.reduce((index,n,i)=>branches.has(n.id)?i:index,-1):-1;
 const frontRank=creating?order.indexOf(destination.children[front]?.id):-1;
 for(const n of selected){
  if(!prepared.has(n.id))continue;
  const source=parent(next.root,n.id)!;
  source.children=source.children.filter(c=>c.id!==n.id);
 }
 let groupId=target.id;
 if(creating){
  const used=new Set(order);let id=uid();while(used.has(id))id=uid();
  // Group owns only the measured selected readings. Neutral paint/font
  // settings preserve the individual styles and the existing sibling tree.
  const created=group((action.name??'New group').trim().slice(0,80)||'New group',moved,{id,free:true,freeX:newPos.x,freeY:newPos.y,gap:0,scale:100,padding:0});
  let index=target.children.findIndex(c=>order.indexOf(c.id)>frontRank);
  if(index<0)index=target.children.length;
  target.children.splice(index,0,created);
  groupId=created.id;
 }else{
  // Existing children and moved metrics are merged by their original
  // stacking order. Residents are not removed/reinserted (no position drift).
  target.children=[...target.children,...moved.filter(n=>prepared.has(n.id))].sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
 }
 try{validate(next)}catch(e){return fail(e instanceof Error?e.message:'Grouping is not valid.')}
 return {layout:next,groupId};
}
