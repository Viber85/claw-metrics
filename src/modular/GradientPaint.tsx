// SPDX-License-Identifier: GPL-3.0-only
import {useMemo} from 'react';
import {gradientImage,type GradientSpec} from './gradient-spec';
// Paint definition for existing vector shapes/indicators. The tile includes a
// physical-pixel margin when a stroke extends outside the original viewBox.
export function GradientPaintDef({id,spec,x=0,y=0,width,height,viewWidth=width,viewHeight=height,padding=0}:{id:string;spec:GradientSpec;x?:number;y?:number;width:number;height:number;viewWidth?:number;viewHeight?:number;padding?:number}){
 const padX=padding/Math.max(1,width)*viewWidth,padY=padding/Math.max(1,height)*viewHeight;
 const a=x-padX,b=y-padY,w=viewWidth+2*padX,h=viewHeight+2*padY;
 const href=useMemo(()=>gradientImage(spec,width,height,padding),[spec,width,height,padding]);
 return <pattern id={id} patternUnits="userSpaceOnUse" x={a} y={b} width={w} height={h} style={{overflow:'visible'}}>
  <image href={href} x={0} y={0} width={w} height={h} preserveAspectRatio="none"/>
 </pattern>;
}
