// SPDX-License-Identifier: GPL-3.0-only
import {useLayoutEffect,useRef,useState,type RefObject} from 'react';
import {DialogButton,Focusable,TextField,ToggleField,GamepadButton} from '@decky/ui';
import {find,isTextMetric,parent,type Layout} from './model';
import {readFreeBoxes,type Box} from './free-layout';
import {anchorResize,dimensionFactors,handleFactors,touchHandlePositions,resizeElement,snapResize,type Handle,type Boxes} from './resize';
import {FiMove,FiLock} from 'react-icons/fi';
import {CompactToggle,CompactNumber} from './CompactControls';
type Session={id:string;original:Layout;box:Box;boxes:Boxes;next:Layout;handle:Handle;pointer?:number;sx:number;sy:number;zoom:number;width:number;height:number;locked?:boolean};
type Props={layout:Layout;id:string;zoom:number;preview:RefObject<HTMLDivElement|null>;enabled:boolean;snap:boolean;commit:(l:Layout)=>void;freezeZoom:()=>void};
export function useResizeEditor(p:Props){
 const session=useRef<Session|null>(null);
 const [draft,setDraft]=useState<Layout|null>(null),[mode,setMode]=useState('');
 const [box,setBox]=useState<Box|null>(null),[guides,setGuides]=useState<{x?:number;y?:number}>({});
 const [padMode,setPadMode]=useState(true);
 const [pointerLocked,setPointerLocked]=useState(false),[manual,setManual]=useState({width:'',height:'',percent:'100'});
 const locked=pointerLocked,setLocked=setPointerLocked;
 const id=session.current?.id||p.id;
 const read=()=>readFreeBoxes(p.preview.current,p.zoom);
 const begin=(handle:Handle,id:string):Session|null=>{
  const boxes=read(),box=boxes[id],n=find(p.layout.root,id);
  if(!box||!n?.visible||n.positionLocked||box.width<=0||box.height<=0)return null;
  p.freezeZoom();
  return {id,original:p.layout,box,boxes,next:p.layout,handle,sx:0,sy:0,zoom:p.zoom,width:box.width,height:box.height};
 };
 const finish=(accept:boolean)=>{
  const d=session.current;session.current=null;setMode('');setDraft(null);setGuides({});
  if(accept&&d&&d.next!==d.original)p.commit(d.next);
 };
 const open=(id:string)=>{
  if(session.current){finish(true);return}
  const d=begin('se',id);if(!d)return;session.current=d;
  setMode(id);setPadMode(true);setManual({width:String(Math.round(d.width)),height:String(Math.round(d.height)),percent:'100'});
 };
 const update=(d:Session,w:number|undefined,h:number|undefined,ratio:boolean)=>{
  if((w!==undefined&&(!Number.isFinite(w)||w<=0))||(h!==undefined&&(!Number.isFinite(h)||h<=0)))return;
  const f=dimensionFactors(d.box,w,h,ratio);
  d.width=d.box.width*f.x;d.height=d.box.height*f.y;
  d.next=resizeElement(d.original,d.id,f,d.boxes);setDraft(d.next);
 };
 const step=(dx:number,dy:number)=>{
  const d=session.current;if(!d||!mode||(!dx&&!dy))return false;
  if(locked){if(dx)update(d,Math.max(1,d.width+dx),undefined,true);else update(d,undefined,Math.max(1,d.height+dy),true)}
  else update(d,Math.max(1,d.width+dx),Math.max(1,d.height+dy),false);
  setManual({width:String(Math.round(d.width)),height:String(Math.round(d.height)),percent:String(Math.round(d.width/d.box.width*100))});return true;
 };
 // Cancel staged edits on an outside layout replacement, never save a
 // dangling transaction across a new design or closed inspector.
 useLayoutEffect(()=>{if(session.current&&session.current.original!==p.layout)finish(false)},[p.layout]);
 useLayoutEffect(()=>{
  const el=p.preview.current;
  if(!el||!id||!p.enabled){setBox(null);return}
  const measure=()=>{
   const node=Array.from(el.querySelectorAll<HTMLElement>('.hud-node[data-node-id]')).find(n=>n.dataset.nodeId===id);
   if(!node){setBox(null);return}
   const b=node.getBoundingClientRect(),host=el.getBoundingClientRect();
   // Size fields remain usable even when the element is outside the zoomed viewport.
   if(b.width<=0||b.height<=0){setBox(null);return}
   const next={x:b.left-host.left,y:b.top-host.top,width:b.width,height:b.height};
   setBox(old=>old&&Object.keys(next).every(k=>Math.abs(old[k as keyof Box]-next[k as keyof Box])<.25)?old:next);
   const d=session.current;
   if(d&&d.pointer===undefined&&d.next!==d.original){
    const w=b.width/d.zoom,h=b.height/d.zoom;
    // Keep fine adjustment responsive when the intrinsic/layout limit is
    // reached, while preserving subpixel accumulated requests.
    if(Math.abs(w-d.width)>Math.max(3,w*.02))d.width=w;
    if(Math.abs(h-d.height)>Math.max(3,h*.02))d.height=h;
   }
   if(d&&d.pointer!==undefined&&d.next!==d.original){
    const corrected=anchorResize(d.next,d.original,d.id,d.handle,d.box,{...next,width:b.width/d.zoom,height:b.height/d.zoom});
    if(corrected!==d.next){d.next=corrected;setDraft(corrected)}
   }
  };
  measure();el.addEventListener('scroll',measure,true);
  const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);ro?.observe(el);
  const n=Array.from(el.querySelectorAll<HTMLElement>('.hud-node[data-node-id]')).find(n=>n.dataset.nodeId===id);if(n)ro?.observe(n);
  return()=>{el.removeEventListener('scroll',measure,true);ro?.disconnect()};
 },[id,draft,p.layout,p.zoom,p.enabled]);
 const down=(e:React.PointerEvent<HTMLDivElement>)=>{
  const h=(e.target as Element).closest<HTMLElement>('[data-resize-handle]');
  if(!p.enabled||!h||session.current||e.button!==0)return false;
  const d=begin(h.dataset.resizeHandle as Handle,id);if(!d)return false;
  d.pointer=e.pointerId;d.sx=e.clientX;d.sy=e.clientY;d.locked=pointerLocked;session.current=d;setDraft(d.original);
  e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault();e.stopPropagation();return true;
 };
 const move=(e:React.PointerEvent<HTMLDivElement>)=>{
  const d=session.current;if(!d||d.pointer!==e.pointerId)return false;
  let dx=(e.clientX-d.sx)/d.zoom,dy=(e.clientY-d.sy)/d.zoom;
  const owner=parent(d.original.root,d.id);
  if(p.snap&&owner?.free){
   const hostBox=d.boxes[owner.id],pad=owner.id===d.original.root.id?d.original:owner;
   const gridOrigin=hostBox?{x:hostBox.x+(pad.paddingLeft??pad.paddingX??0),y:hostBox.y+(pad.paddingTop??pad.paddingY??0)}:undefined;
   const b=snapResize(d.box,d.handle,dx,dy,owner.children.filter(c=>c.id!==d.id&&d.boxes[c.id]).map(c=>d.boxes[c.id]),4/d.zoom,d.locked,gridOrigin);
   dx=b.dx;dy=b.dy;
   const host=e.currentTarget.getBoundingClientRect();
   setGuides({x:b.guideX===undefined?undefined:b.guideX*d.zoom-host.left,y:b.guideY===undefined?undefined:b.guideY*d.zoom-host.top});
  }
  const f=d.locked?handleFactors(d.box,d.handle,dx,dy):dimensionFactors(d.box,Math.max(1,d.box.width+dx),Math.max(1,d.box.height+dy),false);
  const next=resizeElement(d.original,d.id,f,d.boxes);
  d.next=anchorResize(next,d.original,d.id,d.handle,d.box,{...d.box,width:d.box.width*f.x,height:d.box.height*f.y});
  setDraft(d.next);e.preventDefault();e.stopPropagation();return true;
 };
 const up=(e:React.PointerEvent<HTMLDivElement>,accept:boolean)=>{
  const d=session.current;if(!d||d.pointer!==e.pointerId)return false;
  finish(accept);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);e.preventDefault();e.stopPropagation();return true;
 };
 const key=(e:React.KeyboardEvent)=>{
  if(!mode||!padMode||['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement)?.tagName))return false;
  const dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;
  if(step(dx,dy)){e.preventDefault();e.stopPropagation();return true}return false;
 };
 const direction=(e:any)=>{
  if(!mode||!padMode||['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName))return;
  const k=e.detail.button,dx=k===GamepadButton.DIR_LEFT?-1:k===GamepadButton.DIR_RIGHT?1:0,dy=k===GamepadButton.DIR_UP?-1:k===GamepadButton.DIR_DOWN?1:0;
  if(step(dx,dy)){e.preventDefault();e.stopPropagation()}
 };
 const viewport=p.preview.current;
 const intersects=box&&viewport&&box.x+box.width>=0&&box.y+box.height>=0&&box.x<=viewport.clientWidth&&box.y<=viewport.clientHeight;
 const positions=box&&viewport&&intersects?touchHandlePositions(box,{width:viewport.clientWidth,height:viewport.clientHeight}):null;
 const selected=find(p.layout.root,id);
 const textElement=selected?.kind==='metric'&&isTextMetric(selected.token);
 const elementLocked=!!selected?.positionLocked;
 const movable=!!parent(p.layout.root,id)?.free&&!elementLocked;
 const chrome=box&&positions&&p.enabled&&!mode&&<div className="cm-resize-selection" style={{left:box.x,top:box.y,width:box.width,height:box.height}}>
  {movable&&<span role="presentation" title="Move element" data-move-handle={id} className="cm-transform-handle cm-move-handle" style={{left:positions.move.x-box.x,top:positions.move.y-box.y}}><FiMove/></span>}
  {!elementLocked&&<span role="presentation" title="Scale element" data-resize-handle="se" className="cm-transform-handle cm-resize-handle" style={{left:positions.scale.x-box.x,top:positions.scale.y-box.y}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 5l14 14M5 12V5h7M12 19h7v-7"/></svg></span>}
  {elementLocked&&<span className="cm-locked-label" style={{top:Math.max(-28,4-box.y)}}><FiLock/> Locked</span>}
  <span className="cm-resize-size" style={!elementLocked?{left:positions.scale.x+96<=p.preview.current!.clientWidth?positions.scale.x-box.x+14:Math.max(4,positions.scale.x-96)-box.x,top:Math.max(4,Math.min(p.preview.current!.clientHeight-22,positions.scale.y-9))-box.y}:undefined}>{Math.round(box.width/p.zoom)} × {Math.round(box.height/p.zoom)}</span>
 </div>;
 const proportionControl=<CompactToggle label="Lock proportions" checked={pointerLocked} onChange={setPointerLocked}/>;
 const exactSize=(width:number|undefined,height:number|undefined)=>{
  if(session.current)return;
  const d=begin('se',id);if(!d)return;
  const factors=dimensionFactors(d.box,width,height,pointerLocked);
  const next=resizeElement(d.original,d.id,factors,d.boxes);
  if(next!==d.original)p.commit(next);
 };
 const preciseFields=box&&id&&!elementLocked&&<><CompactNumber key={id+':width'} label="Width (px)" value={Math.round(box.width/p.zoom)} min={1} max={Math.max(2000,Math.round(box.width/p.zoom))} onChange={v=>exactSize(v,undefined)}/>
  <CompactNumber key={id+':height'} label="Height (px)" value={Math.round(box.height/p.zoom)} min={1} max={Math.max(2000,Math.round(box.height/p.zoom))} onChange={v=>exactSize(undefined,v)}/>
  {proportionControl}{textElement&&<small>Unlock to stretch text horizontally or vertically. Advanced only.</small>}</>;

 const fields=mode&&<div className="cm-transform">
  <strong>Scale · {find(p.layout.root,mode)?.name}</strong>
  <small>Actual: {box?Math.round(box.width/p.zoom)+' × '+Math.round(box.height/p.zoom)+' px':'—'}</small>
  <CompactToggle label="Lock proportions" checked={locked} onChange={setLocked}/>
  <TextField label="Width (px)" value={manual.width} onChange={e=>setManual(v=>({...v,width:e.target.value}))}/>
  <TextField label="Height (px)" value={manual.height} onChange={e=>setManual(v=>({...v,height:e.target.value}))}/>
  {locked?<Focusable flow-children="row" className="claw-builder-tools"><DialogButton onClick={()=>{const d=session.current;if(d)update(d,Number(manual.width),undefined,true)}}>Set width</DialogButton><DialogButton onClick={()=>{const d=session.current;if(d)update(d,undefined,Number(manual.height),true)}}>Set height</DialogButton></Focusable>:<DialogButton onClick={()=>{const d=session.current;if(d)update(d,Number(manual.width),Number(manual.height),false)}}>Set size</DialogButton>}
  <TextField label="Scale from start (%)" value={manual.percent} onChange={e=>setManual(v=>({...v,percent:e.target.value}))}/>
  <DialogButton onClick={()=>{const d=session.current;if(d)update(d,d.box.width*Number(manual.percent)/100,undefined,true)}}>Set scale</DialogButton>
  <DialogButton onClick={()=>setPadMode(v=>!v)}>{padMode?'D-pad: resize · X':'D-pad: navigate · X'}</DialogButton>
  <small>Y confirms, B cancels. X switches D-pad between 1 px resizing and field navigation. Unlocked width and height resize independently; lock to keep proportions.</small>
  <CompactNumber label="Fine width (px)" value={Math.round(session.current?.width??0)} min={1} max={Math.max(2000,Math.round(session.current?.width??0))} onChange={v=>{const d=session.current;if(d){update(d,v,locked?undefined:d.height,locked);setManual(m=>({...m,width:String(Math.round(d.width)),height:String(Math.round(d.height))}))}}}/>
  <CompactNumber label="Fine height (px)" value={Math.round(session.current?.height??0)} min={1} max={Math.max(2000,Math.round(session.current?.height??0))} onChange={v=>{const d=session.current;if(d){update(d,locked?undefined:d.width,v,locked);setManual(m=>({...m,width:String(Math.round(d.width)),height:String(Math.round(d.height))}))}}}/>
  <Focusable flow-children="row" className="claw-builder-tools"><DialogButton onClick={()=>finish(false)}>Cancel</DialogButton><DialogButton onClick={()=>finish(true)}>Confirm scale</DialogButton></Focusable>
 </div>;
 return {draft,mode,id,active:!!session.current,isActive:()=>!!session.current,preciseFields,open,finish,down,move,up,key,direction,chrome,fields,guides,togglePad:()=>setPadMode(v=>!v),padMode};
}
