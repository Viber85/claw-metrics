import {validateGradient,type GradientSpec} from './gradient-spec';
import {isCustom,isCustomShape,isCustomText,shapeDefault,textDefault,shapes,MAX_PATH_NODES,type ShapeSpec,type TextSpec,type PathNode} from './custom-shapes';
import type {FontFamily} from './font-options';
import {isIcon,iconCatalog} from './icon-data';
export {isIcon,iconCatalog} from './icon-data';
export const MIN_ELEMENT_SCALE=50, MAX_ELEMENT_SCALE=300;
export type Axis='row'|'column';
export type FontWeight='light'|'regular'|'semibold'|'bold';
export const indicatorSources:Record<string,{label:string;unit:string;max:number;min?:number}> = {
 'indicator.fps.value':{label:'FPS',unit:'',max:120},
 'indicator.fps.ms':{label:'Frametime',unit:'ms',max:50},
 'indicator.cpu.load':{label:'CPU load',unit:'%',max:100},
 'indicator.gpu.load':{label:'GPU load',unit:'%',max:100},
 'indicator.cpu.temp':{label:'CPU temperature',unit:'°C',max:100},
 'indicator.gpu.temp':{label:'GPU temperature',unit:'°C',max:100},
 'indicator.gpu.junction':{label:'GPU junction',unit:'°C',max:110},
 'indicator.vram.temp':{label:'VRAM temperature',unit:'°C',max:100},
 'indicator.cpu.clock':{label:'CPU clock',unit:'MHz',max:5000},
 'indicator.gpu.clock':{label:'GPU clock',unit:'MHz',max:3000},
 'indicator.vram.clock':{label:'VRAM clock',unit:'MHz',max:3000},
 'indicator.cpu.power':{label:'CPU power',unit:'W',max:40},
 'indicator.gpu.power':{label:'GPU power',unit:'W',max:40},
 'indicator.tdp.reading':{label:'TDP',unit:'W',max:40},
 'indicator.battery.power':{label:'Power draw',unit:'W',max:60},
 'indicator.ram.value':{label:'RAM usage',unit:'GiB',max:32},
 'indicator.vram.value':{label:'VRAM usage',unit:'GiB',max:8},
 'indicator.battery.value':{label:'Battery charge',unit:'%',max:100},
};
export const indicatorCatalog:Record<string,string>=Object.fromEntries(Object.entries(indicatorSources).map(([token,source])=>[token,source.label+' indicator']));
export const isIndicator=(token:string)=>Object.prototype.hasOwnProperty.call(indicatorSources,token);
export const indicatorShapes=['horizontal','vertical','ring','semicircle','segmented','radial-segments'] as const;
export type IndicatorShape=typeof indicatorShapes[number];
export const isSegmentedIndicator=(shape:IndicatorShape)=>shape==='segmented'||shape==='radial-segments';
export const DEFAULT_SEGMENT_COUNT=16, DEFAULT_SEGMENT_GAP=2;
export type IndicatorGradient={colors:string[];reverse:boolean};
export type IndicatorSettings={gradient?:IndicatorGradient;shape:IndicatorShape;segmentCount?:number;segmentGap?:number;min:number;max:number;thickness:number;rounded:boolean;fillOpacity:number;trackOpacity:number;trackColor:string;thresholds:{value:number;color:string}[]};
export function indicatorSettings(token:string):IndicatorSettings {
 const source=indicatorSources[token];
 return {shape:'horizontal',min:source?.min??0,max:source?.max??100,thickness:8,rounded:true,fillOpacity:100,trackOpacity:80,trackColor:'#50545C',thresholds:[]};
}
export function indicatorDimensions(shape:IndicatorShape):{width:number;height:number}{
 return shape==='segmented'?{width:128,height:16}:shape==='radial-segments'?{width:72,height:72}:shape==='horizontal'?{width:96,height:16}:shape==='vertical'?{width:16,height:64}:shape==='ring'?{width:56,height:56}:{width:64,height:40};
}
type Padding={paddingX?:number;paddingY?:number;paddingLeft?:number;paddingRight?:number;paddingTop?:number;paddingBottom?:number};
export const paddingSides=['paddingLeft','paddingRight','paddingTop','paddingBottom'] as const;
export const graphStyles=['inherit','area','line','bars','dual','smooth','dual_layer'] as const;
export type GraphNodeStyle=typeof graphStyles[number];
export const graphHistories=[30,60,120] as const;
export const graphSmoothing=['off','low','medium','high'] as const;
export const graphTargets=[30,40,45,50,60,72,80,90,120,144,165,240] as const;
export type GraphPresentation={style:GraphNodeStyle;thickness:number;history:typeof graphHistories[number];smoothing:typeof graphSmoothing[number];axis:'auto'|'fixed';maxMs:number;maxFps?:number;target:boolean;targetFps:typeof graphTargets[number]};
export const graphDefault=(token:string):GraphPresentation=>({style:'inherit',thickness:token==='graph.framegen'?1.5:2,history:120,smoothing:'off',axis:'auto',maxMs:33.3,target:false,targetFps:60,...(token==='graph.framegen'?{maxFps:120}:{})});
export const graphRecommended=(token='graph'):GraphPresentation=>({...graphDefault(token),thickness:1,history:60,smoothing:'low'});
export type IconRotation=0|90|180|270;
export const canTransformIcon=(token:string)=>isIcon(token)||token==='battery.time';
export type TextOutline={color:string;width:number};
// Optional explicit text content geometry, measured without padding. Legacy text stays intrinsic.
export const MAX_TEXT_DIMENSION=2000;
export type TextSize={width:number;height:number};
export type Node=Padding & {backgroundGradient?:GradientSpec;fillGradient?:GradientSpec;strokeGradient?:GradientSpec;graphStrokeGradient?:GradientSpec;graphFillGradient?:GradientSpec;graphFillColor?:string;textOutline?:TextOutline;textSize?:TextSize;textWidthMode?:'reserved'|'fit';textAlignment?:'left'|'center'|'right';shape?:ShapeSpec;customText?:TextSpec;rotation?:number;skew?:number;free?:boolean;freeX?:number;freeY?:number;positionLocked?:boolean;id:string;kind:'group'|'metric';name:string;visible:boolean;axis:Axis;gap:number;padding:number;align:'start'|'center'|'end';selfAlign:'auto'|'start'|'center'|'end';scale:number;color:string;background:string;opacity:number;outline:boolean;minWidth?:number;outlineWidth?:number;outlineColor?:string;outlineOpacity?:number;cornerRadius?:number;backgroundSkew?:number;separatorOpacity?:number;graphPresentation?:GraphPresentation;indicator?:IndicatorSettings;iconRotation?:IconRotation;iconFlipX?:boolean;iconFlipY?:boolean;fontWeight?:FontWeight;fontFamily?:FontFamily;fontStyle?:"normal"|"italic";children:Node[];token:string;width:number;height:number};
export const LEGACY_REFERENCE_WIDTH=1920, LEGACY_REFERENCE_HEIGHT=1200;
export type Layout=Padding & {legacyRootBackground?:boolean;autoScale?:boolean;referenceWidth?:number;referenceHeight?:number;schema:'claw-modular-layout';version:1;anchor:string;x:number;y:number;root:Node};
export const anchors=['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right','center-left','center-right'];
export const catalog:Record<string,string>={
 'custom.shape':'Custom shape','custom.text':'Custom text','fps.label':'FPS label','fps.value':'FPS value','fps.ms':'Frametime','fps.average':'Average FPS','fps.low1':'1% low',
 'fps.game':'Game FPS','fps.generated':'Generated FPS','fps.output':'Output FPS','graph.framegen':'Frame Gen graph',
 'cpu.label':'CPU label','cpu.load':'CPU load','cpu.temp':'CPU temperature','cpu.clock':'CPU clock','cpu.power':'CPU power',
 'gpu.label':'GPU label','gpu.load':'GPU load','gpu.temp':'GPU temperature','gpu.clock':'GPU clock','gpu.power':'GPU power','gpu.junction':'GPU junction','gpu.fan':'GPU fan','gpu.voltage':'GPU voltage',
 'ram.label':'RAM label','ram.value':'RAM usage','ram.game':'Game RAM','ram.swap':'SWAP','vram.label':'VRAM label','vram.value':'VRAM usage','vram.temp':'VRAM temperature','vram.clock':'VRAM clock',
 'battery.label':'Battery label','battery.value':'Battery charge','battery.time':'Battery time','battery.power':'Power draw','time.value':'Clock','tdp.label':'TDP label','tdp.reading':'TDP reading','tdp.value':'TDP (legacy combined)','graph':'Frametime graph','separator':'Separator line',...iconCatalog,...indicatorCatalog};
