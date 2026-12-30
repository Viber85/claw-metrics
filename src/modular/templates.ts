import {group,metric,indicatorSettings,validate,type Layout,type Node,type FontWeight} from './model';
import type {FontFamily} from './font-options';
import type {BuilderAppearance} from './Builder';
import {defaultBackground} from '../controller';

// All templates use real readings, SVG metric icons and dynamic gauges. Base
// font 18 px and explicit pixel geometry are authored against 1280 × 800.
const white='#F1F4F7',muted='#AEBBC7',cpu='#72D9E7',gpu='#FFB16B',ram='#8DB7DF',vram='#BC9BDD',battery='#B6EF92';
const reading=(token:string,px:number,fontFamily:FontFamily,color=white,fontWeight:FontWeight='semibold',fontStyle:'normal'|'italic'='normal',extra:Partial<Node>={})=>metric(token,{scale:Math.round(px*100/18),fontFamily,fontStyle,fontWeight,color,...extra});
const icon=(token:string,color:string,size=16)=>metric('icon.'+token,{color,width:size,height:size});
const gauge=(token:string,color:string,width:number,height:number,shape:'horizontal'|'segmented'|'ring'|'radial-segments'='horizontal',count=16)=>metric('indicator.'+token,{color,width,height,indicator:{...indicatorSettings('indicator.'+token),shape,segmentCount:count,segmentGap:2,thickness:shape==='ring'||shape==='radial-segments'?3:height,rounded:shape==='horizontal'||shape==='ring',trackColor:'#46525B',trackOpacity:80}});
const separator=(vertical:boolean,length:number,color='#53616E')=>metric('separator',{axis:vertical?'column':'row',width:length,height:1,color});
const row=(name:string,children:Node[],gap=4,extra:Partial<Node>={})=>group(name,children,{axis:'row',align:'center',gap,...extra});
const column=(name:string,children:Node[],gap=4,extra:Partial<Node>={})=>group(name,children,{axis:'column',align:'start',gap,...extra});
const graph=(width:number,height:number,color:string)=>metric('graph',{width,height,color});
function result(name:string,children:Node[],opts:{vertical?:boolean;color:string;border:string;radius:number;opacity:number;paddingX:number;paddingY:number;family:FontFamily;italic:boolean;graph:'line'|'bars';gap?:number}):{layout:Layout;appearance:BuilderAppearance} {
 const {vertical,color,border,radius,opacity,paddingX,paddingY,family,italic,graph,gap}=opts;
 const root=group(name,children,{axis:vertical?'column':'row',align:vertical?'start':'center',gap:gap??6,background:color,opacity,outline:true,outlineColor:border,outlineWidth:1,outlineOpacity:100});
 const layout=validate({schema:'claw-modular-layout',version:1,autoScale:true,referenceWidth:1280,referenceHeight:800,anchor:'top-left',x:8,y:8,paddingX,paddingY,root});
 return {layout,appearance:{fontsize:18,sans:true,font_family:family,font_italic:italic,font_weight:'semibold',token_colors:{},token_weights:{},custom_labels:{},background:{...defaultBackground,color:color.slice(1),outline_enabled:false},rounding:radius,opacity,graph_style:graph,unit_superscript:false}};
}
function signalStrip(){
 const green='#B6EF92';
 const label=(k:string,tint:string)=>reading(k+'.label',13,'tomorrow',tint,'semibold','italic');
 const value=(k:string,size=15)=>reading(k,size,'victormono');
 const hardware=(k:string,tint:string)=>row(k.toUpperCase(),[icon(k,tint),label(k,tint),reading(k+'.load',19,'tomorrow',white,'bold'),value(k+'.temp',13),gauge(k+'.load',tint,36,5,'segmented',8)],4);
 const memory=(k:string,tint:string)=>row(k.toUpperCase(),[icon(k,tint,15),label(k,tint),value(k+'.value',14),gauge(k+'.value',tint,30,4)],4);
 return result('Signal Strip',[
  row('Frame rate',[separator(true,32,green),icon('fps',green,17),label('fps',muted),reading('fps.value',30,'tomorrow',green,'bold','italic'),value('fps.ms',14),graph(68,20,green)]),
  separator(true,27),hardware('cpu',cpu),hardware('gpu',gpu),
  separator(true,27),memory('ram',ram),memory('vram',vram),
  separator(true,27),row('Battery & power',[gauge('battery.value',battery,28,28,'radial-segments',12),reading('battery.value',17,'tomorrow',white,'bold'),icon('power',battery,15),value('battery.power',14)],4),
 ],{color:'#111820',border:'#53616E',radius:8,opacity:91,paddingX:8,paddingY:5,family:'tomorrow',italic:true,graph:'line',gap:6});
}
function precisionColumn(){
 const green='#C6E992',panel='#212A25';
 const mono=(k:string,px:number,color=white,weight:FontWeight='semibold',italic=false,extra:Partial<Node>={})=>reading(k,px,'victormono',color,weight,italic?'italic':'normal',extra);
 const science=(k:string,px:number,color=white,weight:FontWeight='bold',extra:Partial<Node>={})=>reading(k,px,'sciencegothic',color,weight,'normal',extra);
 const label=(k:string,tint:string,width:number)=>mono(k+'.label',13,tint,'semibold',true,{minWidth:width});
 const hardware=(k:string,tint:string)=>column(k.toUpperCase(),[
  row('Load',[icon(k,tint,18),label(k,tint,86),science(k+'.load',24)]),
  row('Temperature & clock',[mono(k+'.temp',16,white,'semibold',false,{minWidth:90}),mono(k+'.clock',12,muted,'regular')]),
  gauge(k+'.load',tint,173,4,'segmented',16),
  separator(false,173,'#384149'),
 ],3);
 const memory=(k:string,tint:string)=>column(k.toUpperCase(),[
  row('Usage',[icon(k,tint,17),label(k,tint,56),science(k+'.value',17,white,'semibold')]),
  gauge(k+'.value',tint,173,4,'segmented',12),
 ],4);
 return result('Precision Column',[
  column('FPS',[
   row('Frametime',[icon('fps',green),label('fps',green,60),mono('fps.ms',13)]),
   row('Frame rate',[reading('fps.value',44,'sciencegothic',green,'bold','italic',{minWidth:88}),graph(76,32,green)],5)
  ],3,{background:panel,opacity:96,cornerRadius:3,paddingX:8,paddingY:5}),
  hardware('cpu',cpu),hardware('gpu',gpu),memory('ram',ram),memory('vram',vram),
  column('Battery',[
   row('Charge',[icon('battery',battery,18),label('battery',battery,84),science('battery.value',24)]),
   gauge('battery.value',battery,173,4,'segmented',16),
   row('Power',[icon('power',battery,15),science('battery.power',16,white,'semibold'),mono('battery.time',13,muted,'regular')]),
  ],4,{background:panel,opacity:96,cornerRadius:3,paddingX:7,paddingY:5})
 ],{vertical:true,color:'#111418',border:'#59616B',radius:4,opacity:89,paddingX:5,paddingY:5,family:'sciencegothic',italic:true,graph:'bars',gap:7});
}
function pulse(){
 const green='#D5EBA9';
 const label=(k:string)=>reading(k+'.label',12,'tomorrow',muted,'semibold','normal');
 const value=(k:string,px=17)=>reading(k,px,'baijamjuree');
 const hardware=(k:string)=>row(k.toUpperCase(),[label(k),reading(k+'.load',19,'baijamjuree',white,'bold'),reading(k+'.temp',14,'victormono',muted,'regular'),gauge(k+'.load',green,37,4)],4);
 return result('Pulse',[
  row('Frame rate',[reading('fps.value',29,'tomorrow',green,'bold','italic'),reading('fps.label',13,'tomorrow',green,'semibold','italic'),reading('fps.ms',15,'victormono',muted,'regular'),graph(74,20,green)],4),
  separator(true,24,'#505A60'),hardware('cpu'),hardware('gpu'),
  separator(true,24,'#505A60'),row('RAM',[label('ram'),value('ram.value')]),row('VRAM',[label('vram'),value('vram.value')]),
  separator(true,24,'#505A60'),row('Power',[icon('power',muted,15),value('battery.power')]),row('Battery',[gauge('battery.value',green,28,28,'ring'),value('battery.value')]),
 ],{color:'#14181A',border:'#56605B',radius:5,opacity:90,paddingX:8,paddingY:4,family:'baijamjuree',italic:false,graph:'line',gap:6});
}
export const builtInTemplates=[
 {id:'signal-strip',name:'Signal Strip',create:signalStrip},
 {id:'precision-column',name:'Precision Column',create:precisionColumn},
 {id:'pulse',name:'Pulse',create:pulse}
] as const;
