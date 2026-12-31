import {GradientPaintDef} from './GradientPaint';
import type {GradientSpec} from './gradient-spec';
import {useId,useMemo} from 'react';
import {customTransform,shapePathData,shapeDefault,type ShapeSpec} from './custom-shapes';
import type {Node} from './model';
export function ShapePaint({shape,width,height,color,opacity=100,outline,outlineColor,outlineWidth=1,outlineOpacity=100,fillGradient,strokeGradient,label}:{shape:ShapeSpec;width:number;height:number;color:string;opacity?:number;outline?:boolean;outlineColor?:string;outlineWidth?:number;outlineOpacity?:number;fillGradient?:GradientSpec;strokeGradient?:GradientSpec;label?:string}){
 const id='cm-shape-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const path=useMemo(()=>shapePathData(shape,width,height),[shape,width,height]);
 const line=shape.kind==='line'||!shape.closed;
 const rad=shape.angle*Math.PI/180,dx=Math.cos(rad)/2,dy=Math.sin(rad)/2;
 return <svg width={width} height={height} viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{display:'block',overflow:'visible',opacity:opacity/100}} aria-label={label} data-custom-shape={shape.kind}>
  {shape.fill==='gradient'&&!line&&fillGradient&&<defs><GradientPaintDef id={id+'-fill'} spec={fillGradient} width={width} height={height} viewWidth={1000} viewHeight={1000}/></defs>}
  {strokeGradient&&(line||outline)&&<defs><GradientPaintDef id={id+'-stroke'} spec={strokeGradient} width={width} height={height} viewWidth={1000} viewHeight={1000} padding={outline?outlineWidth:2}/></defs>}
  {shape.fill==='gradient'&&!line&&!fillGradient&&<defs><linearGradient id={id} x1={.5-dx} y1={.5-dy} x2={.5+dx} y2={.5+dy}><stop offset="0" stopColor={color}/><stop offset="1" stopColor={shape.endColor}/></linearGradient></defs>}
  <path d={path} fill={line||shape.fill==='none'?'none':shape.fill==='gradient'?'url(#'+id+(fillGradient?'-fill':'')+')':color} stroke={strokeGradient&&(outline||line)?'url(#'+id+'-stroke)':outline?outlineColor||color:line?color:'none'} strokeOpacity={outlineOpacity/100} strokeWidth={outline?outlineWidth:line?2:0} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap={shape.lineCap??'round'}/>
 </svg>;
}
export function CustomShape({node,color}:{node:Node;color:string}){
 const shape=node.shape??shapeDefault();
 return <div style={{width:node.width,height:node.height,flexShrink:0,transform:customTransform(node.rotation,node.skew)}}><ShapePaint shape={shape} width={node.width} height={node.height} color={color} opacity={node.opacity} outline={node.outline} outlineColor={node.outlineColor} outlineWidth={node.outlineWidth} outlineOpacity={node.outlineOpacity} fillGradient={node.fillGradient} strokeGradient={node.strokeGradient} label={node.name}/></div>;
}
