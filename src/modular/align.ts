// SPDX-License-Identifier: GPL-3.0-only
// Align sibling groups in the same Free Layout coordinate space. Preserve
// descendants, dimensions and order; never clamp a partial operation.
import {find,parent,type Layout,type Node} from './model';
import type {Box} from './free-layout';

export type Alignment = 'left'|'center-x'|'right'|'top'|'center-y'|'bottom';
export type Arrange = {align:Alignment}|{axis:'x'|'y';gap:number};
export function selectableGroup(l:Layout,n:Node):boolean {
 if(n.kind!=='group'||!n.visible||n.positionLocked||!parent(l.root,n.id)?.free)return false;
 for(let owner=parent(l.root,n.id);owner;owner=parent(l.root,owner.id))if(!owner.visible)return false;
 return true;
}
export function arrangeGroups(l:Layout,ids:readonly string[],boxes:Record<string,Box>,operation:Arrange):{layout:Layout;error?:string}{
 const fail=(error:string)=>({layout:l,error});
 const selected=[...new Set(ids)].map(id=>find(l.root,id));
 if(selected.length<2||selected.some(n=>!n||!selectableGroup(l,n)))return fail('Select at least two visible, unlocked groups.');
 const nodes=selected as Node[],owner=parent(l.root,nodes[0].id);
 if(!owner||nodes.some(n=>parent(l.root,n.id)?.id!==owner.id))return fail('Select groups within the same parent.');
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
  if(!Number.isInteger(operation.gap)||operation.gap<0||operation.gap>2000)return fail('Enter a gap from 0 to 2000 px.');
  const order=[...dimensions].sort((a,b)=>a[axis]-b[axis]||owner.children.findIndex(n=>n.id===a.id)-owner.children.findIndex(n=>n.id===b.id));
  let cursor=order[0][axis];
  // Use cumulative full-precision dimensions to keep 1 px rounding errors
  // from accumulating over a long chain.
  for(const b of order){positions.set(b.id,Math.round(cursor));cursor+=b[size]+operation.gap;}
 }
 if([...positions.values()].some(v=>!Number.isFinite(v)||v<-2000||v>2000))return fail('Groups exceed the editor position range. Reduce the gap.');
 if(dimensions.every(b=>positions.get(b.id)===b[axis]))return {layout:l};
 const next=structuredClone(l);
 for(const [id,value] of positions){const n=find(next.root,id)!;if(axis==='x')n.freeX=value;else n.freeY=value;}
 return {layout:next};
}
