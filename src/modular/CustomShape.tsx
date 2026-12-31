import {useId} from 'react';
import {pathData,primitiveNodes,shapeDefault,type ShapeSpec} from './custom-shapes';
import type {Node} from './model';
export function ShapePaint({shape,width,height,color,opacity=100,outline,outlineColor,outlineWidth=1,outlineOpacity=100,label}:{shape:ShapeSpec;width:number;height:number;color:string;opacity?:number;outline?:boolean;outlineColor?:string;outlineWidth?:number;outlineOpacity?:number;label?:string}){
 const id='cm-shape-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const line=shape.kind==='line'||!shape.closed;
 const rad=shape.angle*Math.PI/180,dx=Math.cos(rad)/2,dy=Math.sin(rad)/2;
 return <svg width={width} height={height} viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{display:'block',overflow:'visible',opacity:opacity/100}} aria-label={label} data-custom-shape={shape.kind}>
  {shape.fill==='gradient'&&!line&&<defs><linearGradient id={id} x1={.5-dx} y1={.5-dy} x2={.5+dx} y2={.5+dy}><stop offset="0" stopColor={color}/><stop offset="1" stopColor={shape.endColor}/></linearGradient></defs>}
  <path d={pathData(primitiveNodes(shape,width,height),shape.closed)} fill={line||shape.fill==='none'?'none':shape.fill==='gradient'?'url(#'+id+')':color} stroke={outline?outlineColor||color:line?color:'none'} strokeOpacity={outlineOpacity/100} strokeWidth={outline?outlineWidth:line?2:0} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/>
 </svg>;
}
export function CustomShape({node,color}:{node:Node;color:string}){
 const shape=node.shape??shapeDefault();
 return <div style={{width:node.width,height:node.height,flexShrink:0,transform:node.rotation?'rotate('+node.rotation+'deg)':undefined}}><ShapePaint shape={shape} width={node.width} height={node.height} color={color} opacity={node.opacity} outline={node.outline} outlineColor={node.outlineColor} outlineWidth={node.outlineWidth} outlineOpacity={node.outlineOpacity} label={node.name}/></div>;
}
