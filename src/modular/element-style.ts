// SPDX-License-Identifier: GPL-3.0-only
// Editor-only clipboard. No layout geometry, identifiers, readings, text
// content, shape paths, thresholds or other data can be transferred.
import {find,flatten,isGraph,isIcon,isIndicator,isTextMetric,graphDefault,indicatorSettings,type Layout,type Node} from './model';
import {isCustomShape,isCustomText,shapeDefault,textDefault} from './custom-shapes';
import {metricIcons} from './icon-data';
import {copyGroupStyle,groupStyleFields,groupStyleValue,type GroupStyleClipboard,type GroupStyleKey} from './group-style';
import type {Settings} from '../controller';

const textFields=[
 {key:'color',label:'Text color'},
 {key:'fillGradient',label:'Text gradient'},
 {key:'textOutline',label:'Text outline'},
 {key:'fontFamily',label:'Font family'},
 {key:'fontStyle',label:'Font style'},
 {key:'fontWeight',label:'Font weight'},
] as const;
const boxFields=[
 {key:'background',label:'Background color'},
 {key:'opacity',label:'Background opacity'},
 {key:'outline',label:'Outline'},
 {key:'outlineColor',label:'Outline color'},
 {key:'outlineWidth',label:'Outline thickness'},
 {key:'outlineOpacity',label:'Outline opacity'},
] as const;
const graphFields=[
 {key:'color',label:'Line color'},
 {key:'graphStrokeGradient',label:'Line gradient'},
 {key:'graphFillColor',label:'Fill color'},
 {key:'graphFillGradient',label:'Fill gradient'},
 {key:'graphStyle',label:'Graph style'},
 {key:'graphThickness',label:'Line thickness'},
] as const;
const indicatorFields=[
 {key:'color',label:'Fill color'},
 {key:'indicatorGradient',label:'Fill gradient'},
 {key:'indicatorTrackColor',label:'Track color'},
 {key:'indicatorThickness',label:'Thickness'},
 {key:'indicatorRounded',label:'Rounded ends'},
 {key:'indicatorFillOpacity',label:'Fill opacity'},
 {key:'indicatorTrackOpacity',label:'Track opacity'},
] as const;
const shapeFields=[
 {key:'color',label:'Shape color'},
 {key:'shapeFill',label:'Fill style / gradient'},
 {key:'strokeGradient',label:'Stroke gradient'},
 {key:'opacity',label:'Opacity'},
 ...boxFields.filter(f=>f.key.startsWith('outline')),
] as const;
const separatorFields=[
 {key:'color',label:'Separator color'},
 {key:'separatorOpacity',label:'Line opacity'},
 {key:'cornerRadius',label:'Corner radius'},
] as const;
const iconFields=[
 {key:'color',label:'Icon color'},
 {key:'iconRotation',label:'Icon rotation'},
 {key:'iconFlipX',label:'Flip horizontally'},
 {key:'iconFlipY',label:'Flip vertically'},
] as const;
const customTextField={key:'customTextOpacity',label:'Text opacity'} as const;
const childFields=[
 {key:'childColor',label:'Child text color'},
 {key:'childGradient',label:'Child text gradient'},
 {key:'childOutline',label:'Child text outline'},
 {key:'childFont',label:'Child font family / style / weight'},
] as const;
type ChildKey=typeof childFields[number]['key'];
type TextValues=Pick<Node,'color'|'fillGradient'|'textOutline'|'fontFamily'|'fontStyle'|'fontWeight'>;
type ChildStyle={id:string;token:string;values:TextValues};
type TextPalette=Pick<Settings,'colors'|'token_colors'>;
type Family='text'|'graph'|'indicator'|'shape'|'icon'|'separator';
export type StyleKey=GroupStyleKey|typeof textFields[number]['key']|typeof boxFields[number]['key']|typeof graphFields[number]['key']|typeof indicatorFields[number]['key']|typeof shapeFields[number]['key']|typeof separatorFields[number]['key']|typeof iconFields[number]['key']|typeof customTextField.key|ChildKey;
type Field={key:StyleKey;label:string};
type GroupClipboard={kind:'group';sourceId:string;sourceName:string;group:GroupStyleClipboard;children:ChildStyle[]};
type MetricClipboard={kind:'metric';sourceId:string;sourceName:string;family:Family;customText:boolean;closedShape:boolean;values:Partial<Record<StyleKey,unknown>>};
export type ElementStyleClipboard=GroupClipboard|MetricClipboard;