export const isGraph=(token:string)=>token==='graph'||token==='graph.framegen';
export const isTextMetric=(token:string)=>Object.prototype.hasOwnProperty.call(catalog,token)&&!isGraph(token)&&!isIcon(token)&&!isIndicator(token)&&!isCustomShape(token)&&token!=='separator';
export const defaultTextOutline=():TextOutline=>({color:'#000000',width:1});
let serial=0;
export const uid=()=>`n-${Date.now().toString(36)}-${++serial}`;
export function node(kind:Node['kind'],name:string,extra:Partial<Node>={}):Node{return {id:uid(),kind,name,visible:true,axis:'row',gap:8,padding:0,align:'center',selfAlign:'auto',scale:100,color:'',background:'',opacity:85,outline:false,children:[],token:'fps.value',width:180,height:44,...extra}}
export const metric=(token:string,extra:Partial<Node>={})=>node('metric',catalog[token]||token,{token,...(isCustomShape(token)?{width:240,height:100,shape:shapeDefault(),color:'#5E6AD2',opacity:100}:isCustomText(token)?{width:190,height:32,customText:textDefault(),opacity:100}:token==='separator'?{width:160,height:2}:isIcon(token)?{width:22,height:22}:isIndicator(token)?{...indicatorDimensions('horizontal'),indicator:indicatorSettings(token)}:{}),...extra});
export const group=(name:string,children:Node[],extra:Partial<Node>={})=>node('group',name,{children,...extra,padding:0});
export function find(root:Node,id:string):Node|undefined{if(root.id===id)return root;for(const c of root.children){const found=find(c,id);if(found)return found}}
export function parent(root:Node,id:string):Node|undefined{if(root.children.some(c=>c.id===id))return root;for(const c of root.children){const found=parent(c,id);if(found)return found}}
// Expose every containing gap: a nested CPU row can adjust the GPU row below
// and the FPS column beside it without changing the selected group.
export function spacingAncestors(root:Node,id:string):Node[]{
 const out:Node[]=[];let n=parent(root,id);
 while(n){if(!n.free&&n.children.filter(child=>child.visible).length>1)out.push(n);n=parent(root,n.id)}
 return out;
}
export function flatten(root:Node):Node[]{return [root,...root.children.flatMap(flatten)]}
/**
 * Copy a metric or an entire nested group as the next sibling, preserving every
 * appearance/spacing option but allocating independent IDs for every node.
 * Validation catches malformed source layouts and guarantees max 96 elements.
 */
