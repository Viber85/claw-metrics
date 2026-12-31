// SPDX-License-Identifier: GPL-3.0-only
import {GradientPaintDef} from './GradientPaint';
import {indicatorSources,indicatorSettings,DEFAULT_SEGMENT_COUNT,DEFAULT_SEGMENT_GAP,type Node} from './model';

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
 let color=baseColor,gradient=settings.gradient,advancedGradient=node.fillGradient;
 if(value!==null)for(const threshold of settings.thresholds)if(value>=threshold.value){color=threshold.color;gradient=undefined;advancedGradient=undefined;}
 const w=node.width,h=node.height,shape=settings.shape;
 const t=Math.min(settings.thickness,shape==='horizontal'||shape==='segmented'?h:shape==='vertical'?w:Math.min(w,h)*.8);
 const radius=shape==='ring'?(Math.min(w,h)-t)/2:Math.min((w-t)/2,h-t);
 const cx=w/2,cy=shape==='semicircle'?(h+radius)/2:h/2;
 const start=shape==='ring'?-Math.PI/2:Math.PI,span=shape==='ring'?2*Math.PI:Math.PI;
 return {settings,value,fraction,color,gradient,advancedGradient,w,h,shape,t,radius,cx,cy,start,span};
}
// Segments map the reading to the nearest whole segment. Keep exact telemetry in the separate value element.
export function segmentGeometry(node:Node,fraction:number|null){
 const config=node.indicator??indicatorSettings(node.token),w=node.width,h=node.height;
 const count=config.segmentCount??DEFAULT_SEGMENT_COUNT,requestedGap=config.segmentGap??DEFAULT_SEGMENT_GAP;
 const lit=Math.min(count,Math.max(0,Math.floor((fraction??0)*count+.5)));
 const pitch=w/count,gap=Math.min(requestedGap,pitch*.8),width=(w-gap*(count-1))/count;
 const d=Math.min(w,h),angle=2*Math.PI/count;
 const capLimit=d*Math.sin(angle/2)/(2+Math.sin(angle/2));
 const thickness=Math.min(config.thickness,d*.8,config.rounded?capLimit:Infinity);
 const r=(d-thickness)/2;
 const cap=config.rounded?2*Math.asin(Math.min(1,thickness/(2*r))):0;
 const angularGap=Math.min(angle*.95,Math.min(requestedGap/r,angle*.8)+cap);
 return {count,lit,gap,width,angle,angularGap,thickness,r};
}
export function gradientColor(colors:string[],fraction:number,reverse=false):string{
 const position=Math.max(0,Math.min(1,reverse?1-fraction:fraction))*(colors.length-1);
 const index=Math.min(colors.length-2,Math.floor(position)),f=position-index;
 const a=parseInt(colors[index].slice(1),16),b=parseInt(colors[index+1].slice(1),16);
 return '#'+[16,8,0].map(shift=>Math.round(((a>>shift)&255)*(1-f)+((b>>shift)&255)*f).toString(16).padStart(2,'0').toUpperCase()).join('');
}
export function MetricIndicator({node,reading,color}:{node:Node;reading:unknown;color:string}){
 const {settings,value,fraction,color:fill,gradient,advancedGradient,w,h,shape,t,radius,cx,cy,start,span}=indicatorVisual(node,reading,color);
 const radiusFor=(width:number,height:number)=>settings.rounded?Math.min(width,height)/2:0;
 const arc=(f:number)=>{
  const point=(angle:number)=>[cx+radius*Math.cos(angle),cy+radius*Math.sin(angle)];
  const p=point(start),end=point(start+span*f);
  if(shape==='ring'&&f===1){const opposite=point(start+Math.PI);return `M${p} A${radius} ${radius} 0 1 1 ${opposite} A${radius} ${radius} 0 1 1 ${p}`;}
  return `M${p} A${radius} ${radius} 0 ${span*f>Math.PI?1:0} 1 ${end}`;
 };
 const track=settings.trackColor,alpha=settings.fillOpacity/100,trackAlpha=settings.trackOpacity/100;
 const f=fraction??0;
 // IDs contain the exact settings and geometry, so repeated preview copies
 // cannot accidentally reference a differently sized or colored definition.
 const stops=gradient?.reverse?[...gradient.colors].reverse():gradient?.colors;
 const id=['cmg',node.id,w,h,shape,t,f,...(stops||[]),settings.segmentCount,settings.segmentGap,settings.rounded].join('-').replace(/[^a-zA-Z0-9_-]/g,'_');
 const angular=shape==='ring'||shape==='semicircle'||shape==='radial-segments';
 const specHash=advancedGradient?Array.from(JSON.stringify(advancedGradient)).reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261).toString(36):'';
 const advancedId=['cmg-advanced',node.id,w,h,shape,specHash].join('-').replace(/[^a-zA-Z0-9_-]/g,'_');
 const paint=advancedGradient?'url(#'+advancedId+')':gradient&&!angular?'url(#'+id+')':fill;
 const radial=shape==='radial-segments',angleStart=radial?-Math.PI/2:start,angleSpan=radial?Math.PI*2:span;
 const angleCx=radial?w/2:cx,angleCy=radial?h/2:cy;
 const angularFill=(d:string,width:number,cap:'round'|'butt',a:number,b:number,_key:string|number)=>{
  if(advancedGradient||!gradient)return <path data-indicator-fill d={d} fill="none" stroke={advancedGradient?paint:fill} strokeOpacity={alpha} strokeWidth={width} strokeLinecap={cap}/>;
  const r=radial?segmentGeometry(node,fraction).r:radius;
  const closed=b-a>=2*Math.PI-.001,steps=Math.max(2,Math.ceil((b-a)*96/(Math.PI*2)));
  const point=(angle:number)=>[angleCx+r*Math.cos(angle),angleCy+r*Math.sin(angle)].join(',');
  const tint=(angle:number)=>gradientColor(gradient.colors,(angle-angleStart)/angleSpan,gradient.reverse);
  return <g data-indicator-fill opacity={alpha}>
  {Array.from({length:steps},(_,i)=>{const first=a+(b-a)*i/steps,last=a+(b-a)*(i+1)/steps,mid=(first+last)/2;return <path key={i} d={`M${point(first-(i>0?.003:0))} A${r} ${r} 0 0 1 ${point(last)}`} fill="none" stroke={tint(mid)} strokeWidth={width} strokeLinecap="butt"/>})}
  {cap==='round'&&!closed&&[a,b].map((z,i)=><circle key={i} cx={angleCx+r*Math.cos(z)} cy={angleCy+r*Math.sin(z)} r={width/2} fill={tint(z)}/>)}
  </g>;
 };

 const half=Math.max(2,Math.min(w*.35,12)),distance=half*.25,stroke=Math.max(1,Math.min(3,h*.15));
 return <svg data-metric-indicator={node.token} data-indicator-value={value===null?'unavailable':value} data-indicator-fraction={fraction??'unavailable'}
 width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
 aria-label={indicatorSources[node.token]?.label+': '+(value===null?'No data':value+' '+indicatorSources[node.token]?.unit)} style={{display:'block',overflow:'hidden'}}>
 {advancedGradient&&<defs><GradientPaintDef id={advancedId} spec={advancedGradient} width={w} height={h}/></defs>}
 {gradient&&!angular&&!advancedGradient&&<defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1={shape==='vertical'?h:0} x2={shape==='vertical'?0:w} y2="0">{stops!.map((c,i)=><stop key={i} offset={i/(stops!.length-1)} stopColor={c}/>)}</linearGradient></defs>}
 {shape==='segmented' ||shape==='radial-segments'?(()=>{
 const seg=segmentGeometry(node,fraction);
 return Array.from({length:seg.count},(_,i)=>{
  const active=i<seg.lit;
  if(shape==='segmented'){
   const x=i*(seg.width+seg.gap),y=(h-t)/2,rx=radiusFor(seg.width,t);
   return <g key={i} data-indicator-segment={i}><rect x={x} y={y} width={seg.width} height={t} rx={rx} fill={track} fillOpacity={trackAlpha}/>{active&&<rect data-indicator-fill x={x} y={y} width={seg.width} height={t} rx={rx} fill={paint} fillOpacity={alpha}/>}</g>;
  }
  const a=-Math.PI/2+i*seg.angle+seg.angularGap/2,b=a+seg.angle-seg.angularGap;
  const point=(angle:number)=>[w/2+seg.r*Math.cos(angle),h/2+seg.r*Math.sin(angle)];
  const d=`M${point(a)} A${seg.r} ${seg.r} 0 0 1 ${point(b)}`;
  const cap=settings.rounded?'round':'butt';
  return <g key={i} data-indicator-segment={i}><path d={d} fill="none" stroke={track} strokeOpacity={trackAlpha} strokeWidth={seg.thickness} strokeLinecap={cap}/>{active&&angularFill(d,seg.thickness,cap,a,b,i)}</g>;
 });
 })():shape==='horizontal'||shape==='vertical'?(()=>{
 const horizontal=shape==='horizontal',x=horizontal?0:(w-t)/2,y=horizontal?(h-t)/2:0,tw=horizontal?w:t,th=horizontal?t:h;
 const fw=horizontal?tw*f:tw,fh=horizontal?th:th*f;
 return <><rect x={x} y={y} width={tw} height={th} rx={radiusFor(tw,th)} fill={track} fillOpacity={trackAlpha}/>{f>0&&<rect data-indicator-fill x={x} y={horizontal?y:h-fh} width={fw} height={fh} rx={radiusFor(fw,fh)} fill={paint} fillOpacity={alpha}/>}</>;
 })():<><path d={arc(1)} fill="none" stroke={track} strokeOpacity={trackAlpha} strokeWidth={t} strokeLinecap={settings.rounded?'round':'butt'}/>
 {f>0&&angularFill(arc(f),t,settings.rounded?'round':'butt',start,start+span*f,'arc')}</>}
 {value===null&&<path data-indicator-unavailable d={`M${w/2-half} ${h/2} H${w/2-distance} M${w/2+distance} ${h/2} H${w/2+half}`} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="butt"/>}
 </svg>;
}