function family(n:Node):Family{
 return isGraph(n.token)?'graph':isIndicator(n.token)?'indicator':isCustomShape(n.token)?'shape':isIcon(n.token)?'icon':n.token==='separator'?'separator':'text';
}
// Use the same palette / token fallback as the HUD. A copied visible
// color is explicit, rather than switching to the destination's palette.
function visibleColor(n:Node,palette?:TextPalette):string{
 if(n.color||!palette)return n.color;
 // Legacy combined TDP may have differently colored label and reading.
 // Avoid pretending its two paints are one if no override is present.
 if(n.token==='tdp.value')return '';
 const [category,part]=n.token.split('.');
 const inherited=n.token==='tdp.reading'?'tdp.value':n.token;
 const key=n.token==='fps.label'?'fps_label':n.token==='fps.value'?'fps_value':n.token==='battery.power'?'draw':n.token==='time.value'?'time':isGraph(n.token)?'graph':n.token==='separator'?'separator':part==='label'?category:'text';
 const tokens=palette.token_colors as Partial<Record<string,string>>|undefined;
 const colors=palette.colors as Partial<Record<string,string>>;
 let value:string|undefined;
 if(isIcon(n.token)){
  const icon=metricIcons[n.token];value=tokens?.[icon.reading]||colors[icon.palette];
 }else if(isIndicator(n.token)){
  const source=n.token.slice('indicator.'.length);value=tokens?.[source]||colors[source==='fps.value'?'fps_value':source==='battery.power'?'draw':'text'];
 }else value=tokens?.[n.token]||tokens?.[inherited]||colors[key];
 const hex=(value||palette.colors.text||'FFFFFF').replace(/^#/,'');
 return /^[0-9a-f]{6}$/i.test(hex)?'#'+hex.toUpperCase():n.color;
}
function textValues(n:Node,palette?:TextPalette):TextValues{
 return structuredClone({color:visibleColor(n,palette),fillGradient:n.fillGradient,textOutline:n.textOutline,fontFamily:n.fontFamily,fontStyle:n.fontStyle,fontWeight:n.fontWeight});
}
function fieldsForMetric(c:Pick<MetricClipboard,'family'|'customText'|'closedShape'>):Field[]{
 switch(c.family){
  case 'text':return [...textFields,...(c.customText?[customTextField]:boxFields)];
  case 'graph':return [...graphFields,...boxFields];
  case 'indicator':return [...indicatorFields,...boxFields];
  case 'shape':return shapeFields.filter(f=>c.closedShape||f.key!=='shapeFill');
  case 'icon':return [...iconFields,...boxFields];
  case 'separator':return [...separatorFields,...boxFields];
 }
}
function metricValue(n:Node,key:StyleKey,palette?:TextPalette):unknown{
 switch(key){
  case 'color':return visibleColor(n,palette);
  case 'graphStyle':return (n.graphPresentation??graphDefault(n.token)).style;
  case 'graphThickness':return (n.graphPresentation??graphDefault(n.token)).thickness;
  case 'indicatorGradient':return {legacy:n.indicator?.gradient,advanced:n.fillGradient};
  case 'indicatorTrackColor':return (n.indicator??indicatorSettings(n.token)).trackColor;
  case 'indicatorThickness':return (n.indicator??indicatorSettings(n.token)).thickness;
  case 'indicatorRounded':return (n.indicator??indicatorSettings(n.token)).rounded;
  case 'indicatorFillOpacity':return (n.indicator??indicatorSettings(n.token)).fillOpacity;
  case 'indicatorTrackOpacity':return (n.indicator??indicatorSettings(n.token)).trackOpacity;
  case 'shapeFill':{const shape=n.shape??shapeDefault();return {fill:shape.fill,endColor:shape.endColor,angle:shape.angle,gradient:n.fillGradient};}
  case 'customTextOpacity':return (n.customText??textDefault()).opacity;
  default:return n[key as keyof Node];
 }
}
export function copyElementStyle(l:Layout,id:string,palette?:TextPalette):ElementStyleClipboard|null{
 const n=find(l.root,id);if(!n||id===l.root.id)return null;
 if(n.kind==='group'){
  const group=copyGroupStyle(l,id)!;
  return {kind:'group',sourceId:id,sourceName:n.name,group,children:flatten(n).filter(c=>c.kind==='metric'&&isTextMetric(c.token)).map(c=>({id:c.id,token:c.token,values:textValues(c,palette)}))};
 }
 const clip:MetricClipboard={kind:'metric',sourceId:id,sourceName:n.name,family:family(n),customText:isCustomText(n.token),closedShape:isCustomShape(n.token)&&!!n.shape?.closed&&n.shape.kind!=='line',values:{}};
 for(const f of fieldsForMetric(clip))clip.values[f.key]=structuredClone(metricValue(n,f.key,palette));
 return clip;
}
export function canPasteElementStyle(l:Layout,id:string,c:ElementStyleClipboard):boolean{
 const n=find(l.root,id);
 return !!n&&id!==l.root.id&&id!==c.sourceId&&n.kind===c.kind&&(c.kind==='group'||family(n)===c.family);
}
export function elementStyleFields(l:Layout,c:ElementStyleClipboard,ids:readonly string[]):Field[]{
 if(c.kind==='group')return [...groupStyleFields,...(c.children.length?childFields:[])];
 const targets=ids.filter(id=>canPasteElementStyle(l,id,c)).map(id=>find(l.root,id)!);
 return fieldsForMetric(c).filter(f=>{
  if(f.key==='customTextOpacity')return targets.every(n=>isCustomText(n.token));
  if(f.key==='shapeFill')return targets.every(n=>n.shape?.closed&&n.shape.kind!=='line');
  // Custom text doesn't expose box styling in the editor.
  if(boxFields.some(b=>b.key===f.key)&&c.family==='text')return targets.every(n=>!isCustomText(n.token));
  return true;
 });
}
function childValue(source:ChildStyle,key:ChildKey):unknown{
 switch(key){
  case 'childColor':return source.values.color;
  case 'childGradient':return source.values.fillGradient;
  case 'childOutline':return source.values.textOutline;
  case 'childFont':return {fontFamily:source.values.fontFamily,fontStyle:source.values.fontStyle,fontWeight:source.values.fontWeight};
 }
}
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function uniform(list:ChildStyle[],key:ChildKey):{value:unknown}|undefined{
 if(!list.length)return undefined;
 const value=childValue(list[0],key);return list.every(item=>equal(childValue(item,key),value))?{value}:undefined;
}
const part=(token:string)=>token==='custom.text'?'custom-text':token==='tdp.value'?'legacy-tdp':token.split('.').slice(1).join('.');
const role=(token:string)=>token==='custom.text'?'custom-text':token==='tdp.value'?'legacy-tdp':part(token)==='label'?'label':'reading';
function matchedChild(source:ChildStyle[],target:Node,key:ChildKey):{value:unknown}|undefined{
 // Prefer exact semantic tokens, then the same kind of reading across CPU /
 // GPU etc. A more general fallback is allowed only if its style is uniform.
 // Ambiguous mixed colors/effects never silently flatten a destination.
 for(const pool of [source.filter(s=>s.token===target.token),source.filter(s=>part(s.token)===part(target.token)),source.filter(s=>role(s.token)===role(target.token)),source]){
  if(pool.length){const match=uniform(pool,key);if(match)return match;
   // This is the most-specific matching pool, and it disagrees.
   return undefined;}
 }
}
function applyChild(n:Node,key:ChildKey,value:unknown){
 switch(key){
  case 'childColor':n.color=value as Node['color'];break;
  case 'childGradient':n.fillGradient=structuredClone(value) as Node['fillGradient'];break;
  case 'childOutline':n.textOutline=structuredClone(value) as Node['textOutline'];break;
  case 'childFont':Object.assign(n,structuredClone(value));break;
 }
}
function applyMetric(n:Node,key:StyleKey,value:unknown){
 const v=structuredClone(value);
 switch(key){
  case 'graphStyle':case 'graphThickness':
   n.graphPresentation={...(n.graphPresentation??graphDefault(n.token)),[key==='graphStyle'?'style':'thickness']:v};break;
  case 'indicatorGradient':{
   const g=v as {legacy?:NonNullable<Node['indicator']>['gradient'];advanced?:Node['fillGradient']};
   n.indicator={...(n.indicator??indicatorSettings(n.token)),gradient:g.legacy};n.fillGradient=g.advanced;break;
  }
  case 'indicatorTrackColor':case 'indicatorThickness':case 'indicatorRounded':case 'indicatorFillOpacity':case 'indicatorTrackOpacity':{
   const property={indicatorTrackColor:'trackColor',indicatorThickness:'thickness',indicatorRounded:'rounded',indicatorFillOpacity:'fillOpacity',indicatorTrackOpacity:'trackOpacity'}[key];
   n.indicator={...(n.indicator??indicatorSettings(n.token)),[property]:v};break;
  }
  case 'shapeFill':{
   const f=v as Pick<NonNullable<Node['shape']>,'fill'|'endColor'|'angle'>&{gradient?:Node['fillGradient']};
   n.shape={...(n.shape??shapeDefault()),fill:f.fill,endColor:f.endColor,angle:f.angle};n.fillGradient=f.gradient;break;
  }
  case 'customTextOpacity':n.customText={...(n.customText??textDefault()),opacity:v as number};break;
  default:Object.assign(n,{[key]:v});break;
 }
}
export function pasteElementStyle(l:Layout,c:ElementStyleClipboard,ids:readonly string[],keys:readonly StyleKey[]):Layout{
 const allowed=[...new Set(keys)].filter(k=>elementStyleFields(l,c,ids).some(f=>f.key===k));
 const targets=[...new Set(ids)].filter(id=>canPasteElementStyle(l,id,c));
 if(!allowed.length||!targets.length)return l;
 const next=structuredClone(l);
 const source=find(l.root,c.sourceId);
 const protectedIds=c.kind==='group'?new Set([...c.children.map(n=>n.id),...(source?flatten(source).map(n=>n.id):[])]):new Set<string>();
 for(const id of targets){
  const n=find(next.root,id)!;
  for(const key of allowed){
   if(c.kind==='metric'){if(!equal(metricValue(n,key),c.values[key]))applyMetric(n,key,c.values[key]);continue;}
   if(groupStyleFields.some(f=>f.key===key)){Object.assign(n,{[key]:structuredClone(c.group.values[key as GroupStyleKey])});continue;}
   for(const target of flatten(n).filter(t=>t.kind==='metric'&&isTextMetric(t.token)&&!protectedIds.has(t.id))){
    const match=matchedChild(c.children,target,key as ChildKey);
    if(match)applyChild(target,key as ChildKey,match.value);
   }
  }
 }
 return equal(l,next)?l:next;
}
function display(key:StyleKey,value:unknown):string{
 if(value===undefined)return key.toLowerCase().includes('gradient')||key.toLowerCase().includes('outline')?'None':'Inherited';
 if(value===null)return 'None';
 if(typeof value==='boolean')return value?'On':'Off';
 if(typeof value==='number')return String(value)+(key.toLowerCase().includes('opacity')?'%':key==='iconRotation'?'°':'');
 if(typeof value==='string')return value?(value.startsWith('#')?value.toUpperCase():value):'Use plugin color';
 const v=value as {type?:string;colors?:unknown[];color?:string;width?:number;legacy?:unknown;advanced?:unknown;fill?:string;gradient?:unknown};
 if(v.type&&v.colors)return v.type+' · '+v.colors.length+' colors';
 if(v.color&&typeof v.width==='number')return v.color.toUpperCase()+' · '+v.width+' px';
 if(key==='indicatorGradient')return v.advanced||v.legacy?'Gradient':'Solid';
 if(key==='shapeFill')return v.fill??'Solid';
 if(key==='childFont')return 'Font settings';
 return 'Style';
}
export function elementStyleValue(c:ElementStyleClipboard,key:StyleKey):string{
 if(c.kind==='metric')return display(key,c.values[key]);
 if(groupStyleFields.some(f=>f.key===key))return groupStyleValue(c.group,key as GroupStyleKey);
 const matched=uniform(c.children,key as ChildKey);
 return matched?display(key,matched.value):'Matched by reading';
}
