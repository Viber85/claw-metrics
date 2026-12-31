import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {initialData,ModularHud} from './Hud';
import type {Layout,Node} from './model';
import type {Settings} from '../controller';

const gutter=8;
type Fit={x:number;y:number;scale:number;height:number};
const noop=()=>{};
const hasVisibleReading=(node:Node):boolean=>node.visible&&(node.kind==='metric'||node.children.some(hasVisibleReading));
export function SavedOverlayPreview({layout,settings,maxHeight=224,minHeight=64}:{layout:Layout;settings:Settings;maxHeight?:number;minHeight?:number}){
 // Crop to the content, not the original anchor/offset or entire game screen.
 // This preserves the saved geometry and styling without applying any edits.
 const viewport=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null);
 const [fit,setFit]=useState<Fit|null>(null);
 const empty=!hasVisibleReading(layout.root);
 const drawing=useMemo(()=>({...layout,anchor:'top-left',x:0,y:0}),[layout]);
 useLayoutEffect(()=>{
   const frame=viewport.current,canvas=stage.current;if(!frame||!canvas||empty)return;
   let active=true;
   const measure=()=>{
     if(!active)return;
     const w=frame.clientWidth;
     const base=canvas.getBoundingClientRect(),currentScale=base.width/canvas.offsetWidth;
     if(w<=2*gutter||!Number.isFinite(currentScale)||currentScale<=0)return;
     const boxes=Array.from(canvas.querySelectorAll<HTMLElement>('.hud-node[data-node-id], .hud-node[data-node-id] > [data-group-background]')).map(n=>n.getBoundingClientRect()).filter(b=>b.width>0&&b.height>0);
     if(!boxes.length)return;
     const left=(Math.min(...boxes.map(b=>b.left))-base.left)/currentScale;
     const top=(Math.min(...boxes.map(b=>b.top))-base.top)/currentScale;
     const width=(Math.max(...boxes.map(b=>b.right))-base.left)/currentScale-left;
     const height=(Math.max(...boxes.map(b=>b.bottom))-base.top)/currentScale-top;
     // Single-row strips need little vertical space; columns benefit from a
     // taller frame. Use four-pixel height increments and bounded cards.
     const targetHeight=Math.max(minHeight,Math.min(maxHeight,Math.ceil((Math.min(height,(w-2*gutter)*height/width)+2*gutter)/4)*4));
     const h=targetHeight-2;
     const scale=Math.min(1,(w-2*gutter)/width,(h-2*gutter)/height);
     if(!Number.isFinite(scale)||scale<=0)return;
     const next={scale,height:targetHeight,x:(w-width*scale)/2-left*scale,y:(h-height*scale)/2-top*scale};
     setFit(old=>old&&old.height===next.height&&Math.abs(old.x-next.x)<.05&&Math.abs(old.y-next.y)<.05&&Math.abs(old.scale-next.scale)<.00001?old:next);
   };
   measure();
   const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
   observer?.observe(frame);
   const root=canvas.querySelector('.hud-group-node');
   if(root)observer?.observe(root);
   void frame.ownerDocument.fonts?.ready.then(measure);
   return()=>{active=false;observer?.disconnect()};
 },[drawing,settings,empty,maxHeight,minHeight]);
 return <div ref={viewport} className="cm-saved-preview" aria-hidden="true" style={{height:empty?64:fit?.height}}>
   {empty?<small>Empty overlay</small>:<div ref={stage} className="cm-saved-preview-stage" style={{visibility:fit?'visible':'hidden',transform:fit?`translate(${fit.x}px,${fit.y}px) scale(${fit.scale})`:undefined}}>
     <ModularHud layout={drawing} settings={{...settings,enabled:true}} data={initialData} selected="" onSelect={noop} editing={false}/>
   </div>}
 </div>;
}
