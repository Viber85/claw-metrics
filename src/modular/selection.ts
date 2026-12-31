// SPDX-License-Identifier: GPL-3.0-only
// Multi-object movement changes only authored free coordinates. A selected
// group carries its descendants; never apply the same translation twice.
import {find,parent,type Layout,type Node} from './model';

export function selectableAnchor(l:Layout,n:Node):boolean {
 if(!n.visible||!parent(l.root,n.id)?.free)return false;
 for(let owner=parent(l.root,n.id);owner;owner=parent(l.root,owner.id))if(!owner.visible)return false;
 return true;
}
export function selectableElement(l:Layout,n:Node):boolean {
 return !n.positionLocked&&selectableAnchor(l,n);
}
export function isAncestor(l:Layout,ancestor:string,id:string):boolean {
 for(let owner=parent(l.root,id);owner;owner=parent(l.root,owner.id))if(owner.id===ancestor)return true;
 return false;
}
export function toggleSelection(l:Layout,ids:readonly string[],id:string):string[] {
 const n=find(l.root,id);if(!n||!selectableElement(l,n))return [...ids];
 if(ids.includes(id))return ids.filter(other=>other!==id);
 // The most recently selected item wins for overlapping subtrees.
 return [...ids.filter(other=>!isAncestor(l,other,id)&&!isAncestor(l,id,other)),id];
}
function selectionNodes(l:Layout,ids:readonly string[]):Node[]|null {
 const unique=[...new Set(ids)];if(!unique.length)return null;
 const nodes=unique.map(id=>find(l.root,id));
 if(nodes.some(n=>!n||!selectableElement(l,n))||unique.some(id=>unique.some(other=>other!==id&&isAncestor(l,other,id))))return null;
 return nodes as Node[];
}
export type SelectionAxis={value:number;min:number;max:number};
// For siblings use the top-left authored position of the selection. Across
// parents use the first selected element as the coordinate reference; all
// other selected items still receive exactly the same physical pixel delta.
export function selectionFrame(l:Layout,ids:readonly string[]):{x:SelectionAxis;y:SelectionAxis;reference:string;sharedParent:boolean}|null {
 const nodes=selectionNodes(l,ids);if(!nodes)return null;
 const sharedParent=nodes.every(n=>parent(l.root,n.id)?.id===parent(l.root,nodes[0].id)?.id);
 const axis=(key:'freeX'|'freeY')=>{
  const values=nodes.map(n=>n[key]??0),lo=Math.min(...values),hi=Math.max(...values);
  const value=sharedParent?lo:values[0];
  return {value,min:value-2000-lo,max:value+2000-hi};
 };
 return {x:axis('freeX'),y:axis('freeY'),reference:sharedParent?(parent(l.root,nodes[0].id)?.name??'Overlay'):nodes[0].name,sharedParent};
}
export function translateSelection(l:Layout,ids:readonly string[],dx:number,dy:number):Layout {
 const nodes=selectionNodes(l,ids);if(!nodes||!Number.isFinite(dx)||!Number.isFinite(dy)||(!dx&&!dy))return l;
 const positions=nodes.map(n=>({id:n.id,x:(n.freeX??0)+dx,y:(n.freeY??0)+dy}));
 // Reject the whole operation rather than clamping objects individually.
 if(positions.some(p=>p.x<-2000||p.x>2000||p.y<-2000||p.y>2000))return l;
 const next=structuredClone(l);
 for(const p of positions){const n=find(next.root,p.id)!;if(dx)n.freeX=p.x;if(dy)n.freeY=p.y;}
 return next;
}
