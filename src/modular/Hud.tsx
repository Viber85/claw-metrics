import type {GradientSpec} from './gradient-spec';
import {TextPaint,GroupGradientBackground,FpsGlyphPaint} from './AppearancePaint';
import {GradientPaintDef} from './GradientPaint';
import {TextSizeBox} from './TextSizeBox';
import {CustomShape} from './CustomShape';
import {isCustomShape,isCustomText,textDefault,customTransform} from './custom-shapes';
import React,{useLayoutEffect,useRef,useState,useId} from 'react';
import {graphDefault,flatten,isGraph,isIcon,isIndicator,type Layout,type Node,type GraphPresentation,type TextOutline} from './model';
import {measureAdaptiveFree,freeReadingSlots,readingEnvelope} from './stable-readings';
import {MetricIcon,PlugIcon} from './MetricIcon';
import {MetricIndicator} from './MetricIndicator';
import {metricIcons} from './icon-data';
import {fpsFontMetrics} from './fps-font-metrics';
import {extraFontCSS,extraFontMetrics} from './selected-font-assets.generated';
const weights:any={light:300,regular:400,semibold:600,bold:700};
// Match the native renderer's reserved reading widths so alignment and spacing
// do not change when sample values are shorter than live values.
const slots:Record<string,string>={'fps.ms':'888.8 ms','cpu.load':'100%','cpu.temp':'888°C','cpu.clock':'8888 MHz','cpu.power':'88.8 W','gpu.load':'100%','gpu.temp':'888°C','gpu.clock':'8888 MHz','gpu.power':'88.8 W','gpu.junction':'888°C','gpu.fan':'88888 RPM','gpu.voltage':'8888 mV','ram.value':'888.8 GiB','vram.value':'888.8 GiB','vram.temp':'888°C','vram.clock':'8888 MHz','battery.value':'100%','battery.time':'88:88','time.value':'88:88','fps.average':'AVG 8888.8','fps.low1':'1% LOW 8888.8','ram.game':'GAME 888.8 GiB','ram.swap':'SWAP 888.8 GiB','tdp.reading':'100 W'};
export const initialData={fps:120,ms:11.9,average:81,low1:62,cpu:36,cpuTemp:54,cpuClock:3500,cpuPower:8.6,gpu:72,gpuTemp:52,gpuClock:1750,gpuPower:12.4,ram:12.6,gameRam:3.2,swap:0.4,vram:7.4,battery:79,batteryStatus:'Discharging',batteryHours:2.25,draw:27,tdp:28};
export function unitParts(token:string,value:string):[string,string]{
 const temperature=['cpu.temp','gpu.temp','gpu.junction','vram.temp'].includes(token);
 const suffix=temperature?(value.includes('°F')?'°F':'°C'):
  ['cpu.clock','gpu.clock','vram.clock'].includes(token)?' MHz':
  ['ram.value','vram.value','ram.game','ram.swap'].includes(token)?' GiB':
  token==='fps.ms'?' ms':
  ['cpu.power','gpu.power','battery.power','tdp.value','tdp.reading'].includes(token)?'W':
  ['cpu.load','gpu.load','battery.value'].includes(token)?'%':
  token==='gpu.voltage'?' mV':token==='gpu.fan'?(value.includes('RPM')?' RPM':'% FAN'):'';
 if(!suffix||!value.endsWith(suffix))return [value,''];
 const main=value.slice(0,-suffix.length);
 return /\d/.test(main)?[main.trimEnd(),suffix.trimStart()]:[value,''];
}
export function readingText(token:string,value:string,superscript:boolean){
 const [main,unit]=unitParts(token,value);
 // The gap belongs to the reading's full font size, never the smaller unit.
 return <span style={{display:'inline-flex',alignItems:'flex-start',verticalAlign:'top',columnGap:'.14em',height:superscript?'1.18em':'1em'}}><span style={{lineHeight:'1em',paddingTop:superscript?'.18em':0}}>{main}</span>{unit&&<span style={{lineHeight:'1em',fontSize:superscript?'.7em':'1em'}}>{unit}</span>}</span>;
}
// The intrinsic box is the maximum of reference and live text, like native
// prepare(). A flex/grid wrapper avoids an extra inherited inline line strut.
// Preserve the widest 0/8 glyph for the CURRENT digit count, not a fixed
// three-digit/three-decimal box. Digit-count changes may grow naturally.
export function readingReference(value:string,fallback:string){return (value||fallback).replace(/[0-9]/g,'8')}
export function ReservedReading({token,value,reference,superscript,widest,fixed}:{token:string;value:string;reference:string;superscript:boolean;widest?:string;fixed?:string}){
 // Native applies the same digit-cell substitution to every number in a
 // reference, including the numeric prefix in "1% LOW 888". Normalize the
 // hidden fixed envelope, not the actual visible reading.
 const fixedDigits=fixed===undefined?undefined:readingReference(fixed,fixed);
 return <span aria-hidden="true" style={{visibility:'hidden',display:'grid'}}>{[reference,reference.replace(/8/g,'0'),...(widest?[reference.replace(/8/g,widest)]:[]),...(fixedDigits?[fixedDigits,fixedDigits.replace(/8/g,'0'),...(widest?[fixedDigits.replace(/8/g,widest)]:[])]:[]),value].map((text,index)=><span key={index} style={{gridArea:'1 / 1',display:'flex'}}>{readingText(token,text,superscript)}</span>)}</span>;
}
export function batteryTime(count:number,status:string,hours:number,online=false){
 if(count<=0)return {text:'--',plugged:false};
 if(online||['Charging','Full','Not charging'].includes(status))return {text:'',plugged:true};
 if(status!=='Discharging'||!Number.isFinite(hours)||hours<=0||hours>=100)return {text:'--',plugged:false};
 const total=Math.floor(hours*60);
 return {text:total<1?'--':`${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`,plugged:false};
}
export function Plug(props:Parameters<typeof PlugIcon>[0]={}){return PlugIcon(props)}
export function fpsBox(value:string,weight:string='regular',sans=true,family='barlow',style='normal',atlasSize=18,fit=false){
 let metrics=(sans?extraFontMetrics?.[family]?.[style]?.[weight]:null)||fpsFontMetrics[(!sans?'sans':weight in fpsFontMetrics&&weight!=='sans'?weight:'regular') as keyof typeof fpsFontMetrics];
 // Selected fonts include the source glyph bounding boxes. Convert the
 // STB atlas's 2× horizontal / 1× vertical bitmap envelope back to font
 // units, so the SVG and native selection box have identical dimensions.
 if(metrics.digitBounds&&atlasSize>0){
  const scale=atlasSize/metrics.lineUnits;
  const boxes=Object.entries(metrics.digitBounds as Record<string,number[]>).map(([digit,[x0,y0,x1,y1]])=>{
   const dx=(metrics.advance-metrics.advances[digit])/2;
   return [(Math.floor(x0*scale*2)/2-.25)/scale+dx,Math.floor(y0*scale)/scale,(Math.ceil(x1*scale*2)/2+.25)/scale+dx,Math.ceil(y1*scale)/scale];
  });
  metrics={...metrics,left:Math.min(...boxes.map(b=>b[0])),bottom:Math.min(...boxes.map(b=>b[1])),right:Math.max(...boxes.map(b=>b[2])),top:Math.max(...boxes.map(b=>b[3]))};
 }
 const text=/^[0-9-]+$/.test(value)?value:'--';
 const last=Math.max(0,text.length-1)*metrics.advance;
 // Fit removes the outer unused digit-cell space while retaining the existing
 // FPS glyph paint/spacing and height. The opt-out path is byte-for-byte legacy.
 if(fit&&metrics.digitBounds&&/^[0-9]+$/.test(text)){
  const scale=atlasSize/metrics.lineUnits;
  if(scale>0){
   const bounds=metrics.digitBounds as Record<string,number[]>;
   const first=text[0],end=text[text.length-1];
   const offset=(digit:string)=>(metrics.advance-metrics.advances[digit])/2;
   if(bounds[first]&&bounds[end]){
    metrics={...metrics,left:(Math.floor(bounds[first][0]*scale*2)/2-.25)/scale+offset(first),right:(Math.ceil(bounds[end][2]*scale*2)/2+.25)/scale+offset(end)};
   }
  }
 }
 return {metrics,text,width:last+metrics.right-metrics.left,height:metrics.top-metrics.bottom};
}
export function FpsValue({value,weight,sans,family='barlow',style='normal',atlasSize=18,gradient,outline,effectiveSize=atlasSize,fit=false}:{value:string;weight:string;sans:boolean;family?:string;style?:string;atlasSize?:number;gradient?:GradientSpec;outline?:TextOutline;effectiveSize?:number;fit?:boolean}){
 const {metrics:m,text,width,height}=fpsBox(value,weight,sans,family,style,atlasSize,fit);
 return <svg data-fps-ink="true" role="img" aria-label={`${text} FPS`} width={`${width/m.lineUnits}em`} height={`${height/m.lineUnits}em`} viewBox={`${m.left} ${-m.top} ${width} ${height}`} style={{display:'block',overflow:'visible',fill:'currentColor',fontFamily:'inherit',fontWeight:'inherit'}}>
 {gradient||outline?<FpsGlyphPaint gradient={gradient} outline={outline} metrics={m} text={text} width={width} height={height} fontSize={effectiveSize}/>:Array.from(text).map((digit,index)=><text key={index} x={index*m.advance+(m.advance-m.advances[digit as keyof typeof m.advances])/2} y={0} fontSize={m.lineUnits} style={{fontVariantNumeric:'normal',fontKerning:'none'}}>{digit}</text>)}
 </svg>;
}
export function rgba(hex:string,opacity:number){const c=(hex||'161820').replace('#','');return `rgba(${parseInt(c.slice(0,2),16)},${parseInt(c.slice(2,4),16)},${parseInt(c.slice(4,6),16)},${opacity/100})`}
export function backgroundStyle(s:any):React.CSSProperties{
 const b=s.background,stops=b.stops.map((p:any)=>`${rgba(p.color,s.opacity)} ${p.position}%`).join(',');
 return {background:b.mode==='linear'?`linear-gradient(${b.angle}deg,${stops})`:b.mode==='radial'?`radial-gradient(circle ${b.radius*2}px at ${b.center_x}% ${b.center_y}%,${stops})`:rgba(b.color,s.opacity),borderRadius:s.rounding,boxShadow:b.outline_enabled?`inset 0 0 0 ${b.outline_width}px ${rgba(b.outline_color,b.outline_opacity)}`:undefined};
}
// Keep the raw telemetry untouched. History and smoothing operate exclusively
// on a detached presentation series; peak and overflow markers expose raw spikes.
export function graphDisplay(samples:number[],presentation:GraphPresentation) {
 const raw=samples.filter(v=>Number.isFinite(v)&&v>=0).slice(-presentation.history);
 const radius=({off:0,low:1,medium:2,high:4})[presentation.smoothing];
 const values=raw.map((v,i)=>{
   if(!radius)return v;
   const nearby=raw.slice(Math.max(0,i-radius),Math.min(raw.length,i+radius+1));
   return nearby.reduce((sum,n)=>sum+n,0)/nearby.length;
 });
 const peaks=raw.flatMap((v,i)=>{
   if(v<=values[i]+Math.max(1.5,v*.10))return [];
   const nearby=raw.slice(Math.max(0,i-4),Math.min(raw.length,i+5)).sort((a,b)=>a-b);
   const median=nearby[Math.floor(nearby.length/2)];
   // A local maximum above the surrounding baseline remains a visible raw
   // peak, including the leading/trailing edge and sustained stutter bursts.
   const local=raw.slice(Math.max(0,i-2),Math.min(raw.length,i+3));
   return v>=Math.max(...local)&&v>median+Math.max(2,median*.15)?[i]:[];
 });
 for(const i of peaks)values[i]=raw[i];
 return {raw,values,peaks};
}
function sampleFrametimes(game=false,output=false){
 const baseline=output?8.33:16.67;
 const scale=output ? .5 : 1;
 return Array.from({length:120},(_,i)=>baseline+scale*(Math.sin(i*.27)*2.1+Math.cos(i*.59)*1.2+(i%2===0?2.9:-2.9)+(i===102?14:0)+(game ? .6 : 0)));
}
type GraphProps={width:number;height:number;color:string;kind:string;live?:Record<string,number[]>;presentation?:GraphPresentation;overlayStyle?:string;strokeGradient?:GradientSpec;fillGradient?:GradientSpec;fillColor?:string};
type GraphPaintProps=Pick<GraphProps,'width'|'height'|'color'|'strokeGradient'|'fillGradient'|'fillColor'>&{paintId?:string};
// Define both paints in graph coordinates, not each bar or line segment's box.
// This keeps their colors stationary as telemetry scrolls and shares the
// existing bounded gradient cache across both the editor and Advanced HUD.
function graphPaint({width,height,color,strokeGradient,fillGradient,fillColor,paintId}:GraphPaintProps,style:string,thickness:number){
 const line=style!=='bars',area=['area','dual','dual_layer','bars'].includes(style);
 const lineId=paintId&&line&&strokeGradient?paintId+'-line':undefined;
 const fillId=paintId&&area&&fillGradient?paintId+'-fill':undefined;
 const stroke=lineId?'url(#'+lineId+')':color;
 const fill=fillId?'url(#'+fillId+')':fillColor||color;
 const defs=(lineId||fillId)?<defs>{lineId&&strokeGradient&&<GradientPaintDef id={lineId} spec={strokeGradient} width={width} height={height} viewWidth={300} viewHeight={80} padding={Math.max(4,thickness)}/>}{fillId&&fillGradient&&<GradientPaintDef id={fillId} spec={fillGradient} width={width} height={height} viewWidth={300} viewHeight={80}/>}</defs>:null;
 const fillOpacity=fillId||style==='area'||style==='bars'?1:style==='dual'?.22:.14;
 return {stroke,fill,defs,fillOpacity,marker:line?stroke:fill};
}
function ConfiguredGraph({width,height,color,kind,live,presentation,overlayStyle='line',...paintProps}:GraphProps&{presentation:GraphPresentation;paintId?:string}){
 const framegen=kind==='framegen',estimated=kind==='estimated_fg',queued=kind==='queued_fg',fpsRate=estimated||queued;
 const style=presentation.style==='inherit'?(framegen||fpsRate?overlayStyle:kind):presentation.style;
 const paint=graphPaint({width,height,color,...paintProps},style,presentation.thickness);
 const series=queued?[
   {key:'queued_fg',color,values:live?.['graph.queued_fg']??[]}
 ]:estimated?[
   {key:'estimated_fg',color,values:live?.['graph.estimated_fg']??(live?[]:Array.from({length:120},(_,i)=>48+Math.sin(i*.18)*10+Math.cos(i*.47)*4))}
 ]:framegen?[
   {key:'generated',color,values:live?.['graph.generated']??(live?[]:sampleFrametimes(true))}
 ]:[{key:'frame',color,values:live?.graph??(live?[]:sampleFrametimes())}];
 const frames=series.map(s=>({...s,...graphDisplay(s.values,presentation)}));
 const target=fpsRate?presentation.targetFps:1000/presentation.targetFps;
 const range=presentation.axis==='fixed'?(fpsRate?presentation.maxFps??120:presentation.maxMs):Math.max(fpsRate?30:16.67,...frames.flatMap(s=>s.raw),presentation.target?target:0);
 const y=(value:number)=>78-Math.min(range,Math.max(0,value))*72/range;
 const x=(i:number,n:number)=>n===1?150:i*300/Math.max(1,n-1);
 const label=queued?'SDK queued generated FPS history':estimated?(live?'Estimated generated FPS history':'Simulated estimated FG FPS history'):live?(framegen?'Live generated-frame intervals':'Live frametime graph'):(framegen?'Simulated generated-frame intervals':'Simulated frametime graph');
 if(!frames.some(s=>s.raw.length))return <svg width={width} height={height} viewBox="0 0 300 80" aria-label={queued?"No SDK queued generated FPS data":estimated?"No estimated FG FPS data":"No frame data"}><text x="150" y="46" textAnchor="middle" fill={color} fontSize="16">--</text></svg>;
 return <svg width={width} height={height} viewBox="0 0 300 80" preserveAspectRatio="none" aria-label={label} data-graph-style={style} data-graph-range-ms={fpsRate?undefined:range} data-graph-range-fps={fpsRate?range:undefined} data-graph-history={presentation.history}>
  {paint.defs}
  {presentation.target&&target<=range&&<line data-graph-target-ms={fpsRate?undefined:target} data-graph-target-fps={fpsRate?target:undefined} x1={0} x2={300} y1={y(target)} y2={y(target)} stroke={color} strokeOpacity={.6} strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke"><title>{fpsRate?presentation.targetFps+" generated FPS target":presentation.targetFps+" FPS · "+target.toFixed(2)+" ms target"}</title></line>}
  {frames.map(s=>{
    if(!s.raw.length)return null;
    const points=s.values.map((v,i)=>[x(i,s.values.length),y(v)]);
    const smoothCurve=style==='smooth'||style==='dual_layer';
    const curve=smoothCurve?points.flatMap((p,i)=>i===points.length-1?[p]:Array.from({length:4},(_,j)=>{
      const a=points[Math.max(0,i-1)][1],b=p[1],c=points[i+1][1],d=points[Math.min(points.length-1,i+2)][1],t=j/4;
      // Do not create false spikes or negative frametimes through interpolation.
      const yy=.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
      return [p[0]+(points[i+1][0]-p[0])*t,Math.max(Math.min(b,c),Math.min(Math.max(b,c),yy))];
    })):points;
    const line='M'+curve.map(p=>p.join(',')).join(' L');
    const area=line+' L'+points[points.length-1][0]+',80 L'+points[0][0]+',80 Z';
    let average=curve[0][1];const layer='M'+curve.map(([xx,yy])=>{average=.85*average+.15*yy;return `${xx},${average}`}).join(' L');
    return <g key={s.key} data-graph-series={s.key} data-graph-sample-count={s.raw.length}>
     {style==='bars'?points.map(([xx,yy],i)=><rect key={i} x={Math.max(0,Math.min(299,xx))} y={yy} width={Math.min(300-xx||1,Math.max(.5,240/Math.max(1,points.length)))} height={80-yy} fill={paint.fill}/>):<>
      {['area','dual','dual_layer'].includes(style)&&<path data-graph-fill d={area} fill={paint.fill} fillOpacity={paint.fillOpacity}/>}
      {style==='dual_layer'&&<path d={layer} fill="none" stroke={paint.stroke} strokeOpacity={.43} strokeWidth={Math.max(.5,presentation.thickness*.5)} vectorEffect="non-scaling-stroke"/>}
      <polyline data-graph-line points={curve.map(p=>p.join(',')).join(' ')} fill="none" stroke={paint.stroke} strokeWidth={presentation.thickness} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
      {points.length===1&&<circle cx={points[0][0]} cy={points[0][1]} r={1.2} fill={paint.marker}/>}
     </>}
     {s.raw.map((value,i)=>value>range||s.peaks.includes(i)?<circle key={i} data-graph-raw-peak-ms={fpsRate?undefined:value} data-graph-raw-peak-fps={fpsRate?value:undefined} data-graph-overflow={value>range?'true':undefined} cx={x(i,s.raw.length)} cy={y(value)} r={1.25} fill={paint.marker}><title>{value.toFixed(2)} {queued?'queued FPS':estimated?'estimated FPS':'ms'}{value>range?' (above range)':''}</title></circle>:null)}
    </g>;
  })}
 </svg>;
}
function renderGraph({width,height,color,kind,live,presentation,overlayStyle='line',...paintProps}:GraphProps&{paintId?:string}){
 // Classified intervals have priority. SDK queued counts provide an actual
 // rate, never per-generated-frame timing; estimates come last.
 const has=(key:string)=>!!live?.[key]?.some(n=>Number.isFinite(n)&&n>=0);
 const selectedKind=kind==='framegen'&&!!live&&!has('graph.generated')
   ?has('graph.queued_fg')?'queued_fg':has('graph.estimated_fg')?'estimated_fg':kind
   :kind;
 if(presentation||kind==='framegen')return <ConfiguredGraph width={width} height={height} color={color} kind={selectedKind} live={live} presentation={presentation??graphDefault('graph.framegen')} overlayStyle={overlayStyle} {...paintProps}/>;
 const paint=graphPaint({width,height,color,...paintProps},kind,2);
 const normal=live?.graph??[];
 const range=Math.max(16.67,...normal);
 const plot=(samples:number[])=>samples.map((v,i)=>[i*300/Math.max(1,samples.length-1),78-v*72/range]);
 if(live&&!normal.length)
   return <svg width={width} height={height} viewBox="0 0 300 80" aria-label="No frame data"><text x="150" y="46" textAnchor="middle" fill={color} fontSize="16">--</text></svg>;
 const pts=live?plot(normal):Array.from({length:61},(_,i)=>[i*5,49+Math.sin(i*.71)*5+Math.cos(i*.23)*10+(i===31?-15:0)]);
 const smooth=kind==='smooth'||kind==='dual_layer';
 const points=smooth?pts.flatMap((p,i)=>i===pts.length-1?[p]:Array.from({length:4},(_,j)=>{
  const a=pts[Math.max(0,i-1)][1],b=p[1],c=pts[i+1][1],d=pts[Math.min(pts.length-1,i+2)][1],t=j/4;
  return [p[0]+(pts[i+1][0]-p[0])*t,.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)];
 })):pts;
 const line='M'+points.map(p=>p.join(',')).join(' L'),area=line+' L300,80 L0,80 Z';
 let average=points[0][1];const layer='M'+points.map(([x,y])=>{average=.85*average+.15*y;return `${x},${average}`}).join(' L');
 return <svg width={width} height={height} viewBox="0 0 300 80" preserveAspectRatio="none" aria-label={live?"Live frametime graph":"Simulated frametime graph"}>
 {paint.defs}
 {kind==='bars'?pts.map(([x,y],i)=><rect key={i} x={x} y={y} width={live?Math.max(1,240/Math.max(1,pts.length)):4} height={80-y} fill={paint.fill}/>):<>
 {['area','dual','dual_layer'].includes(kind)&&<path data-graph-fill d={area} fill={paint.fill} fillOpacity={paint.fillOpacity}/>}
 {kind==='dual_layer'&&<path d={layer} fill="none" stroke={paint.stroke} strokeOpacity={.43} strokeWidth="1" vectorEffect="non-scaling-stroke"/>}
 <path d={line} fill="none" stroke={paint.stroke} strokeWidth="2" vectorEffect="non-scaling-stroke"/></>}
 </svg>
}
function PaintedGraph(props:GraphProps){
 const paintId='bo-graph-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 return renderGraph({...props,paintId});
}
export function Graph(props:GraphProps){
 return props.strokeGradient||props.fillGradient?<PaintedGraph {...props}/>:renderGraph(props);
}
export function ModularHud({layout,settings:s,data:d,selected,onSelect,editing=true}:{layout:Layout;settings:any;data:any;selected:string;onSelect:(id:string)=>void;editing?:boolean}){
 const host=useRef<HTMLDivElement>(null),[fitWidths,setFitWidths]=useState<Record<string,number>>({});
 const reserveFree=flatten(layout.root).some(n=>n.kind==='group'&&n.free);
 const [adjustedX,setAdjustedX]=useState<Record<string,number>>({});
 useLayoutEffect(()=>{
   if(!reserveFree)return;
   const el=host.current;if(!el)return;
   let alive=true;
   const measure=()=>{
    if(!alive)return;
    const adjusted=measureAdaptiveFree(el,layout);
    setAdjustedX(previous=>JSON.stringify(previous)===JSON.stringify(adjusted)?previous:adjusted);
   };
   measure();void el.ownerDocument?.fonts?.ready.then(measure);
   return()=>{alive=false};
 },[layout,s.fontsize,s.sans,s.font_weight,s.font_family,s.font_italic,s.token_weights,s.custom_labels,s.unit_superscript,d.liveReadings,d.gpu,d.cpu,d.fps,fitWidths,reserveFree]);
 useLayoutEffect(()=>{
  const element=host.current;if(!element)return;
  let alive=true;
  const measure=()=>{
  if(!alive)return;
  const next:Record<string,number>={};
  for(const graph of Array.from(element.querySelectorAll<HTMLElement>('[data-auto-width="true"]'))){
   const parent=graph.parentElement;if(!parent||parent.dataset?.free==='true')continue;
   const siblingWidth=Math.max(0,...Array.from(parent.children).filter(child=>child!==graph&&!child.hasAttribute?.('data-group-background')).map(child=>(child as HTMLElement).offsetWidth));
   if(siblingWidth>0){const id=graph.dataset.nodeId;if(id)next[id]=Math.max(1,siblingWidth-(Number(graph.dataset.padding)||0));}
  }
  setFitWidths(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next);
  };
  measure();
  // A newly selected weight can load after the first layout measurement.
  // One guarded font-ready pass updates auto-width graphs without resize loops.
  const fonts=element.ownerDocument?.fonts??(typeof document!=='undefined'?document.fonts:undefined);if(fonts)void fonts.ready.then(measure);
  return()=>{alive=false};
 },[layout,s.fontsize,s.sans,s.font_weight,s.font_family,s.font_italic,s.token_weights,s.unit_superscript,d.liveReadings]);
 const faceStyle=s.font_italic?'italic':'normal';
 const family=s.sans&&extraFontCSS?.[s.font_family]?.[faceStyle]?s.font_family:'barlow';
 const customCSS=extraFontCSS?.[family]?.[faceStyle];
 const familyCSS=new Set<string>();if(customCSS)familyCSS.add(customCSS);
 const nodeFace=(n:Node)=>{
  const requested=n.fontFamily??family;
  const orientation=requested==='barlow'?'normal':n.fontStyle??faceStyle;
  const selected=s.sans&&(requested==='barlow'||extraFontCSS?.[requested]?.[orientation])?requested:family;
  return {family:selected,style:selected==='barlow'?'normal':orientation};
 };
 function collect(n:Node){if(!n.visible)return;if(s.sans&&(n.fontFamily||n.fontStyle)){const f=nodeFace(n);const css=extraFontCSS?.[f.family]?.[f.style];if(css)familyCSS.add(css)}n.children.forEach(collect)}
 collect(layout.root);
 const metricFace=(name:string,style:string)=>name==='barlow'?'ClawPreviewBarlow':'ClawFont-'+name+'-'+style;
 const remaining=d.liveReadings?{text:d.liveReadings["battery.time"]??"--",plugged:d.liveReadings["battery.plugged"]==="1"}:batteryTime(d.batteryCount??1,d.batteryStatus??'Discharging',d.batteryHours??2.25,d.batteryPlugged??false);
 const values:any={'fps.value':d.fps,'fps.ms':`${d.ms} ms`,'fps.average':`AVG ${d.average}`,'fps.low1':`1% LOW ${d.low1}`,'fps.game':`GAME ${Math.round(d.fps/2)}`,'fps.generated':`FG ${d.fps-Math.round(d.fps/2)}`,'fps.output':`OUT ${d.fps}`,'cpu.load':`${d.cpu}%`,'cpu.temp':`${d.cpuTemp}°C`,'cpu.clock':`${d.cpuClock} MHz`,'cpu.power':`${d.cpuPower} W`,'gpu.load':`${d.gpu}%`,'gpu.temp':`${d.gpuTemp}°C`,'gpu.clock':`${d.gpuClock} MHz`,'gpu.power':`${d.gpuPower} W`,'gpu.junction':'68°C','gpu.fan':'2800 RPM','gpu.voltage':'850 mV','ram.value':`${d.ram} GiB`,'ram.game':`GAME ${d.gameRam} GiB`,'ram.swap':`SWAP ${d.swap} GiB`,'vram.value':`${d.vram} GiB`,'vram.temp':'58°C','vram.clock':'900 MHz','battery.value':`${d.battery}%`,'battery.time':remaining.text,'battery.power':`${s.custom_labels?.draw||'DRAW'} ${d.draw} W`,'tdp.value':`${s.custom_labels?.tdp||'TDP'} ${d.tdp} W`,'tdp.reading':`${d.tdp} W`,'time.value':'22:15'};
 if(d.liveReadings){
   // A live render must never substitute the editor's example values.
   for(const key of Object.keys(values))values[key]=d.liveReadings[key]??'--';
 }
 const labels:any={fps:'FPS',cpu:'CPU',gpu:'GPU',ram:'RAM',vram:'VRAM',battery:'BATT',tdp:'TDP'};
 function render(n:Node,root=false,parentAlignment:'start'|'center'|'end'='start',parentAxis:'row'|'column'='row',inheritedWeight?:string,freeChild=false,baseline=false,inheritedScale=1):React.ReactNode{
  if(!n.visible)return null;
  const [category,part]=n.token.split('.');
  const override=n.fontWeight||inheritedWeight;
  const inheritedToken=n.token==='tdp.reading'?'tdp.value':n.token;
  const weight=override||s.token_weights?.[n.token]||s.token_weights?.[inheritedToken]||s.font_weight||'regular';
  const fontWeight=s.sans?(weights[weight]||400):400;
  const localFace=nodeFace(n),nodeFamily=localFace.family,nodeStyle=localFace.style;
  const advances=extraFontMetrics?.[nodeFamily]?.[nodeStyle]?.[weight]?.advances;
  const widest=advances?Array.from('0123456789').reduce((a,b)=>advances[b]>advances[a]?b:a,'0'):undefined;
  const palette=n.token==='fps.label'?'fps_label':n.token==='fps.value'?'fps_value':n.token==='battery.power'?'draw':n.token==='time.value'?'time':isGraph(n.token)?'graph':n.token==='separator'?'separator':part==='label'?category:'text';
  const color=n.color||'#'+(s.token_colors?.[n.token]||s.token_colors?.[inheritedToken]||s.colors[palette]||s.colors.text);
  const padding=root?layout:n;
  const left=padding.paddingLeft??padding.paddingX??0,right=padding.paddingRight??padding.paddingX??0;
  const top=padding.paddingTop??padding.paddingY??0,bottom=padding.paddingBottom??padding.paddingY??0;
  const base:React.CSSProperties={position:'relative',flexShrink:0,display:'flex',alignSelf:n.selfAlign==='start'?'flex-start':n.selfAlign==='end'?'flex-end':n.selfAlign==='center'?'center':undefined,alignItems:n.align==='start'?'flex-start':n.align==='end'?'flex-end':'center',gap:n.gap,padding:0,paddingLeft:left,paddingRight:right,paddingTop:top,paddingBottom:bottom,fontSize:`${n.scale/100}em`,borderRadius:root?s.rounding:n.kind==='group'?(n.cornerRadius??(n.outline?6:0)):n.token==='separator'?(n.cornerRadius??0):6,fontWeight:n.kind==='metric'?fontWeight:undefined,...(n.kind==='metric'&&s.sans&&(n.fontFamily||n.fontStyle)?{fontFamily:metricFace(nodeFamily,nodeStyle)}:{}),...(root&&layout.legacyRootBackground?backgroundStyle({...s,opacity:n.opacity,background:{...s.background,outline_enabled:false}}):root&&!n.free?backgroundStyle(s):{}),...(n.background&&!(root&&layout.legacyRootBackground)?{background:rgba(n.background,n.opacity)}:{}),...(n.outline?{boxShadow:`inset 0 0 0 ${n.outlineWidth??1}px ${rgba(n.outlineColor||'#8fb8d9',n.outlineOpacity??100)}`} :{}),outline:!baseline&&editing&&selected===n.id?'2px solid #959fff':undefined,outlineOffset:0,...(freeChild?{gridArea:'1 / 1',marginLeft:(!baseline&&reserveFree?adjustedX[n.id]:undefined)??n.freeX??0,marginTop:n.freeY??0,alignSelf:'start',justifySelf:'start'}:{})};
  // Only the decorative layer is sheared. Layout boxes, child text, graphs
  // and pointer/selection geometry remain exactly as at zero degrees.
  const skew=!root&&n.kind==='group'?(n.backgroundSkew??0):0;
  let skewLayer:React.ReactNode=null;
  if(!baseline&&n.kind==='group'&&n.backgroundGradient){
   skewLayer=<GroupGradientBackground gradient={n.backgroundGradient} opacity={n.opacity} radius={base.borderRadius} boxShadow={base.boxShadow} skew={skew}/>;
   delete base.background;delete base.boxShadow;base.isolation='isolate';
  }else if(skew!==0){
   skewLayer=<div aria-hidden="true" data-group-background="" style={{position:'absolute',inset:0,pointerEvents:'none',zIndex:-1,background:base.background,borderRadius:base.borderRadius,boxShadow:base.boxShadow,transform:'skewX('+skew+'deg)',transformOrigin:'center'}}/>;
   delete base.background;delete base.boxShadow;base.isolation='isolate';
  }
  const graphWidth=n.width===0?(freeChild?180:fitWidths[n.id]??180):n.width;
  const props:any={...(baseline?{'data-baseline-id':n.id}:{'data-node-id':n.id}),...(!baseline&&isGraph(n.token)&&n.width===0?{'data-auto-width':'true','data-padding':left+right}:{}),onClick:(e:React.MouseEvent)=>{if(editing&&!baseline){e.stopPropagation();onSelect(n.id)}},style:base};
  if(n.kind==='group')return <div key={n.id} {...props} className="hud-node hud-group-node" data-free={!!n.free} style={{...base,...(n.free?{display:'grid',gridTemplateColumns:'max-content',gridTemplateRows:'max-content',gap:0,alignItems:'start'}:{flexDirection:n.axis})}}>{skewLayer}{n.children.map(c=>render(c,false,!n.free&&n.axis==='column'?n.align:'start',n.free?'row':n.axis,override,!!n.free,baseline,inheritedScale*n.scale/100))}{!baseline&&editing&&!n.children.length&&<span className="empty-group">{n.name} · empty</span>}</div>;
  if(isCustomShape(n.token)){
   return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,background:undefined,boxShadow:undefined,color}}>{baseline?<span style={{width:n.width,height:n.height}}/>:<CustomShape node={n} color={color}/>}</div>;
  }
  if(isCustomText(n.token)){
   const t=n.customText??textDefault();
   const customStyle:React.CSSProperties={display:'block',flexShrink:0,width:n.width,height:n.height,fontSize:t.size,letterSpacing:t.spacing,textAlign:t.alignment,lineHeight:1.15,whiteSpace:'pre-wrap',overflow:'hidden',overflowWrap:'anywhere',opacity:t.opacity/100,transform:customTransform(n.rotation,n.skew)};
   const glyph=n.fillGradient||n.textOutline?<TextPaint gradient={n.fillGradient} outline={n.textOutline} style={customStyle} custom fixed={{width:n.width,height:n.height}}>{t.content}</TextPaint>:<span data-custom-text="" style={customStyle}>{t.content}</span>;
   const size=n.textSize??{width:n.width,height:n.height};
   return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,background:undefined,boxShadow:undefined,color}}>{baseline?<span style={size}/>:n.textSize?<TextSizeBox size={n.textSize} naturalSize={{width:n.width,height:n.height}}>{glyph}</TextSizeBox>:glyph}</div>;
  }
  if(isIndicator(n.token)){
   const source=n.token.slice('indicator.'.length);
   const tint=n.color||'#'+(s.token_colors?.[source]||s.colors[source==='fps.value'?'fps_value':source==='battery.power'?'draw':'text']||s.colors.text);
   return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,color:tint}}>{baseline?<span style={{width:n.width,height:n.height}}/>:<MetricIndicator node={n} reading={values[source]} color={tint}/>}</div>;
  }
  if(isIcon(n.token)){
   const icon=metricIcons[n.token];
   const tint=n.color||'#'+(s.token_colors?.[icon.reading]||s.colors[icon.palette]||s.colors.text);
   return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,color:tint}}>{baseline?<span style={{width:n.width,height:n.height}}/>:<MetricIcon token={n.token} width={n.width} height={n.height} color={tint} rotation={n.iconRotation} flipX={n.iconFlipX} flipY={n.iconFlipY}/>}</div>;
  }
  const liveValue=part==='label'?(s.custom_labels?.[category]||(d.liveReadings?.[n.token])||labels[category]):values[n.token]??'--';
  const tight=n.textWidthMode==='fit';
  const explicitText=n.textWidthMode==='fit'||n.textAlignment!==undefined;
  const value=baseline&&!tight?readingEnvelope(n.token,String(liveValue),true):String(liveValue);
  const fixed=!tight&&reserveFree&&!baseline&&freeReadingSlots[n.token]?readingEnvelope(n.token,String(value)):undefined;
  const alignment=n.textAlignment==='left'?'start':n.textAlignment==='right'?'end':n.textAlignment==='center'?'center':parentAxis==='column'&&n.selfAlign!=='auto'?n.selfAlign:parentAlignment;
  const justifyContent=alignment==='center'?'center':alignment==='end'?'flex-end':'flex-start';
  const minimumWidth:React.CSSProperties=n.minWidth?{
   minWidth:n.minWidth+left+right,boxSizing:'border-box',justifyContent
  }:{};
  if(n.token==='fps.value'){
   const q=fpsBox(String(value),weight,Boolean(s.sans),nodeFamily,nodeStyle,s.fontsize,tight),reserved=fixed?fpsBox(fixed,weight,Boolean(s.sans),nodeFamily,nodeStyle,s.fontsize):q;
   const min=fixed?Math.max(q.width,reserved.width)/q.metrics.lineUnits:undefined;
   if(n.textSize){
    const fit=fpsBox(readingEnvelope(n.token,String(value)),weight,Boolean(s.sans),nodeFamily,nodeStyle,s.fontsize);
    const reservedMin=Math.max(q.width,fit.width)/q.metrics.lineUnits;
    const minWidth=tight?undefined:'max('+((explicitText?0:n.minWidth??0))+'px, '+reservedMin+'em)';
    return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,...(explicitText?minimumWidth:{}),color,fontWeight}}>{baseline?<span style={n.textSize}/>:<TextSizeBox size={n.textSize} style={{minWidth,justifyContent}}><FpsValue fit={tight} value={String(value)} weight={weight} sans={Boolean(s.sans)} family={nodeFamily} style={nodeStyle} atlasSize={s.fontsize} gradient={n.fillGradient} outline={n.textOutline} effectiveSize={s.fontsize*inheritedScale*n.scale/100}/></TextSizeBox>}</div>;
   }
   return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,...minimumWidth,color,fontWeight,...(min!==undefined?{minWidth:'max('+((n.minWidth??0)+left+right)+'px, calc('+min+'em + '+(left+right)+'px))',boxSizing:'border-box',justifyContent}: {})}}>{baseline?<span style={{width:q.width/q.metrics.lineUnits+'em',height:q.height/q.metrics.lineUnits+'em'}}/>:<FpsValue fit={tight} value={String(value)} weight={weight} sans={Boolean(s.sans)} family={nodeFamily} style={nodeStyle} atlasSize={s.fontsize} gradient={n.fillGradient} outline={n.textOutline} effectiveSize={s.fontsize*inheritedScale*n.scale/100}/>}</div>;
  }
  const paintText=(content:React.ReactNode)=>!baseline&&(n.fillGradient||n.textOutline)?<TextPaint gradient={n.fillGradient} outline={n.textOutline}>{content}</TextPaint>:content;
  if(n.textSize){
   const envelope=!tight&&freeReadingSlots[n.token]?readingEnvelope(n.token,String(value)):undefined;
   const decoratedReading=(token:string,reading:string,slot?:string)=>(!tight&&(slots[token]||slot))?<span style={{position:'relative',display:'flex',minWidth:explicitText?undefined:n.minWidth}}><ReservedReading token={token} value={reading} reference={readingReference(reading,slots[token]??reading)} superscript={s.unit_superscript} widest={widest} fixed={slot}/><span style={{position:'absolute',left:0,right:0,top:0,textAlign:alignment}}>{paintText(readingText(token,reading,s.unit_superscript))}</span></span>:paintText(readingText(token,reading,s.unit_superscript));
   const plugged=n.token==='battery.time'&&remaining.plugged;
   let glyph:React.ReactNode;
   if(plugged&&tight)glyph=<span style={{display:'flex',paddingTop:s.unit_superscript?'.18em':0}}><Plug rotation={n.iconRotation} flipX={n.iconFlipX} flipY={n.iconFlipY}/></span>;
   else if(plugged)glyph=<span style={{position:'relative',display:'flex'}}><ReservedReading token={n.token} value={String(value)} reference={readingReference(String(value),'88:88')} superscript={s.unit_superscript} widest={widest} fixed={envelope}/><span style={{position:'absolute',left:0,right:0,top:0,display:'flex',justifyContent,paddingTop:s.unit_superscript?'.18em':0}}><Plug rotation={n.iconRotation} flipX={n.iconFlipX} flipY={n.iconFlipY}/></span></span>;
   else if(n.token==='tdp.value')glyph=<span style={{display:'flex',gap:'.25em',alignItems:'flex-start'}}><span data-tdp-part="label" style={{color:n.color||'#'+(s.token_colors?.['tdp.label']||s.colors.tdp||s.colors.text),fontWeight:s.sans?(weights[override||s.token_weights?.['tdp.label']||s.font_weight]||400):400,lineHeight:'1em',paddingTop:s.unit_superscript?'.18em':0}}>{paintText(s.custom_labels?.tdp||'TDP')}</span><span data-tdp-part="value">{decoratedReading(n.token,String(values['tdp.reading']),envelope)}</span></span>;
   else glyph=decoratedReading(n.token,String(value),envelope);
   return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,...(explicitText?minimumWidth:{}),color,fontWeight}}>{baseline?<span style={n.textSize}/>:<TextSizeBox size={n.textSize} contain={plugged} alignment={n.textAlignment} style={{minWidth:explicitText?undefined:n.minWidth,justifyContent}}>{glyph}</TextSizeBox>}</div>;
  }
  if(n.token==='tdp.value')return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,...(explicitText?minimumWidth:{}),color,fontWeight,flexDirection:'row',gap:'.25em',alignItems:'flex-start'}}><span data-tdp-part="label" style={{color:n.color||'#'+(s.token_colors?.['tdp.label']||s.colors.tdp||s.colors.text),fontWeight:s.sans?(weights[override||s.token_weights?.['tdp.label']||s.font_weight]||400):400,lineHeight:'1em',paddingTop:s.unit_superscript?'.18em':0}}>{paintText(s.custom_labels?.tdp||'TDP')}</span><span data-tdp-part="value" style={fixed?{position:'relative',display:'flex'}:undefined}>{(fixed?<><ReservedReading token='tdp.value' value={String(values['tdp.reading'])} reference={readingReference(String(values['tdp.reading']),'100 W')} superscript={s.unit_superscript} widest={widest} fixed={fixed}/><span style={{position:'absolute',left:0,...(n.textAlignment?{right:0,textAlign:alignment}:{}),top:0}}>{paintText(readingText('tdp.value',String(values['tdp.reading']),s.unit_superscript))}</span></>:paintText(readingText('tdp.value',baseline&&!tight?readingEnvelope('tdp.value',String(values['tdp.reading']),true):d.liveReadings?values['tdp.reading']:`${d.tdp} W`,s.unit_superscript)))}</span></div>;
  if(n.token==='battery.time'&&remaining.plugged&&tight)return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,...minimumWidth,color}}><span style={{display:'flex',paddingTop:s.unit_superscript?'.18em':0}}><Plug rotation={n.iconRotation} flipX={n.iconFlipX} flipY={n.iconFlipY}/></span></div>;
  if(n.token==='battery.time'&&remaining.plugged&&!baseline)return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,...minimumWidth,color}}><ReservedReading token={n.token} value={String(value)} reference={readingReference(String(value),slots[n.token]??String(value))} superscript={s.unit_superscript} widest={widest} fixed={fixed}/><span style={{position:'absolute',left,right,top,display:'flex',justifyContent,paddingTop:s.unit_superscript?'.18em':0}}><Plug rotation={n.iconRotation} flipX={n.iconFlipX} flipY={n.iconFlipY}/></span></div>;
  return <div key={n.id} {...props} className="hud-node hud-metric" style={{...base,...minimumWidth,color,fontWeight,fontSize:`${n.scale/100}em`,...(isGraph(n.token)?{width:graphWidth,boxSizing:'content-box' as const}:{})}}>{isGraph(n.token)?(baseline?<span style={{width:graphWidth,height:n.height}}/>:<Graph width={graphWidth} height={n.height} color={color} kind={n.token==='graph.framegen'?'framegen':s.graph_style} overlayStyle={s.graph_style} presentation={n.graphPresentation} strokeGradient={n.graphStrokeGradient} fillGradient={n.graphFillGradient} fillColor={n.graphFillColor} live={d.liveReadings?(d.liveGraphs??{}):undefined}/>):n.token==='separator'?<span style={{display:'block',width:n.axis==='column'?n.height:n.width,height:n.axis==='column'?n.width:n.height,background:rgba(color,n.separatorOpacity??100),borderRadius:n.cornerRadius??0}}/>:(!tight&&(slots[n.token]||fixed))?<><ReservedReading token={n.token} value={String(value)} reference={readingReference(String(value),slots[n.token]??String(value))} superscript={s.unit_superscript} widest={widest} fixed={fixed}/><span style={{position:'absolute',left,right,top,textAlign:alignment}}>{paintText(readingText(n.token,String(value),s.unit_superscript))}</span></>:paintText(readingText(n.token,String(value),s.unit_superscript))}</div>
 }
 const bottom=layout.anchor.startsWith('bottom'),right=layout.anchor.endsWith('right'),center=layout.anchor.endsWith('center'),middle=layout.anchor.startsWith('center-');
 return s.enabled?<div ref={host} className="modular-hud" style={{position:'absolute',top:middle?`calc(50% + ${layout.y}px)`:bottom?undefined:layout.y,bottom:bottom?layout.y:undefined,left:center?'50%':right?undefined:layout.x,right:right?layout.x:undefined,transform:center?`translateX(calc(-50% + ${layout.x}px))`:middle?'translateY(-50%)':undefined,fontSize:s.fontsize,fontFamily:s.sans?(customCSS?'ClawFont-'+family+'-'+faceStyle:'ClawPreviewBarlow'):'ClawPreviewSans',fontWeight:s.sans?(weights[s.font_weight]||400):400,fontKerning:'none',fontVariantNumeric:'normal',fontVariantLigatures:'none',letterSpacing:0,lineHeight:1.2}}>{familyCSS.size>0&&<style>{[...familyCSS].join('\n')}</style>}{render(layout.root,true)}{reserveFree&&<div aria-hidden='true' style={{position:'absolute',left:0,top:0,width:'max-content',visibility:'hidden',pointerEvents:'none'}}><span data-reserve-ruler style={{display:'block',width:100,height:0}}/>{render(layout.root,true,'start','row',undefined,false,true)}</div>}</div>:null;
}

