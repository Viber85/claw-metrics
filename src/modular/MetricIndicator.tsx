// SPDX-License-Identifier: GPL-3.0-only
import {indicatorSources,indicatorSettings,type Node} from './model';

// Matching native code in claw_modular_imgui.h uses the same units, range,
// geometry and exact source reading. Never use preview values while live.
export function indicatorValue(token:string,value:unknown):number|null{
 const unit=indicatorSources[token]?.unit;
 if(unit===undefined||value==null)return null;
 let text=String(value).trim();
 if(text.length>128||text.includes('--'))return null;
 let n:number;
 if(token==='indicator.battery.power'){
  // The actual source may start with a configurable display label.
  const part=text.match(/(?:^|\s)(-?\d+(?:\.\d+)?)\s*W$/);
  n=part?Number(part[1]):NaN;
 }else if(unit==='°C'&&text.endsWith('°F')){
  const actual=text.slice(0,-2).trim();
  n=/^-?\d+(?:\.\d+)?$/.test(actual)?(Number(actual)-32)*5/9:NaN;
 }else{
  if(unit){if(!text.endsWith(unit))return null;text=text.slice(0,-unit.length).trim()}
  n=/^-?\d+(?:\.\d+)?$/.test(text)?Number(text):NaN;
 }
 if(!Number.isFinite(n)||Math.abs(n)>1000000||
    (unit==='%'&&(n<0||n>100))||(unit==='°C'&&(n<=0||n>150))||(unit==='MHz'&&n<=0)||(unit==='GiB'&&n<0)||
    ((token==='indicator.fps.value'||token==='indicator.fps.ms')&&n<=0)||(unit==='W'&&token!=='indicator.battery.power'&&n<0))return null;
 return n;
}
export function indicatorVisual(node:Node,reading:unknown,baseColor:string){
 const settings=node.indicator??indicatorSettings(node.token);
 const value=indicatorValue(node.token,reading);
 const fraction=value===null?null:Math.max(0,Math.min(1,(value-settings.min)/(settings.max-settings.min)));
 let color=baseColor;
 if(value!==null)for(const threshold of settings.thresholds)if(value>=threshold.value)color=threshold.color;
 const w=node.width,h=node.height,shape=settings.shape;
 const t=Math.max(1,Math.min(settings.thickness,shape==='horizontal'?h:shape==='vertical'?w:Math.min(w,h)*.8));
 const radius=shape==='ring'?(Math.min(w,h)-t)/2:Math.min((w-t)/2,h-t);
 const cx=w/2,cy=shape==='semicircle'?(h+radius)/2:h/2;
 const start=shape==='ring'?-Math.PI/2:Math.PI,span=shape==='ring'?2*Math.PI:Math.PI;
 return {settings,value,fraction,color,w,h,shape,t,radius,cx,cy,start,span};
}
export function MetricIndicator({node,reading,color}:{node:Node;reading:unknown;color:string}){
 const {settings,value,fraction,color:fill,w,h,shape,t,radius,cx,cy,start,span}=indicatorVisual(node,reading,color);
 const radiusFor=(width:number,height:number)=>settings.rounded?Math.min(width,height)/2:0;
 const arc=(f:number)=>{
  const point=(angle:number)=>[cx+radius*Math.cos(angle),cy+radius*Math.sin(angle)];
  const p=point(start),end=point(start+span*f);
  if(shape==='ring'&&f===1){const opposite=point(start+Math.PI);return `M${p} A${radius} ${radius} 0 1 1 ${opposite} A${radius} ${radius} 0 1 1 ${p}`;}
  return `M${p} A${radius} ${radius} 0 ${span*f>Math.PI?1:0} 1 ${end}`;
 };
 const track=settings.trackColor,alpha=settings.fillOpacity/100,trackAlpha=settings.trackOpacity/100;
 const f=fraction??0;
 const half=Math.max(2,Math.min(w*.35,12)),distance=half*.25,stroke=Math.max(1,Math.min(3,h*.15));
 return <svg data-metric-indicator={node.token} data-indicator-value={value===null?'unavailable':value} data-indicator-fraction={fraction??'unavailable'}
 width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
 aria-label={indicatorSources[node.token]?.label+': '+(value===null?'No data':value+' '+indicatorSources[node.token]?.unit)} style={{display:'block',overflow:'hidden'}}>
 {shape==='horizontal'||shape==='vertical'?(()=>{
 const horizontal=shape==='horizontal',x=horizontal?0:(w-t)/2,y=horizontal?(h-t)/2:0,tw=horizontal?w:t,th=horizontal?t:h;
 const fw=horizontal?tw*f:tw,fh=horizontal?th:th*f;
 return <><rect x={x} y={y} width={tw} height={th} rx={radiusFor(tw,th)} fill={track} fillOpacity={trackAlpha}/>{f>0&&<rect data-indicator-fill x={x} y={horizontal?y:h-fh} width={fw} height={fh} rx={radiusFor(fw,fh)} fill={fill} fillOpacity={alpha}/>}</>;
 })():<><path d={arc(1)} fill="none" stroke={track} strokeOpacity={trackAlpha} strokeWidth={t} strokeLinecap={settings.rounded?'round':'butt'}/>
 {f>0&&<path data-indicator-fill d={arc(f)} fill="none" stroke={fill} strokeOpacity={alpha} strokeWidth={t} strokeLinecap={settings.rounded?'round':'butt'}/>}</>}
 {value===null&&<path data-indicator-unavailable d={`M${w/2-half} ${h/2} H${w/2-distance} M${w/2+distance} ${h/2} H${w/2+half}`} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="butt"/>}
 </svg>;
}
