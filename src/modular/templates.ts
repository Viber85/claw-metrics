import {group,metric,indicatorSettings,graphRecommended,validate,type Layout,type Node,type FontWeight} from './model';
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
const graph=(width:number,height:number,color:string)=>metric('graph',{width,height,color,graphPresentation:graphRecommended()});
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

// Selected graphic proposals. Every visual is native editable metric/group
// geometry; panel extents are transparent 1px separators (not raster art).
// Intentional overlap of ring and center reading/icon is authored explicitly.
const at=(n:Node,x:number,y:number):Node=>({...n,freeX:x,freeY:y});
const extent=(w:number,h:number)=>at(metric('separator',{name:'Panel extent (transparent)',axis:'row',width:1,height:1,separatorOpacity:0}),w-1,h-1);
const slab=(name:string,w:number,h:number,children:Node[],extra:Partial<Node>={})=>group(name,[extent(w,h),...children],{free:true,axis:'row',gap:0,...extra});
const line=(name:string,x:number,y:number,w:number,h:number,color:string)=>at(metric('separator',{name,axis:'row',width:w,height:h,color,cornerRadius:0}),x,y);
const rotIcon=(k:string,c:string,size:number,rotation:0|90|180|270=0)=>metric('icon.'+k,{color:c,width:size,height:size,iconRotation:rotation});
const gradient=(token:string,w:number,h:number,colors:string[],track:string,shape:'horizontal'|'vertical'|'segmented'|'ring'|'radial-segments'='horizontal',thickness=h,count=12,gap=2,rounded=false,max?:number)=>metric('indicator.'+token,{color:colors[0],width:w,height:h,indicator:{...indicatorSettings('indicator.'+token),...(max?{max}:{}),shape,thickness,segmentCount:count,segmentGap:gap,rounded,trackColor:track,trackOpacity:100,gradient:{colors,reverse:false}}});
const reg=(token:string,px:number,f:FontFamily,c:string=white,w:FontWeight='regular',italic=false)=>reading(token,px,f,c,w,italic?'italic':'normal');
const title=(token:string,px:number,f:FontFamily,c:string)=>reg(token,px,f,c,'semibold');
const visualPanel=(name:string,w:number,h:number,c:string,border:string,corner:number,children:Node[],extra:Partial<Node>={})=>slab(name,w,h,children,{background:c,opacity:100,outline:!!border,outlineColor:border||'#000000',outlineWidth:1,outlineOpacity:100,cornerRadius:corner,...extra});
function authored(name:string,root:Node,family:FontFamily,opts:{color?:string;radius?:number;paddingX?:number;paddingY?:number;labels?:Record<string,string>;graph?:'line'|'bars';vertical?:boolean}={}){
 const layout=validate({schema:'claw-modular-layout',version:1,autoScale:true,referenceWidth:1280,referenceHeight:800,anchor:'top-left',x:8,y:8,paddingX:opts.paddingX??0,paddingY:opts.paddingY??0,root:{...root,name,axis:opts.vertical?'column':'row'}});
 return {layout,appearance:{fontsize:18,sans:true,font_family:family,font_italic:false,font_weight:'semibold',token_colors:{},token_weights:{},custom_labels:opts.labels??{},background:{...defaultBackground,color:(opts.color??'#14181A').slice(1),outline_enabled:false},rounding:opts.radius??0,opacity:100,graph_style:opts.graph??'line',unit_superscript:false} satisfies BuilderAppearance};
}

// 09 / Apex (no frame generation). Racing slashes and separate telemetry.
function apex(){
 const red='#FF6149',ice='#FFFFFF',warm='#FF916F',dark='#14171B';
 const fps=visualPanel('Frame rate',211,114,dark,'',0,[
  at(visualPanel('Red racing accent',10,114,red,'',0,[],{backgroundSkew:-10}),7,0),
  at(title('fps.label',12,'sciencegothic','#FF6F57'),32,12),
  at(group('Large FPS',[reading('fps.value',53,'anybody',ice,'semibold','italic')],{scale:115,gap:0}),29,39)
 ],{backgroundSkew:-10});
 const statistics=visualPanel('Average and 1% low',218,47,'#EDEBE6','',0,[
  at(reg('fps.average',16,'tomorrow','#18191A','semibold',true),14,15),
  at(reg('fps.low1',16,'tomorrow','#18191A','semibold',true),116,15)
 ],{backgroundSkew:-10});
 const frametime=visualPanel('Frametime',218,36,'#262B2E','',0,[
  at(reg('fps.ms',18,'victormono','#FF9C88','semibold'),15,10)
 ],{backgroundSkew:-10});
 const hardware=(k:string,c:string,colors:string[])=>slab(k.toUpperCase(),106,71,[
  at(rotIcon(k,c,15,k==='battery'?90:0),0,0),at(title(k+'.label',10,'tomorrow',c),23,1),
  at(reg(k==='battery'?'battery.value':k+'.load',32,'tomorrow',ice,'semibold',true),0,25),
  at(gradient(k==='battery'?'battery.value':k+'.load',106,4,colors,'#454C4D'),0,65)
 ]);
 return authored('Apex',slab('Apex',785,114,[
  at(fps,0,0),at(statistics,202,11),at(frametime,198,64),
  at(hardware('cpu',warm,['#E35042','#F7B18D']),424,17),at(hardware('gpu',warm,['#E35042','#F7B18D']),544,17),at(hardware('battery','#C6D9A0',['#E6B967','#A9E9B3']),664,17),
  at(graph(345,20,'#FA735B'),427,92)
 ]),'tomorrow');
}

