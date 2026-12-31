// SPDX-License-Identifier: GPL-3.0-only
// Align sibling elements in the same Free Layout coordinate space. Preserve
// descendants, dimensions and order; never clamp a partial operation.
import {find,parent,flatten,type Layout,type Node} from './model';
import type {Box} from './free-layout';
import {selectableElement,selectableAnchor} from './selection';

export type Alignment = 'left'|'center-x'|'right'|'top'|'center-y'|'bottom';
export type Arrange = {align:Alignment}|{axis:'x'|'y';between:true}|{axis:'x'|'y';gap:number;keyId?:string};
export function selectableGroup(l:Layout,n:Node):boolean {
 return n.kind==='group'&&selectableElement(l,n);
}
export function arrangeGroups(l:Layout,ids:readonly string[],boxes:Record<string,Box>,operation:Arrange):{layout:Layout;error?:string}{
 const fail=(error:string)=>({layout:l,error});
 const selected=[...new Set(ids)].map(id=>find(l.root,id));
 const between='between' in operation;
 const keyId='gap' in operation?operation.keyId:undefined;
 if(selected.length<2||selected.some(n=>!n||!selectableAnchor(l,n)))return fail('Select at least two visible elements.');
 if(keyId&&!ids.includes(keyId))return fail('Choose a key object from the selected elements.');
 if(!between&&selected.some(n=>n!.positionLocked&&n!.id!==keyId))return fail('Only the key object may be locked.');
 // Keyed distribution must not carry a position-locked descendant with a moving group.
 if(keyId&&selected.some(n=>n!.id!==keyId&&flatten(n!).some(child=>child.positionLocked)))return fail('A selected group contains a locked element. Use it as the key object or unlock its elements.');
 const nodes=selected as Node[],owner=parent(l.root,nodes[0].id);
 if(!owner||nodes.some(n=>parent(l.root,n.id)?.id!==owner.id))return fail('Select elements within the same parent.');
 if(nodes.some(n=>!boxes[n.id]||!Number.isFinite(boxes[n.id].width)||!Number.isFinite(boxes[n.id].height)))return fail('Wait for the preview to finish measuring.');
 const dimensions=nodes.map(n=>({id:n.id,x:n.freeX??0,y:n.freeY??0,width:boxes[n.id].width,height:boxes[n.id].height}));
 const axis='align' in operation?(['left','center-x','right'].includes(operation.align)?'x':'y'):operation.axis;
 const size=axis==='x'?'width':'height';
 const positions=new Map<string,number>();
 if('align' in operation){
  const first=Math.min(...dimensions.map(b=>b[axis]));
  const last=Math.max(...dimensions.map(b=>b[axis]+b[size]));
  for(const b of dimensions){
   const value=['left','top'].includes(operation.align)?first:['right','bottom'].includes(operation.align)?last-b[size]:(first+last-b[size])/2;
   positions.set(b.id,Math.round(value));
  }
 }else{
  const order=[...dimensions].sort((a,b)=>a[axis]-b[axis]||owner.children.findIndex(n=>n.id===a.id)-owner.children.findIndex(n=>n.id===b.id));
  if(between){
   if(order.length<3)return fail('Select at least three elements to distribute between endpoints.');
   const first=order[0],last=order[order.length-1],interior=order.slice(1,-1);
   const occupied=order.slice(0,-1).reduce((sum,b)=>sum+b[size],0);
   const available=last[axis]-first[axis]-occupied;
   if(available<-.01)return fail('Not enough space between the outer elements.');
   const gap=Math.max(0,available)/(order.length-1);
   positions.set(first.id,first[axis]);positions.set(last.id,last[axis]);
   let cursor=first[axis]+first[size]+gap;
   for(const b of interior){
    const value=Math.round(cursor);
    if(value!==b[axis]&&find(l.root,b.id)!.positionLocked)return fail('Unlock the element between the endpoints.');
    positions.set(b.id,value);cursor+=b[size]+gap;
   }
  }else{
   if(!Number.isInteger(operation.gap)||operation.gap<0||operation.gap>2000)return fail('Enter a gap from 0 to 2000 px.');
  // Preserve spatial order on both sides of the key, filling backwards from
  // its near edge and forwards from its far edge. Use full-precision widths
  // and heights so rounding does not accumulate over long chains.
  const keyIndex=keyId?order.findIndex(b=>b.id===keyId):0;
  const key=order[keyIndex];
  positions.set(key.id,key[axis]);
  let cursor=key[axis]+key[size]+operation.gap;
  for(const b of order.slice(keyIndex+1)){positions.set(b.id,Math.round(cursor));cursor+=b[size]+operation.gap;}
  cursor=key[axis];
  for(const b of order.slice(0,keyIndex).reverse()){cursor-=b[size]+operation.gap;positions.set(b.id,Math.round(cursor));}
  }
 }
 if([...positions.values()].some(v=>!Number.isFinite(v)||v<-2000||v>2000))return fail('Elements exceed the editor position range. Reduce the gap.');
 if(dimensions.every(b=>positions.get(b.id)===b[axis]))return {layout:l};
 const next=structuredClone(l);
 for(const [id,value] of positions){if(id===keyId||value===dimensions.find(b=>b.id===id)![axis])continue;const n=find(next.root,id)!;if(axis==='x')n.freeX=value;else n.freeY=value;}
 return {layout:next};
}
