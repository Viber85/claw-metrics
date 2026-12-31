// SPDX-License-Identifier: GPL-3.0-only
// Decoration is separate from layout, so reserved reading widths and measured
// geometry are unchanged when adding gradients or outlines.
import {useId,useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {gradientCss,type GradientSpec} from './gradient-spec';
import {GradientPaintDef} from './GradientPaint';
import type {TextOutline} from './model';

function usePaintSize(fixed?:{width:number;height:number},fallback={width:96,height:24}){
 const ref=useRef<HTMLSpanElement>(null);
 const [size,setSize]=useState(fixed??fallback);
 const fixedWidth=fixed?.width,fixedHeight=fixed?.height;
 useLayoutEffect(()=>{
  if(fixedWidth!==undefined&&fixedHeight!==undefined)return;
  const el=ref.current;if(!el)return;
  const read=()=>{
   const width=el.offsetWidth,height=el.offsetHeight;
   if(width>0&&height>0)setSize(old=>old.width===width&&old.height===height?old:{width,height});
  };
  read();
  const Observer=el.ownerDocument.defaultView?.ResizeObserver;
  if(!Observer)return;
  const observer=new Observer(read);observer.observe(el);
  return()=>observer.disconnect();
 },[fixedWidth,fixedHeight]);
 return {ref,size:fixed??size};
}
export function gradientBackgroundStyle(value:GradientSpec,width:number,height:number):CSSProperties{
 return {backgroundImage:gradientCss(value,width,height),backgroundSize:'100% 100%',backgroundRepeat:'no-repeat'};
}
function gradientTextStyle(value:GradientSpec,width:number,height:number):CSSProperties{
 return {...gradientBackgroundStyle(value,width,height),backgroundClip:'text',WebkitBackgroundClip:'text',color:'transparent',WebkitTextFillColor:'transparent'};
}
function textStroke(outline:TextOutline):CSSProperties{
 return {WebkitTextStroke:`${outline.width*2}px ${outline.color}`,paintOrder:'stroke fill'};
}
/** HTML glyph outline uses actual Chromium glyph strokes rather than a box.
 * For gradient fill, paint the same glyph's stroke behind the foreground,
 * so the stroke never reduces the readable opaque fill. The extra layer is
 * hidden from assistive technology and does not participate in layout. */
export function TextPaint({gradient,outline,children,style={},custom=false,fixed}:{gradient?:GradientSpec;outline?:TextOutline;children:ReactNode;style?:CSSProperties;custom?:boolean;fixed?:{width:number;height:number}}){
 const {ref,size}=usePaintSize(fixed);
 const clipping=custom&&outline?{overflow:'visible' as const,clipPath:`inset(-${outline.width}px)`}:{};
 const base:CSSProperties={display:'inline-flex',verticalAlign:'top',...style,...clipping};
 const attr=custom?{'data-custom-text':''}:{'data-text-paint':''};
 const fill=gradient?gradientTextStyle(gradient,size.width,size.height):{};
 if(!gradient||!outline)return <span {...attr} ref={ref} style={{...base,...fill,...(outline?textStroke(outline):{})}}>{children}</span>;
 // Keep the existing transform on both layers, so rotations and skew match
 // exactly. Overall text opacity belongs to their composite, not each layer.
 const {opacity,...layer}=base;
 return <span style={{position:'relative',display:custom?'block':'inline-flex',verticalAlign:'top',...(custom?{width:fixed?.width,height:fixed?.height}:{}),opacity}}>
  <span aria-hidden="true" data-text-outline="" style={{...layer,...textStroke(outline),position:'absolute',inset:0,pointerEvents:'none',color:'transparent',WebkitTextFillColor:'transparent'}}>{children}</span>
  <span {...attr} ref={ref} style={{...layer,...fill,position:'relative'}}>{children}</span>
 </span>;
}
/** Absolute decoration for group backgrounds; the transform applies only to
 * paint, never to the group's text or its measured layout. */
export function GroupGradientBackground({gradient,opacity,radius,boxShadow,skew=0}:{gradient:GradientSpec;opacity:number;radius?:CSSProperties['borderRadius'];boxShadow?:CSSProperties['boxShadow'];skew?:number}){
 const {ref,size}=usePaintSize(undefined,{width:180,height:44});
 return <span ref={ref} data-group-background="" data-group-gradient="" aria-hidden="true" style={{display:'block',position:'absolute',inset:0,pointerEvents:'none',zIndex:-1,borderRadius:radius,boxShadow,transform:skew?'skewX('+skew+'deg)':undefined,transformOrigin:'center'}}>
  <span style={{display:'block',position:'absolute',inset:0,borderRadius:'inherit',opacity:opacity/100,...gradientBackgroundStyle(gradient,size.width,size.height)}}/>
 </span>;
}
/** FPS is a specialised SVG digit atlas, so use SVG paint and stroke rather
 * than CSS background-clip (which works only for HTML text). */
export function FpsGlyphPaint({gradient,outline,metrics:m,text,width,height,fontSize}:{gradient?:GradientSpec;outline?:TextOutline;metrics:{left:number;top:number;lineUnits:number;advance:number;advances:Record<string,number>};text:string;width:number;height:number;fontSize:number}){
 const id='cm-fps-gradient-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const px=Math.max(1,fontSize);
 return <>
  {gradient&&<defs><GradientPaintDef id={id} spec={gradient} width={Math.max(1,width/m.lineUnits*px)} height={Math.max(1,height/m.lineUnits*px)} viewWidth={width} viewHeight={height} x={m.left} y={-m.top}/></defs>}
  <g stroke={outline?.color} strokeWidth={outline?2*outline.width*m.lineUnits/px:undefined} strokeLinejoin="round" fill={gradient?'url(#'+id+')':'currentColor'} style={{paintOrder:'stroke fill'}}>
   {Array.from(text).map((digit,index)=><text key={index} x={index*m.advance+(m.advance-m.advances[digit])/2} y={0} fontSize={m.lineUnits} style={{fontVariantNumeric:'normal',fontKerning:'none'}}>{digit}</text>)}
  </g>
 </>;
}
