// SPDX-License-Identifier: GPL-3.0-only
// One detached move/scale transaction owns the shared selection handles.
// The preview pinch router can cancel it without leaving a partial edit.
import {useLayoutEffect,useRef,useState,type RefObject} from 'react';
import {FiMove} from 'react-icons/fi';
import {CompactToggle} from './CompactControls';
import {readFreeBoxes,type Box} from './free-layout';
import {dimensionFactors,handleFactors,snapResize,touchHandlePositions,type Boxes} from './resize';
import {multiTransformBox,multiTransformPeers,moveSelectionBy,scaleSelection,snapSelectionMove} from './multi-transform';
import type {Layout} from './model';

type Props={layout:Layout;ids:readonly string[];zoom:number;preview:RefObject<HTMLDivElement|null>;enabled:boolean;snap:boolean;commit:(l:Layout)=>void;freezeZoom:()=>void};
type Session={original:Layout;key:string;ids:string[];mode:'move'|'scale';box:Box;boxes:Boxes;peers:Box[];grid:{x:number;y:number};pointer:number;sx:number;sy:number;zoom:number;locked:boolean;next:Layout};
type Pointer=React.PointerEvent<HTMLDivElement>;
const consume=(e:Pointer)=>{e.preventDefault();e.stopPropagation()};
export function useMultiTransformEditor(p:Props){
 const session=useRef<Session|null>(null);
 const [draft,setDraft]=useState<Layout|null>(null);
 const [box,setBox]=useState<Box|null>(null);
 const [guides,setGuides]=useState<{x?:number;y?:number}>({});
 const [locked,setLocked]=useState(true);
 const key=JSON.stringify(p.ids);
 const ids=p.ids;
 const finish=(accept:boolean)=>{
  const d=session.current;if(!d)return;
  session.current=null;setDraft(null);setGuides({});
  if(accept&&d.next!==d.original)p.commit(d.next);
 };
 // Never carry a transaction across loading another layout, a selection
 // change or another editor tool taking over the preview.
 useLayoutEffect(()=>{const d=session.current;if(d&&(d.original!==p.layout||d.key!==key||!p.enabled||d.zoom!==p.zoom))finish(false)},[p.layout,key,p.enabled,p.zoom]);
 useLayoutEffect(()=>{
  const el=p.preview.current;
  if(!el||!p.enabled){setBox(null);return;}
  const measure=()=>{
   const logical=multiTransformBox(draft||p.layout,ids,readFreeBoxes(el,p.zoom)),host=el.getBoundingClientRect();
   if(!logical){setBox(null);return;}
   const b={x:logical.x*p.zoom-host.left,y:logical.y*p.zoom-host.top,width:logical.width*p.zoom,height:logical.height*p.zoom};
   if(b.x+b.width<0||b.y+b.height<0||b.x>host.width||b.y>host.height){setBox(null);return;}
   setBox(old=>old&&(['x','y','width','height'] as const).every(k=>Math.abs(old[k]-b[k])<.25)?old:b);
  };
  measure();el.addEventListener('scroll',measure,true);
  const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);ro?.observe(el);
  // A font, nested size or viewport change can affect the real common frame.
  const selected=new Set(ids);
  for(const node of el.querySelectorAll<HTMLElement>('.hud-node[data-node-id]')){
   for(let current:HTMLElement|null=node;current;current=current.parentElement){
    if(current===el)break;
    if(selected.has(current.dataset.nodeId??'')){ro?.observe(node);break;}
   }
  }
  return()=>{el.removeEventListener('scroll',measure,true);ro?.disconnect()};
 },[p.layout,draft,key,p.enabled,p.zoom]);
 const down=(e:Pointer)=>{
  const handle=(e.target as Element).closest<HTMLElement>('[data-multi-transform-handle]');
  if(!handle||!p.enabled||session.current||e.button!==0)return false;
  const mode=handle.dataset.multiTransformHandle;if(mode!=='move'&&mode!=='scale')return false;
  const boxes=readFreeBoxes(p.preview.current,p.zoom),b=multiTransformBox(p.layout,ids,boxes);
  if(!b)return false;
  const root=boxes[p.layout.root.id];
  const grid={x:(root?.x??b.x)+(p.layout.paddingLeft??p.layout.paddingX??0),y:(root?.y??b.y)+(p.layout.paddingTop??p.layout.paddingY??0)};
  const d:Session={original:p.layout,key,ids:[...ids],mode,box:b,boxes,peers:multiTransformPeers(p.layout,ids,boxes),grid,pointer:e.pointerId,sx:e.clientX,sy:e.clientY,zoom:p.zoom,locked,next:p.layout};
  p.freezeZoom();session.current=d;setDraft(d.original);
  try{e.currentTarget.setPointerCapture(e.pointerId)}catch{/* lost capture or synthetic pointer */}
  consume(e);return true;
 };
 const move=(e:Pointer)=>{
  const d=session.current;if(!d||e.pointerId!==d.pointer)return false;
  let dx=(e.clientX-d.sx)/d.zoom,dy=(e.clientY-d.sy)/d.zoom;
  if(Math.hypot(dx,dy)*d.zoom<3&&d.next===d.original){consume(e);return true;}
  let guideX:number|undefined,guideY:number|undefined;
  if(d.mode==='move'){
   if(p.snap){const pos=snapSelectionMove(d.box,dx,dy,d.peers,6/d.zoom,d.grid);dx=pos.dx;dy=pos.dy;guideX=pos.guideX;guideY=pos.guideY}
   d.next=moveSelectionBy(d.original,d.ids,dx,dy);
  }else{
   if(p.snap){const pos=snapResize(d.box,'se',dx,dy,d.peers,4/d.zoom,d.locked,d.grid);dx=pos.dx;dy=pos.dy;guideX=pos.guideX;guideY=pos.guideY;}
   const f=d.locked?handleFactors(d.box,'se',dx,dy):dimensionFactors(d.box,Math.max(1,d.box.width+dx),Math.max(1,d.box.height+dy),false);
   d.next=scaleSelection(d.original,d.ids,d.boxes,f,d.locked);
  }
  const host=e.currentTarget.getBoundingClientRect();
  setGuides({x:guideX===undefined?undefined:guideX*d.zoom-host.left,y:guideY===undefined?undefined:guideY*d.zoom-host.top});
  setDraft(d.next);consume(e);return true;
 };
 const up=(e:Pointer,accept:boolean)=>{
  const d=session.current;if(!d||e.pointerId!==d.pointer)return false;
  finish(accept);
  try{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)}catch{}
  consume(e);return true;
 };
 const positions=box&&p.preview.current?touchHandlePositions(box,{width:p.preview.current.clientWidth,height:p.preview.current.clientHeight}):null;
 const chrome=box&&positions&&p.enabled&&<div className="cm-resize-selection" data-multi-transform="true" style={{left:box.x,top:box.y,width:box.width,height:box.height}}>
  <span role="presentation" title="Move selection" aria-label="Move selection" data-multi-transform-handle="move" className="cm-transform-handle cm-move-handle" style={{left:positions.move.x-box.x,top:positions.move.y-box.y}}><FiMove/></span>
  <span role="presentation" title="Scale selection" aria-label="Scale selection" data-multi-transform-handle="scale" className="cm-transform-handle cm-resize-handle" style={{left:positions.scale.x-box.x,top:positions.scale.y-box.y}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 5l14 14M5 12V5h7M12 19h7v-7"/></svg></span>
  <span className="cm-resize-size" style={{left:positions.scale.x+96<=p.preview.current!.clientWidth?positions.scale.x-box.x+14:Math.max(4,positions.scale.x-96)-box.x,top:Math.max(4,Math.min(p.preview.current!.clientHeight-22,positions.scale.y-9))-box.y}}>{Math.round(box.width/p.zoom)} × {Math.round(box.height/p.zoom)}</span>
 </div>;
 const proportionControl=<CompactToggle label="Lock proportions" checked={locked} onChange={setLocked} disabled={!!session.current}/>;
 return {draft,active:!!session.current,isActive:()=>!!session.current,down,move,up,finish,chrome,guides,proportionControl};
}