// 10 / Ivory. Editorial light surface, dark rules and restrained colored meters.
function ivory(){
 const paper='#EBE8DE',ink='#202324',rule='#B7B6AC';
 const hardware=(k:string,c:string,colors:string[])=>slab(k.toUpperCase(),107,76,[
  at(rotIcon(k,c,21,k==='ram'?90:0),0,3),
  at(title(k+'.label',13,'archivo','#303331'),29,8),
  at(reg(k==='ram'?'ram.value':k+'.load',k==='ram'?24:28,'archivo',ink,'semibold'),0,32),
  at(gradient(k==='ram'?'ram.value':k+'.load',100,5,colors,'#CCC9BE'),0,70),
  line('Column rule',107,0,1,76,rule)
 ]);
 return authored('Ivory',visualPanel('Ivory',690,100,paper,'',0,[
  line('Top black rule',0,0,690,3,'#151616'),line('Bottom black rule',0,97,690,3,'#151616'),
  at(title('fps.label',12,'archivo','#6A6A64'),12,13),at(reg('fps.value',52,'archivo',ink,'bold'),10,33),
  at(reg('fps.ms',15,'victormono','#2A2D2D'),118,53),line('FPS rule',174,12,1,76,rule),
  at(hardware('cpu','#AA4D30',['#AA4D30','#B9A28C']),190,12),at(hardware('gpu','#155591',['#155591','#69A9B2']),308,12),at(hardware('ram','#475F4C',['#475F4C','#B9A28C']),426,12),
  at(rotIcon('power','#333B36',24,90),548,12),at(title('battery.label',12,'archivo','#535B52'),580,18),at(reg('battery.value',26,'archivo',ink,'bold'),548,44),at(reg('battery.power',12,'victormono','#375843','bold'),621,47),
  at(gradient('battery.value',128,5,['#963E36','#C2A42E','#448459'],'#CCC9BE'),548,82)
 ]),'archivo',{color:paper,labels:{battery:'POWER'}});
}

// 11 / Ghost Rail. Transparent canvas, thin rail, yellow FPS, three data blocks.
function ghostRail(){
 const yellow='#FDD16A';
 const hardware=(k:string,c:string)=>slab(k.toUpperCase(),148,62,[
  line('Rail accent',5,1,3,18,c),at(rotIcon(k,c,20,k==='battery'?90:0),17,0),
  at(title(k+'.label',11,'archivo',c),44,2),
  at(reg(k==='battery'?'battery.value':k+'.load',24,'victormono',white,'bold'),17,27),
  at(reg(k==='battery'?'battery.power':k+'.temp',12,'victormono','#DDE4E5'),102,33),
  at(gradient(k==='battery'?'battery.value':k+'.load',134,3,[c,'#F3EFCA'],'#5A6467'),17,54)
 ]);
 // Split the 332px rail into two editable native separator pieces.
 return authored('Ghost Rail',slab('Ghost Rail',154,332,[
  line('Upper rail',5,0,1,166,'#E1E9EB'),line('Lower rail',5,166,1,166,'#E1E9EB'),line('Frame-rate accent',5,1,3,44,yellow),
  at(title('fps.label',11,'georama',yellow),17,1),at(group('Large FPS',[reg('fps.value',53,'archivo',white,'bold')],{scale:106,gap:0}),15,17),
  at(reg('fps.ms',13,'victormono','#DFE4E4'),17,76),at(graph(135,25,yellow),16,93),
  at(hardware('gpu','#B6DEFC'),0,132),at(hardware('cpu','#C6E1D1'),0,200),at(hardware('battery',yellow),0,268)
 ]),'archivo',{vertical:true});
}

