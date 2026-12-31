// SPDX-License-Identifier: GPL-3.0-only
// A fixed logical text box and a separately transformed vector/text layer.
// Scaling only the glyph layer leaves selection, free positioning, padding,
// background and sibling geometry in ordinary CSS layout.
import {useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import type {TextSize} from './model';
export function TextSizeBox({size,naturalSize,style,children,contain=false,alignment}:{size:TextSize;naturalSize?:TextSize;style?:CSSProperties;children:ReactNode;contain?:boolean;alignment?:'left'|'center'|'right'}){
 const ref=useRef<HTMLSpanElement>(null);
 const [natural,setNatural]=useState<TextSize>(naturalSize??size);
 const fixedWidth=naturalSize?.width,fixedHeight=naturalSize?.height;
 useLayoutEffect(()=>{
  if(fixedWidth!==undefined&&fixedHeight!==undefined)return;
  const el=ref.current;if(!el)return;
  const read=()=>{
   const computed=el.ownerDocument.defaultView?.getComputedStyle(el);
   const width=parseFloat(computed?.width??'')||el.offsetWidth,height=parseFloat(computed?.height??'')||el.offsetHeight;
   if(width>0&&height>0)setNatural(previous=>Math.abs(previous.width-width)<.001&&Math.abs(previous.height-height)<.001?previous:{width,height});
  };
  read();
  const Observer=el.ownerDocument.defaultView?.ResizeObserver;
  if(!Observer)return;
  const observer=new Observer(read);observer.observe(el);
  return()=>observer.disconnect();
 // Reading content can change its intrinsic width on the same React commit.
 // Measure immediately rather than leaving a stale transform until the next
 // asynchronous ResizeObserver delivery (not guaranteed before the next paint).
 },[fixedWidth,fixedHeight,children]);
 const source=naturalSize??natural;
 const x=size.width/Math.max(.001,source.width),y=size.height/Math.max(.001,source.height);
 const sx=contain?Math.min(x,y):x,sy=contain?Math.min(x,y):y;
 return <span data-text-size="" style={{display:'block',position:'relative',width:size.width,height:size.height,flexShrink:0}}>
  <span ref={ref} data-text-size-ink="" style={{display:'flex',alignItems:'flex-start',width:'max-content',height:'max-content',...style,...(naturalSize?{width:naturalSize.width,height:naturalSize.height}:{}),position:'absolute',left:contain?(size.width-source.width*sx)*(alignment==='left'?0:alignment==='right'?1:.5):0,top:contain?(size.height-source.height*sy)/2:0,transform:`scale(${sx}, ${sy})`,transformOrigin:'top left'}}>
   {children}
  </span>
 </span>;
}