export function duplicateElement(layout:Layout,id:string):{layout:Layout;id:string}{
 const current=validate(layout);
 const original=find(current.root,id),container=parent(current.root,id);
 if(!original||!container)throw new Error('Select a metric or group, not the Overlay root.');
 const count=flatten(original).length;
 if(flatten(current.root).length+count>96)throw new Error('Element limit: the duplicate would exceed 96 elements.');
 const used=new Set(flatten(current.root).map(n=>n.id));
 const next=structuredClone(current);
 const source=find(next.root,id)!,target=parent(next.root,id)!;
 const makeCopy=(n:Node):Node=>{
   let newId=uid();while(used.has(newId))newId=uid();
   used.add(newId);
   return {...n,id:newId,children:n.children.map(makeCopy)};
 };
 const copied=makeCopy(source);
 delete copied.positionLocked;
 copied.name=(source.name.slice(0,75)+' copy').slice(0,80);
 if(target.free){copied.freeX=Math.min(2000,(source.freeX??0)+16);copied.freeY=Math.min(2000,(source.freeY??0)+16)}
 const index=target.children.findIndex(n=>n.id===id);
 target.children.splice(index+1,0,copied);
 return {layout:validate(next),id:copied.id};
}
export function move(layout:Layout,id:string,targetId:string,index?:number):Layout{
 const out=structuredClone(layout),item=find(out.root,id),target=find(out.root,targetId),from=parent(out.root,id);
 if(!item||item.positionLocked||!target||!from||target.kind!=='group'||find(item,targetId))return layout;
 from.children=from.children.filter(n=>n.id!==id);if(target.free&&from.id!==target.id){item.freeX=0;item.freeY=Math.min(2000,target.children.length*40)}target.children.splice(index??target.children.length,0,item);return out;
}
// Keep the readings in their existing row while giving the graph its own row.
export function placeGraphBelow(layout:Layout,id:string):Layout{
 const out=structuredClone(layout),graphNode=find(out.root,id);
 if(graphNode?.kind!=='metric'||!isGraph(graphNode.token))throw new Error('Select a frametime graph.');
 // The footer should finish at the edge of the readings row, regardless of
 // how many CPU/GPU fields the user has enabled.
 graphNode.width=0;
 const graphParent=parent(out.root,id);
 if(!graphParent)throw new Error('Graph has no parent group.');
 let container:Node=graphParent;
 container.children=container.children.filter(child=>child.id!==id);
 while(container!==out.root&&container.children.length===0){
  const ancestor:Node=parent(out.root,container.id)!;
  ancestor.children=ancestor.children.filter(child=>child.id!==container.id);
  container=ancestor;
 }
 if(out.root.axis==='row'){
  const readings=group('Readings',out.root.children,{axis:'row',align:out.root.align,gap:out.root.gap,padding:0});
  out.root.children=[readings];
  out.root.axis='column';
  out.root.align='start';
  out.root.gap=8;
 }
 graphNode.selfAlign='start';
 out.root.children.push(graphNode);
 return validate(out);
}
export function isHorizontalLayout(layout:Layout):boolean{
 const {root}=layout;
 return root.axis==='row'||(root.axis==='column'&&root.children.length===2&&root.children[0].kind==='group'&&root.children[0].axis==='row'&&root.children[1].kind==='metric'&&isGraph(root.children[1].token));
}
// Legacy layouts still render unchanged. When opened for editing, convert the
// combined TDP reading to independent label and value elements.
export function splitLegacyTdp(layout:Layout):Layout{
 const next=structuredClone(layout);
 let count=flatten(next.root).length;
 function visit(groupNode:Node):void{
  for(let i=0;i<groupNode.children.length;i++){
   const child=groupNode.children[i];
   if(child.kind==='metric'&&child.token==='tdp.value'&&!child.textSize&&!child.textWidthMode&&!child.textAlignment&&count+2<=96){
    const label=metric('tdp.label',{id:child.id.slice(0,85)+'-tdp-label',color:child.color,visible:child.visible,fontFamily:child.fontFamily,fontStyle:child.fontStyle,fillGradient:child.fillGradient&&structuredClone(child.fillGradient),textOutline:child.textOutline&&{...child.textOutline}});
    const reading=metric('tdp.reading',{id:child.id.slice(0,84)+'-tdp-value',color:child.color,visible:child.visible,fontWeight:child.fontWeight,fontFamily:child.fontFamily,fontStyle:child.fontStyle,fillGradient:child.fillGradient&&structuredClone(child.fillGradient),textOutline:child.textOutline&&{...child.textOutline}});
    const container:Node={...child,kind:'group',name:'TDP',axis:'row',gap:4,children:[label,reading],fontWeight:undefined,fontFamily:undefined,fontStyle:undefined,fillGradient:undefined,textOutline:undefined};
    groupNode.children[i]=container;count+=2;
   }else if(child.kind==='group')visit(child);
  }
 }
 visit(next.root);
 return next;
}
const tokens=(...keys:string[])=>keys.map(k=>metric(k));
const tdp=()=>group('TDP',tokens('tdp.label','tdp.reading'),{gap:4});
const cpu=(s?:any)=>group('CPU',tokens('cpu.label','cpu.load',...(!s||s.metrics.cpu_temp?['cpu.temp']:[]),...(!s||s.metrics.cpu_mhz?['cpu.clock']:[]),...(!s||s.metrics.cpu_power?['cpu.power']:[])));
const gpu=(s?:any)=>group('GPU',tokens('gpu.label','gpu.load',...(!s||s.metrics.gpu_temp?['gpu.temp']:[]),...(!s||s.metrics.gpu_core_clock?['gpu.clock']:[]),...(!s||s.metrics.gpu_power?['gpu.power']:[])));
export function preset(kind:string,s:any):Layout{
 const fps=group('FPS',tokens('fps.label','fps.value'),{gap:8});fps.children[1].scale=200;
 let children:Node[],axis:Axis='row';
 if(kind==='two-rows')children=[fps,group('System & graphics',[group('System row',[cpu(),tdp(),metric('battery.power')],{gap:20}),group('Graphics row',[gpu(),group('RAM',tokens('ram.label','ram.value')),group('VRAM',tokens('vram.label','vram.value')),metric('graph',{width:110,height:28})],{gap:20})],{axis:'column',align:'start',gap:8})];
 else if(kind==='graph-focus'){axis='column';children=[group('Performance',[group('Frame rate',[fps,metric('fps.ms')],{axis:'column',align:'start'}),metric('graph',{width:520,height:70})],{gap:24}),group('Readings',[cpu(),gpu(),tdp(),metric('battery.power')],{gap:20})]}
 else {axis=kind==='vertical'?'column':'row';const map:Record<string,()=>Node>={fps:()=>group('FPS',tokens('fps.label','fps.value',...(s.metrics?.fps_ms?['fps.ms']:[]),...(s.metrics?.fps_average?['fps.average']:[]),...(s.metrics?.fps_low1?['fps.low1']:[]),...(s.metrics?.fps_game?['fps.game']:[]),...(s.metrics?.fps_generated?['fps.generated']:[]),...(s.metrics?.fps_output?['fps.output']:[]))),cpu:()=>cpu(s),gpu:()=>gpu(s),ram:()=>group('RAM',tokens('ram.label','ram.value',...(s.metrics?.ram_game?['ram.game']:[]),...(s.metrics?.ram_swap?['ram.swap']:[]))),vram:()=>group('VRAM',tokens('vram.label','vram.value')),battery:()=>group('Battery',tokens('battery.label','battery.value',...(s.metrics?.battery_time?['battery.time']:[]))),tdp:()=>tdp(),draw:()=>metric('battery.power'),time:()=>metric('time.value'),frametime:()=>metric(s.metrics?.framegen_graph?'graph.framegen':'graph',{width:s.graph_width||150,height:44})};children=(s.order||Object.keys(map)).filter((k:string)=>s[k]&&map[k]&&(k!=='frametime'||s.metrics?.graph||s.metrics?.framegen_graph)).map((k:string)=>map[k]());}
 return {schema:'claw-modular-layout',version:1,anchor:'top-center',x:16,y:20,root:group('Overlay',children,{axis,gap:16,padding:0})};
}
export function validate(input:any):Layout{
 if(input?.schema!=='claw-modular-layout'||input.version!==1||!anchors.includes(input.anchor))throw new Error('Expected a modular layout v1 file.');
 const ids=new Set<string>();let count=0;
 const number=(v:any,min:number,max:number)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw new Error('Invalid numeric layout value.');return v};
 const color=(v:any)=>{if(typeof v!=='string'||(v!==''&&!/^#[\da-fA-F]{6}$/.test(v)))throw new Error('Invalid color.');return v};
 const visit=(v:any,depth:number):Node=>{
  if(++count>96||depth>8)throw new Error('Limit: 96 elements and 8 nesting levels.');
  if(!v||typeof v.id!=='string'||v.id.length>100||ids.has(v.id)||!['group','metric'].includes(v.kind)||typeof v.name!=='string'||v.name.length>80||typeof v.visible!=='boolean'||!['row','column'].includes(v.axis)||!['start','center','end'].includes(v.align)||!['auto','start','center','end'].includes(v.selfAlign??'auto')||typeof v.outline!=='boolean'||!Array.isArray(v.children))throw new Error('Invalid element or duplicate ID.');
  ids.add(v.id);if(v.kind==='metric'&&(!catalog[v.token]||v.children.length))throw new Error('Invalid metric.');
  number(v.padding===undefined&&v.kind==='group'?0:v.padding,0,80); // Validate legacy scalar; new X/Y defaults are zero.
  const extras:Partial<Node>={};
  if(v.kind==='metric'&&isCustom(v.token)){
   if(v.rotation!==undefined)extras.rotation=number(v.rotation,-180,180);
   if(v.skew!==undefined)extras.skew=number(v.skew,-45,45);
   if(isCustomShape(v.token)){
    const sh=v.shape;if(!sh||!shapes.includes(sh.kind)||!['solid','gradient','none'].includes(sh.fill)||typeof sh.closed!=='boolean'||!color(sh.endColor))throw new Error('Invalid custom shape.');
    const point=(p:any,min:number,max:number)=>{if(!p||typeof p!=='object')throw new Error('Invalid path point.');return {x:number(p.x,min,max),y:number(p.y,min,max)}};
    extras.shape={kind:sh.kind,fill:sh.fill,endColor:sh.endColor,angle:number(sh.angle,-180,360),radius:number(sh.radius,0,500),slant:number(sh.slant,-45,45),closed:sh.closed};
    if(sh.cornerRadius!==undefined)extras.shape.cornerRadius=number(sh.cornerRadius,0,500);
    if(sh.lineCap!==undefined){if(!['round','butt'].includes(sh.lineCap))throw new Error('Invalid line cap.');extras.shape.lineCap=sh.lineCap;}
    if(sh.kind==='path'){
     if(!Array.isArray(sh.nodes)||sh.nodes.length<(sh.closed?3:2)||sh.nodes.length>MAX_PATH_NODES)throw new Error('Invalid path length.');
     extras.shape.nodes=sh.nodes.map((n:any):PathNode=>{if(!n||!['corner','smooth','symmetric'].includes(n.mode))throw new Error('Invalid path node.');return {...point(n,0,1000),mode:n.mode,...(n.incoming!==undefined?{incoming:point(n.incoming,-2000,3000)}:{}),...(n.outgoing!==undefined?{outgoing:point(n.outgoing,-2000,3000)}:{})}});
    }
   }else{
    const t=v.customText;if(!t||typeof t.content!=='string'||t.content.length>240||!['left','center','right'].includes(t.alignment))throw new Error('Invalid custom text.');
    extras.customText={content:t.content,size:number(t.size,1,300),spacing:number(t.spacing,-5,40),alignment:t.alignment,opacity:number(t.opacity,0,100)};
   }
  }else if(v.shape!==undefined||v.customText!==undefined||v.rotation!==undefined||v.skew!==undefined)throw new Error('Invalid custom element properties.');
  if(v.backgroundGradient!==undefined){if(v.kind!=='group')throw new Error('Invalid group background gradient.');extras.backgroundGradient=validateGradient(v.backgroundGradient);}
  if(v.fillGradient!==undefined){if(v.kind!=='metric'||(!isCustomShape(v.token)&&!isTextMetric(v.token)&&!isIndicator(v.token)))throw new Error('Invalid element gradient.');extras.fillGradient=validateGradient(v.fillGradient);}
  if(v.textOutline!==undefined){const t=v.textOutline;if(v.kind!=='metric'||!isTextMetric(v.token)||!t||typeof t!=='object'||Array.isArray(t)||!color(t.color))throw new Error('Invalid text outline.');extras.textOutline={color:t.color,width:number(t.width,.25,6)};}
  if(v.textWidthMode!==undefined){if(v.kind!=='metric'||!isTextMetric(v.token)||isCustomText(v.token)||!['reserved','fit'].includes(v.textWidthMode))throw new Error('Invalid text width mode.');extras.textWidthMode=v.textWidthMode;}
  if(v.textAlignment!==undefined){if(v.kind!=='metric'||!isTextMetric(v.token)||isCustomText(v.token)||!['left','center','right'].includes(v.textAlignment))throw new Error('Invalid text alignment.');extras.textAlignment=v.textAlignment;}
  if(v.textSize!==undefined){const t=v.textSize;if(v.kind!=='metric'||!isTextMetric(v.token)||!t||typeof t!=='object'||Array.isArray(t))throw new Error('Invalid text dimensions.');extras.textSize={width:number(t.width,1,MAX_TEXT_DIMENSION),height:number(t.height,1,MAX_TEXT_DIMENSION)};}
  if(v.strokeGradient!==undefined){if(v.kind!=='metric'||!isCustomShape(v.token))throw new Error('Invalid stroke gradient.');extras.strokeGradient=validateGradient(v.strokeGradient);}
  // Dedicated optional fields keep older layout readers compatible: they
  // ignore graph paints rather than rejecting a graph with a shape paint.
  for(const key of ['graphStrokeGradient','graphFillGradient'] as const)if(v[key]!==undefined){
   if(v.kind!=='metric'||!isGraph(v.token))throw new Error('Invalid graph gradient.');
   extras[key]=validateGradient(v[key]);
  }
  if(v.graphFillColor!==undefined){if(v.kind!=='metric'||!isGraph(v.token)||!color(v.graphFillColor))throw new Error('Invalid graph fill color.');extras.graphFillColor=v.graphFillColor;}
  if(v.positionLocked!==undefined){if(typeof v.positionLocked!=='boolean')throw new Error('Invalid position lock.');if(v.positionLocked)extras.positionLocked=true;}
  if(v.free!==undefined){if(v.kind!=='group'||typeof v.free!=='boolean')throw new Error('Invalid free layout group.');extras.free=v.free;}
  if(depth>0)for(const key of ['freeX','freeY'] as const)if(v[key]!==undefined)extras[key]=number(v[key],-2000,2000);
  if(depth>0)for(const key of ['paddingX','paddingY',...paddingSides] as const)if(v[key]!==undefined)extras[key]=number(v[key],0,160);
  if(v.kind==='metric'&&!isGraph(v.token)&&!isIcon(v.token)&&!isIndicator(v.token)&&!['separator','tdp.value'].includes(v.token)&&v.minWidth!==undefined)extras.minWidth=number(v.minWidth,0,240);
  for(const key of ['outlineWidth','outlineOpacity'] as const)if(v[key]!==undefined)extras[key]=number(v[key],0,key==='outlineWidth'?12:100);
  if(v.outlineColor!==undefined)extras.outlineColor=color(v.outlineColor);
  if(depth>0&&(v.kind==='group'||v.token==='separator')&&v.cornerRadius!==undefined)extras.cornerRadius=number(v.cornerRadius,0,1000);
  if(depth>0&&v.kind==='group'&&v.backgroundSkew!==undefined)extras.backgroundSkew=number(v.backgroundSkew,-20,20);
  if(v.kind==='metric'&&v.token==='separator'&&v.separatorOpacity!==undefined)extras.separatorOpacity=number(v.separatorOpacity,0,100);
  if(v.fontWeight!==undefined){if(!['light','regular','semibold','bold'].includes(v.fontWeight))throw new Error('Invalid font weight.');extras.fontWeight=v.fontWeight;}
  if(v.fontFamily!==undefined){if(v.kind!=='metric'||isGraph(v.token)||isIcon(v.token)||isIndicator(v.token)||isCustomShape(v.token)||v.token==='separator'||!['barlow','anybody','georama','archivo','tomorrow','victormono','quantico','baijamjuree','sciencegothic','chakrapetch','kanit','redhatdisplay','atkinsonhyperlegiblenext','urbanist'].includes(v.fontFamily))throw new Error('Invalid metric font family.');extras.fontFamily=v.fontFamily;}
  if(v.fontStyle!==undefined){if(v.kind!=='metric'||isGraph(v.token)||isIcon(v.token)||isIndicator(v.token)||isCustomShape(v.token)||v.token==='separator'||!['normal','italic'].includes(v.fontStyle))throw new Error('Invalid metric font style.');extras.fontStyle=v.fontStyle;}
  if(v.iconRotation!==undefined){if(v.kind!=='metric'||!canTransformIcon(v.token)||![0,90,180,270].includes(v.iconRotation))throw new Error('Invalid icon rotation.');extras.iconRotation=v.iconRotation;}
  for(const key of ['iconFlipX','iconFlipY'] as const)if(v[key]!==undefined){if(v.kind!=='metric'||!canTransformIcon(v.token)||typeof v[key]!=='boolean')throw new Error('Invalid icon flip.');extras[key]=v[key];}
  if(v.graphPresentation!==undefined){
   const g=v.graphPresentation;
   if(v.kind!=='metric'||!isGraph(v.token)||!g||!graphStyles.includes(g.style)||!graphHistories.includes(g.history)||!graphSmoothing.includes(g.smoothing)||!['auto','fixed'].includes(g.axis)||typeof g.target!=='boolean'||!graphTargets.includes(g.targetFps))throw new Error('Invalid graph presentation.');
   extras.graphPresentation={style:g.style,thickness:number(g.thickness,.5,3),history:g.history,smoothing:g.smoothing,axis:g.axis,maxMs:number(g.maxMs,5,1000),target:g.target,targetFps:g.targetFps,...(v.token==='graph.framegen'&&g.maxFps!==undefined?{maxFps:number(g.maxFps,1,8000)}:{})};
  }
  const indicator=v.kind==='metric'&&isIndicator(v.token);
  if(indicator){
   const i=v.indicator;if(!i||!indicatorShapes.includes(i.shape)||typeof i.rounded!=='boolean'||!Array.isArray(i.thresholds)||i.thresholds.length>2)throw new Error('Invalid indicator settings.');
   const min=number(i.min,-1000000,1000000),max=number(i.max,-1000000,1000000);
   if(max<=min)throw new Error('Indicator maximum must exceed minimum.');
   const trackColor=color(i.trackColor);if(!trackColor)throw new Error('Indicator track color required.');
   const thresholds=i.thresholds.map((t:any)=>{if(!t||!color(t.color))throw new Error('Invalid threshold color.');return {value:number(t.value,min,max),color:t.color}});
   if(thresholds.some((t:any,index:number)=>index>0&&t.value<=thresholds[index-1].value))throw new Error('Thresholds must increase.');
   extras.indicator={shape:i.shape,min,max,thickness:number(i.thickness,1,120),rounded:i.rounded,fillOpacity:number(i.fillOpacity,0,100),trackOpacity:number(i.trackOpacity,0,100),trackColor,thresholds};
   if(i.gradient!==undefined){const g=i.gradient;if(!g||!Array.isArray(g.colors)||![2,3].includes(g.colors.length)||typeof g.reverse!=='boolean'||g.colors.some((c:any)=>!color(c)))throw new Error('Invalid indicator gradient.');extras.indicator.gradient={colors:[...g.colors],reverse:g.reverse};}
   if(isSegmentedIndicator(i.shape)){
    const segmentCount=number(i.segmentCount===undefined?DEFAULT_SEGMENT_COUNT:i.segmentCount,2,32);
    if(!Number.isInteger(segmentCount))throw new Error('Segment count must be an integer.');
    extras.indicator.segmentCount=segmentCount;extras.indicator.segmentGap=number(i.segmentGap===undefined?DEFAULT_SEGMENT_GAP:i.segmentGap,0,24);
   }
  }
  const icon=v.kind==='metric'&&isIcon(v.token);const widthMin=v.kind==='metric'&&isGraph(v.token)?0:1;
  return {...extras,id:v.id,kind:v.kind,name:v.name,visible:v.visible,axis:v.axis,align:v.align,selfAlign:v.selfAlign??'auto',outline:v.outline,token:v.kind==='metric'?v.token:'fps.value',gap:number(v.gap,0,v.kind==='group'?240:80),padding:0,scale:number(v.scale,MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE),color:color(v.color),background:color(v.background),opacity:number(v.opacity,0,100),width:number(v.width,widthMin,icon?240:1000),height:number(v.height,1,isCustom(v.token)?1000:240),children:v.children.map((c:any)=>visit(c,depth+1))};
 };
 const root=visit(input.root,0);if(root.kind!=='group')throw new Error('Root must be a group.');
 if(input.legacyRootBackground!==undefined&&typeof input.legacyRootBackground!=='boolean')throw new Error('Invalid inherited background flag.');
 if(input.autoScale!==undefined&&typeof input.autoScale!=='boolean')throw new Error('Invalid auto scale flag.');
 if((input.referenceWidth===undefined)!==(input.referenceHeight===undefined))throw new Error('Reference width and height must be supplied together.');
 const resolution=input.referenceWidth===undefined?{}:{referenceWidth:number(input.referenceWidth,320,32768),referenceHeight:number(input.referenceHeight,200,32768)};
 if(input.referenceWidth!==undefined&&(!Number.isInteger(input.referenceWidth)||!Number.isInteger(input.referenceHeight)))throw new Error('Invalid design resolution.');

 return {schema:'claw-modular-layout',version:1,anchor:input.anchor,...(input.legacyRootBackground===true?{legacyRootBackground:true}:{}),...(input.autoScale!==undefined?{autoScale:input.autoScale}:{}),...resolution,x:number(input.x,0,2000),y:number(input.y,input.anchor.startsWith('center-')?-2000:0,2000),...Object.fromEntries(['paddingX','paddingY',...paddingSides].filter(key=>input[key]!==undefined).map(key=>[key,number(input[key],0,160)])),root};
}