// 06 / Caliber. Circular hero FPS gauge and CPU/GPU pair, compact battery footer.
function caliber(){
 const panel='#151925',track='#3B4155';
 const hardware=(k:string,c:string,colors:string[],segmented:boolean)=>slab(k.toUpperCase(),164,73,[
  at(gradient(k+'.load',67,67,colors,track,segmented?'radial-segments':'ring',6,14,2),0,0),
  at(reg(k+'.load',17,'baijamjuree',white,'bold'),13,26),
  at(rotIcon(k,c,21),79,6),at(title(k+'.label',11,'baijamjuree',c),107,9),
  at(reg(k+'.temp',26,'sciencegothic',white,'semibold'),79,33)
 ]);
 return authored('Caliber',visualPanel('Caliber',190,414,panel,'#414A71',12,[
  at(title('fps.label',12,'sciencegothic','#A5B6E9'),53,14),
  at(gradient('fps.value',104,104,['#6569EF','#B398F9','#7FE3E6'],'#343F59','ring',9,12,2,false,144),43,33),
  at(reg('fps.value',43,'sciencegothic',white,'bold'),60,67),at(reg('fps.ms',12,'victormono','#BAC4DA'),76,105),
  line('Upper rule',13,147,164,1,'#414A60'),
  at(hardware('cpu','#9CA4FF',['#5D65DB','#9CA4FF'],false),12,158),at(hardware('gpu','#8EC9FF',['#5997FE','#8EC9FF','#FFCB7A'],true),12,242),
  line('Battery rule',13,322,164,1,'#414A60'),
  at(rotIcon('battery','#A3DABA',20,90),15,336),at(title('battery.label',11,'baijamjuree','#9FB7C3'),42,336),
  at(reg('battery.value',18,'baijamjuree','#ECF4EF','bold'),130,336),
  at(gradient('battery.value',158,13,['#FF8D82','#EEDC83','#81D7BA'],track,'segmented',13,12,3),16,372),
  at(reg('battery.time',11,'victormono','#BAC4DA'),75,393)
 ]),'sciencegothic',{color:panel,radius:12,vertical:true,labels:{fps:'FRAME RATE',battery:'BATTERY'}});
}

// 03 / Spectrum. Independent blue-toned cards, gradient radial meters.
function spectrum(){
 const hardware=(k:string,y:string,colors:string[])=>visualPanel(k.toUpperCase(),165,123,'#161E2C','#3B4D64',10,[
  at(rotIcon(k,colors[1],18),13,13),at(title(k+'.label',12,'baijamjuree',colors[1]),37,14),
  at(gradient(k==='battery'?'battery.value':k+'.load',76,76,colors,'#323F4E',k==='battery'?'radial-segments':'ring',7,16,2),15,31),
  at(reg(k==='battery'?'battery.value':k+'.load',21,'georama',white,'bold'),33,59),
  at(reg(y,13,'victormono',white,'semibold'),99,58)
 ]);
 return authored('Spectrum',slab('Spectrum',670,123,[
  at(visualPanel('Frame rate',163,123,'#101722','#4A5D77',10,[at(title('fps.label',12,'baijamjuree','#9CB6DE'),14,13),at(reg('fps.value',54,'anybody','#E6EFFD','semibold',true),14,36),at(graph(134,19,'#A9C6FF'),15,92)]),0,0),
  at(hardware('cpu','cpu.temp',['#4151CD','#8B82F1','#E3A7FB']),171,0),at(hardware('gpu','gpu.temp',['#247ABD','#75C6FC','#F5D17A']),338,0),at(hardware('battery','battery.time',['#E86A6B','#FFD585','#55D4BA']),505,0)
 ]),'georama',{labels:{fps:'FRAME RATE'}});
}

// 17 / Whisper. One quiet pill; no icons, only two readings and a short meter.
function whisper(){
 const root=visualPanel('Whisper',237,34,'#0E1418','#41494D',17,[
  at(reg('fps.value',24,'archivo','#F6F7F1','bold'),12,7),at(title('fps.label',11,'georama','#B9C1C1'),59,12),
  line('Divider',96,8,1,18,'#505A5D'),at(reg('battery.value',19,'victormono','#D3E5A3','semibold'),107,9),
  at(title('battery.label',11,'georama','#BBC4C0'),163,12),at(gradient('battery.value',24,10,['#889C68','#E2EBA7'],'#303A35','horizontal',10,12,2,true),201,12)
 ]);
 return authored('Whisper',root,'archivo',{color:'#0E1418',radius:17});
}

