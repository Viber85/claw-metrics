// SPDX-License-Identifier: GPL-3.0-only
import {useEffect,useRef,type PointerEvent as ReactPointerEvent} from 'react';
import {beginPinch,pinchView,type PinchBasis,type Point,type PreviewView} from './preview-touch';

type Event=ReactPointerEvent<HTMLDivElement>;
type Pan={point:Point;scroll:Point;started:boolean};
type Gesture={points:Map<number,Point>;mode:'idle'|'single'|'pinch'|'blocked';pan?:Pan;pinch?:{ids:[number,number];base:PinchBasis;captured:Set<number>}};
type Props={zoom:number;setView:(view:PreviewView)=>void;freezeFit:()=>void;suppressClick:()=>void;cancelEdits:()=>void;elementActive:()=>boolean;previewHidden:boolean};
const fresh=():Gesture=>({points:new Map(),mode:'idle'});
const point=(e:Event):Point=>({x:e.clientX,y:e.clientY});
const consume=(e:Event)=>{e.preventDefault();e.stopPropagation()};
const stage=(host:HTMLElement)=>host.querySelector<HTMLDivElement>('.claw-builder-stage');
const game=(host:HTMLElement)=>host.querySelector<HTMLDivElement>('.claw-builder-game-screen');
const capture=(host:HTMLElement,id:number)=>{try{if(!host.hasPointerCapture(id))host.setPointerCapture(id);return host.hasPointerCapture(id)}catch{return false}};
const release=(host:HTMLElement,id:number)=>{try{if(host.hasPointerCapture(id))host.releasePointerCapture(id)}catch{}};

export function usePreviewTouch(p:Props){
 const current=useRef<Gesture>(fresh()),latest=useRef(p);
 const queued=useRef<{view:PreviewView;window:Window;frame:number}|null>(null);
 latest.current=p;
 const clearView=()=>{
  const q=queued.current;if(!q)return;queued.current=null;q.window.cancelAnimationFrame(q.frame);
 };
 const queueView=(view:PreviewView,host:HTMLElement)=>{
  const win=host.ownerDocument.defaultView;
  if(!win){p.setView(view);return}
  if(queued.current){queued.current.view=view;return}
  const job={view,window:win,frame:0};queued.current=job;
  // Chrome emits one pointermove per changed finger. Coalesce the pair at
  // paint cadence, avoiding a temporary zoom on a parallel two-finger pan.
  job.frame=win.requestAnimationFrame(()=>{
   if(queued.current!==job)return;
   queued.current=null;latest.current.setView(job.view);
  });
 };
 const reset=()=>{
  clearView();
  const active=current.current;
  current.current=fresh();
  if(active.mode!=='idle'&&latest.current.elementActive())latest.current.cancelEdits();
 };
 useEffect(()=>{
  if(p.previewHidden)reset();
 },[p.previewHidden]);
 useEffect(()=>{
  const blur=()=>reset();
  const hide=()=>{if(document.hidden)reset()};
  window.addEventListener('blur',blur);
  document.addEventListener('visibilitychange',hide);
  return()=>{clearView();window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',hide)};
 },[]);
 const down=(e:Event):boolean=>{
  if(e.pointerType!=='touch')return false;
  const g=current.current,id=e.pointerId;
  if(g.points.has(id)){consume(e);return true}
  if(!g.points.size){
   const el=stage(e.currentTarget);
   g.points.set(id,point(e));g.mode='single';
   g.pan=el?{point:point(e),scroll:{x:el.scrollLeft,y:el.scrollTop},started:false}:undefined;
   // Let one tap select a reading; the existing move/scale handles still
   // own their specific single-pointer transactions.
   return false;
  }
  g.points.set(id,point(e));
  if(g.mode==='single'){
   // A second finger always takes over: discard the uncommitted layout
   // move/resize transaction before capturing the preview gesture.
   p.cancelEdits();p.freezeFit();
   const el=game(e.currentTarget);
   const ids=[...g.points.keys()].slice(0,2) as [number,number];
   if(el){
    const bounds=el.getBoundingClientRect();
    g.pinch={ids,base:beginPinch(p.zoom,{x:bounds.left,y:bounds.top},g.points.get(ids[0])!,g.points.get(ids[1])!),captured:new Set()};
    g.mode='pinch';
   }else g.mode='blocked';
   g.pan=undefined;
   for(const pointer of g.points.keys()){if(capture(e.currentTarget,pointer)&&g.pinch?.ids.includes(pointer))g.pinch.captured.add(pointer)}
  }else capture(e.currentTarget,id);
  p.suppressClick();consume(e);return true;
 };
 const move=(e:Event):boolean=>{
  const g=current.current,id=e.pointerId;
  if(!g.points.has(id))return false;
  g.points.set(id,point(e));
  if(g.mode==='pinch'){
   const session=g.pinch;
   // A released capture can be reported just before the next movement of
   // the affected finger. Another participant's move may arrive first, so
   // independently check both captures before changing the view.
   if(session&&[...session.captured].some(pointer=>!e.currentTarget.hasPointerCapture(pointer))){
    clearView();g.pinch=undefined;g.mode='blocked';
   }else if(session?.ids.includes(id))queueView(pinchView(session.base,g.points.get(session.ids[0])!,g.points.get(session.ids[1])!),e.currentTarget);
   p.suppressClick();consume(e);return true;
  }
  // Once either participant lifts, the remaining fingers are never
  // reinterpreted as a new element drag or selection.
  if(g.mode==='blocked'){p.suppressClick();consume(e);return true}
  if(p.elementActive())return false;
  const pan=g.pan,el=stage(e.currentTarget);
  if(!pan||!el)return false;
  const dx=e.clientX-pan.point.x,dy=e.clientY-pan.point.y;
  if(!pan.started&&Math.hypot(dx,dy)<4)return false;
  if(!pan.started){
   pan.started=true;capture(e.currentTarget,id);
   if(el.scrollWidth>el.clientWidth||el.scrollHeight>el.clientHeight)p.freezeFit();
  }
  el.scrollLeft=pan.scroll.x-dx;el.scrollTop=pan.scroll.y-dy;
  p.suppressClick();consume(e);return true;
 };
 const end=(e:Event,accept:boolean,lost=false):boolean=>{
  const g=current.current,id=e.pointerId;
  if(!g.points.has(id))return false;
  // Touch gives descendants implicit capture. Moving capture to our stable
  // preview may emit lostpointercapture on that old child; do not cancel
  // the gesture if the preview itself now owns the pointer.
  if(lost&&e.target!==e.currentTarget&&e.currentTarget.hasPointerCapture(id))return true;
  const multi=g.mode==='pinch'||g.mode==='blocked';
  if(g.mode==='pinch'&&g.pinch?.ids.includes(id)){
   clearView();
   if(accept){
    g.points.set(id,point(e));
    const s=g.pinch;p.setView(pinchView(s.base,g.points.get(s.ids[0])!,g.points.get(s.ids[1])!));
   }
   g.pinch=undefined;g.mode='blocked';
  }
  const consumed=multi||!!g.pan?.started;
  g.points.delete(id);
  if(!g.points.size)current.current=fresh();
  if(consumed){
   p.suppressClick();
   if(!lost)release(e.currentTarget,id);
   consume(e);
  }
  // If a one-finger element edit is live, let its original handler commit
  // on pointerup or discard on pointercancel/lostpointercapture.
  return consumed;
 };
 return {down,move,end};
}
