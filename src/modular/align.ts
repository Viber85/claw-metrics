// SPDX-License-Identifier: GPL-3.0-only
// Align measured objects in the Free Layout canvas. Translate each measured
// edge back into its authored parent coordinates; descendants never move twice.
import {find,parent,flatten,type Layout,type Node} from './model';
import type {Box} from './free-layout';
import {selectableElement,selectableAnchor,isAncestor} from './selection';

export type Alignment = 'left'|'center-x'|'right'|'top'|'center-y'|'bottom';
export type Arrange = {align:Alignment}|{axis:'x'|'y';between:true}|{axis:'x'|'y';gap:number;keyId?:string};
export function selectableGroup(l:Layout,n:Node):boolean {
 return n.kind==='group'&&selectableElement(l,n);
}
/** The selection box may not contain children with negative free coordinates.
 * Distribution uses the full rendered extent of a selected group, including
 * such visible descendants, without changing its authored origin. */
export function distributionBoxes(l:Layout,ids:readonly string[],boxes:Record<string,Box>):Record<string,Box>{
 const out={...boxes};
 for(const id of ids){
  const n=find(l.root,id),box=boxes[id];if(n?.kind!=='group'||!box)continue;
  const visible=(item:Node):Box[]=>item.visible?[...(boxes[item.id]?[boxes[item.id]]:[]),...item.children.flatMap(visible)]:[];
  const measured=visible(n);
  const x=Math.min(...measured.map(b=>b.x)),y=Math.min(...measured.map(b=>b.y));
  const right=Math.max(...measured.map(b=>b.x+b.width)),bottom=Math.max(...measured.map(b=>b.y+b.height));
  if([x,y,right,bottom].every(Number.isFinite))out[id]={x,y,width:right-x,height:bottom-y};
 }
 return out;
}
const finiteBox=(b:Box|undefined):b is Box=>!!b&&[b.x,b.y,b.width,b.height].every(Number.isFinite)&&b.width>=0&&b.height>=0;
export function arrangeGroups(l:Layout,ids:readonly string[],boxes:Record<string,Box>,operation:Arrange):{layout:Layout;error?:string}{
 const fail=(error:string)=>({layout:l,error});
 const unique=[...new Set(ids)],selected=unique.map(id=>find(l.root,id));
 const between='between' in operation;
 const keyId='gap' in operation?operation.keyId:undefined;
 if(!selected.length||selected.some(n=>!n||!selectableAnchor(l,n)))return fail('Select visible elements.');
 if(selected.length===1&&!('align' in operation))return fail('Select at least two visible elements for spacing.');
 // The UI prevents overlapping subtrees too. Reject an imported or stale
 // selection instead of translating a child and its selected ancestor.
 if(unique.some(id=>unique.some(other=>other!==id&&isAncestor(l,other,id))))return fail('Select separate elements, not a group and its child.');
 if(keyId&&!ids.includes(keyId))return fail('Choose a key object from the selected elements.');
 if(!between&&selected.some(n=>n!.positionLocked&&n!.id!==keyId))return fail('Only the key object may be locked.');
 if(keyId&&selected.some(n=>n!.id!==keyId&&flatten(n!).some(child=>child.positionLocked)))return fail('A selected group contains a locked element. Use it as the key object or unlock its elements.');
 const nodes=selected as Node[],owner=parent(l.root,nodes[0].id);
 if(!owner||nodes.some(n=>!parent(l.root,n.id)?.free)||nodes.some(n=>!finiteBox(boxes[n.id])))return fail('Wait for the preview to finish measuring.');
 const dimensions=nodes.map(n=>({id:n.id,x:n.freeX??0,y:n.freeY??0}));
 const measured=between?distributionBoxes(l,ids,boxes):boxes;
 const axis='align' in operation?(['left','center-x','right'].includes(operation.align)?'x':'y'):operation.axis;
 const size=axis==='x'?'width':'height';
 const positions=new Map<string,number>(),order=flatten(l.root).map(n=>n.id);
 const edge=(b:typeof dimensions[number])=>measured[b.id][axis],extent=(b:typeof dimensions[number])=>measured[b.id][size];
 const translate=(b:typeof dimensions[number],target:number)=>Math.round(b[axis]+target-edge(b));
 if('align' in operation){
  let first=Math.min(...dimensions.map(edge)),last=Math.max(...dimensions.map(b=>edge(b)+extent(b)));
  if(dimensions.length===1){
   const b=boxes[owner.id];if(!finiteBox(b))return fail('Wait for the parent group to finish measuring.');
   const inset=owner.id===l.root.id?l:owner;
   const near=axis==='x'?(inset.paddingLeft??inset.paddingX??0):(inset.paddingTop??inset.paddingY??0);
   const far=axis==='x'?(inset.paddingRight??inset.paddingX??0):(inset.paddingBottom??inset.paddingY??0);
   first=b[axis]+near;last=Math.max(first,b[axis]+b[size]-far);
  }
  for(const b of dimensions){
   const value=['left','top'].includes(operation.align)?first:['right','bottom'].includes(operation.align)?last-extent(b):(first+last-extent(b))/2;
   positions.set(b.id,translate(b,value));
  }
 }else{
  const spatial=dimensions.slice().sort((a,b)=>edge(a)-edge(b)||order.indexOf(a.id)-order.indexOf(b.id));
  if(between){
   if(spatial.length<3)return fail('Select at least three elements to distribute between endpoints.');
   if(spatial.some(b=>!finiteBox(measured[b.id])))return fail('Wait for the preview to finish measuring.');
   // Use actual painted near/far edges rather than the last item's
   // leading coordinate. A tall object may extend below (or to the right
   // of) a later short one; that tall object is the true fixed endpoint.
   const first=spatial[0],last=spatial.reduce((far,b)=>edge(b)+extent(b)>=edge(far)+extent(far)?b:far,first);
   if(first.id===last.id)return fail('Choose two distinct outer elements; one element spans the entire selection.');
   const interior=spatial.filter(b=>b.id!==first.id&&b.id!==last.id);
   const occupied=extent(first)+interior.reduce((sum,b)=>sum+extent(b),0);
   const available=edge(last)-edge(first)-occupied;
   if(available<-.01)return fail('Not enough space between the outer elements.');
   const gap=Math.max(0,available)/(spatial.length-1);
   positions.set(first.id,first[axis]);positions.set(last.id,last[axis]);
   let cursor=edge(first)+extent(first)+gap;
   for(const b of interior){
    const value=translate(b,cursor);
    if(value!==b[axis]&&find(l.root,b.id)!.positionLocked)return fail('Unlock the element between the endpoints.');
    positions.set(b.id,value);cursor+=extent(b)+gap;
   }
  }else{
   if(!Number.isInteger(operation.gap)||operation.gap<0||operation.gap>2000)return fail('Enter a gap from 0 to 2000 px.');
   const keyIndex=keyId?spatial.findIndex(b=>b.id===keyId):0,key=spatial[keyIndex];
   positions.set(key.id,key[axis]);
   let cursor=edge(key)+extent(key)+operation.gap;
   for(const b of spatial.slice(keyIndex+1)){positions.set(b.id,translate(b,cursor));cursor+=extent(b)+operation.gap;}
   cursor=edge(key);
   for(const b of spatial.slice(0,keyIndex).reverse()){cursor-=extent(b)+operation.gap;positions.set(b.id,translate(b,cursor));}
  }
 }
 if([...positions.values()].some(v=>!Number.isFinite(v)||v<-2000||v>2000))return fail('Elements exceed the editor position range. Reduce the gap.');
 if(dimensions.every(b=>positions.get(b.id)===b[axis]))return {layout:l};
 const next=structuredClone(l);
 for(const [id,value] of positions){if(id===keyId||value===dimensions.find(b=>b.id===id)![axis])continue;const n=find(next.root,id)!;if(axis==='x')n.freeX=value;else n.freeY=value;}
 return {layout:next};
}
