// SPDX-License-Identifier: GPL-3.0-only
// Clipboard is editor-only. Store explicit values (including unset/inherited
// values), not references to the original group or its descendants.
import {find,type Layout,type Node} from './model';
export const groupStyleFields=[
 {key:'background',label:'Background color'},
 {key:'backgroundGradient',label:'Background gradient'},
 {key:'opacity',label:'Background opacity'},
 {key:'cornerRadius',label:'Corner radius'},
 {key:'backgroundSkew',label:'Background skew'},
 {key:'outline',label:'Outline'},
 {key:'outlineColor',label:'Outline color'},
 {key:'outlineWidth',label:'Outline thickness'},
 {key:'outlineOpacity',label:'Outline opacity'},
 {key:'fontWeight',label:'Font weight'},
] as const;
export type GroupStyleKey=typeof groupStyleFields[number]['key'];
type StyleValues=Pick<Node,GroupStyleKey>;
export type GroupStyleClipboard={sourceId:string;sourceName:string;values:StyleValues};
export function copyGroupStyle(l:Layout,id:string):GroupStyleClipboard|null{
 const n=find(l.root,id);if(!n||n.kind!=='group'||id===l.root.id)return null;
 return {sourceId:id,sourceName:n.name,values:{background:n.background,backgroundGradient:n.backgroundGradient&&structuredClone(n.backgroundGradient),opacity:n.opacity,cornerRadius:n.cornerRadius,backgroundSkew:n.backgroundSkew,outline:n.outline,outlineColor:n.outlineColor,outlineWidth:n.outlineWidth,outlineOpacity:n.outlineOpacity,fontWeight:n.fontWeight}};
}
export function canPasteGroupStyle(l:Layout,id:string,clipboard:GroupStyleClipboard):boolean{
 const n=find(l.root,id);return !!n&&n.kind==='group'&&id!==l.root.id&&id!==clipboard.sourceId;
}
export function pasteGroupStyle(l:Layout,clipboard:GroupStyleClipboard,ids:readonly string[],keys:readonly GroupStyleKey[]):Layout{
 const allowed=[...new Set(keys)].filter(k=>groupStyleFields.some(f=>f.key===k));
 const targets=[...new Set(ids)].filter(id=>canPasteGroupStyle(l,id,clipboard));
 if(!allowed.length||!targets.length)return l;
 if(!targets.some(id=>allowed.some(k=>JSON.stringify(find(l.root,id)![k])!==JSON.stringify(clipboard.values[k]))))return l;
 const next=structuredClone(l);
 for(const id of targets){
  const n=find(next.root,id)!;
  // Undefined clears a local override, restoring the model's normal default
  // or inheritance. Never copy geometry, data, visibility, lock or children.
  for(const key of allowed)Object.assign(n,{[key]:structuredClone(clipboard.values[key])});
 }
 return next;
}
export function groupStyleValue(c:GroupStyleClipboard,key:GroupStyleKey):string{
 const v=c.values[key];
 switch(key){
  case 'background':return v?String(v).toUpperCase():'None';
  case 'backgroundGradient':return c.values.backgroundGradient?c.values.backgroundGradient.type+' · '+c.values.backgroundGradient.colors.length+' colors':'Solid / none';
  case 'opacity':return v+'%';
  case 'cornerRadius':return v===undefined?'Automatic':v+' px';
  case 'backgroundSkew':return (v??0)+'°';
  case 'outline':return v?'On':'Off';
  case 'outlineColor':return v?String(v).toUpperCase():'Default';
  case 'outlineWidth':return (v??1)+' px';
  case 'outlineOpacity':return (v??100)+'%';
  case 'fontWeight':return v?String(v)[0].toUpperCase()+String(v).slice(1):'Inherited';
 }
}