// 19 / Racing Stripe. Angular separate modules and italic Tomorrow numerals.
function racingStripe(){
 const stripe=(name:string,w:number,children:Node[],color='#20242A')=>visualPanel(name,w,44,color,'',0,children,{backgroundSkew:-12});
 return authored('Racing Stripe',slab('Racing Stripe',700,44,[
  at(stripe('FPS',134,[at(reg('fps.value',29,'tomorrow','#FFF5ED','bold',true),15,8),at(title('fps.label',10,'tomorrow','#FFF5ED'),82,17)],'#D95242'),0,0),
  at(stripe('AVG',112,[at(reg('fps.average',19,'tomorrow','#F8A18A','bold',true),12,12)]),131,0),
  at(stripe('1% LOW',120,[at(reg('fps.low1',18,'tomorrow','#F8A18A','bold',true),12,12)]),240,0),
  ...(['gpu','cpu','battery'] as const).map((k,i)=>at(stripe(k.toUpperCase(),112,[at(title(k+'.label',10,'tomorrow',k==='battery'?'#D8E9AC':'#E3EDF0'),12,17),at(reg(k==='battery'?'battery.value':k+'.load',21,'tomorrow',white,'bold',true),45,11)]),357+i*109,0))
 ]),'tomorrow',{labels:{battery:'BAT'}});
}

// 22 / Wave. Same-line telemetry and a prominent teal frametime chart.
function wave(){
 const inline=(k:string,token:string,c:string)=>row(k,[title(k.toLowerCase()+'.label',10,'archivo',c),reg(token,18,'georama',white,'bold')],5);
 const root=group('Wave',[
  rotIcon('fps','#96E6D5',21),reg('fps.value',25,'sciencegothic',white,'bold'),title('fps.label',10,'archivo','#96E6D5'),separator(true,25,'#465460'),
  graph(111,28,'#96E6D5'),reg('fps.ms',15,'victormono','#D5EAE9','semibold'),
  inline('GPU','gpu.load','#97CFF9'),row('Temperature',[rotIcon('temp','#F5B59F',13),reg('gpu.temp',18,'georama',white,'bold')],3),
  inline('CPU','cpu.load','#BCC9FA'),rotIcon('power','#D0E4A2',18,90),reg('battery.value',18,'georama','#D0E4A2','bold')
 ],{axis:'row',align:'center',gap:14,background:'#151C23',opacity:100,outline:true,outlineColor:'#465460',outlineWidth:1});
 return authored('Wave',root,'archivo',{color:'#151C23',radius:6,paddingX:10,paddingY:7});
}

// 24 / Orbits. Small gradient rings with real SVG icons in the centers.
function orbits(){
 const orbit=(k:string,colors:string[])=>row(k.toUpperCase(),[
  slab('Orbit',33,33,[
   at(gradient(k==='battery'?'battery.value':k+'.load',33,33,colors,'#404256',k==='battery'?'radial-segments':'ring',3.8,10,2),0,0),
   at(rotIcon(k,colors[1],13,k==='battery'?90:0),10,10)
  ]),
  reg(k==='battery'?'battery.value':k+'.load',20,'quantico',white,'bold')
 ],6);
 const root=group('Orbits',[
  reg('fps.value',26,'quantico','#EFF1FF','bold',true),title('fps.label',10,'quantico','#B6BFF1'),
  orbit('cpu',['#7171E8','#C0B2FF']),orbit('gpu',['#6188CE','#A0DBF9','#F2CB80']),orbit('battery',['#EA876D','#F1DA91','#8AD7B7'])
 ],{axis:'row',align:'center',gap:15,background:'#181928',opacity:100,outline:true,outlineColor:'#50546F',outlineWidth:1});
 return authored('Orbits',root,'quantico',{color:'#181928',radius:23,paddingX:12,paddingY:7});
}

export const builtInTemplates=[
 {id:'signal-strip',orientation:'horizontal',name:'Signal Strip',create:signalStrip},
 {id:'precision-column',orientation:'vertical',name:'Precision Column',create:precisionColumn},
 {id:'pulse',orientation:'horizontal',name:'Pulse',create:pulse},
 {id:'apex',orientation:'horizontal',name:'Apex',create:apex},
 {id:'ivory',orientation:'horizontal',name:'Ivory',create:ivory},
 {id:'ghost-rail',orientation:'vertical',name:'Ghost Rail',create:ghostRail},
 {id:'caliber',orientation:'vertical',name:'Caliber',create:caliber},
 {id:'spectrum',orientation:'horizontal',name:'Spectrum',create:spectrum},
 {id:'whisper',orientation:'horizontal',name:'Whisper',create:whisper},
 {id:'racing-stripe',orientation:'horizontal',name:'Racing Stripe',create:racingStripe},
 {id:'wave',orientation:'horizontal',name:'Wave',create:wave},
 {id:'orbits',orientation:'horizontal',name:'Orbits',create:orbits}
] as const;
