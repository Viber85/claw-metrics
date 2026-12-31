// SPDX-License-Identifier: GPL-3.0-only
// Work in full-precision HSV; persist only opaque 24-bit RGB. In particular,
// opening and confirming an arbitrary HEX value must not round its channels.
export type HSV = {h:number;s:number;v:number};
export type RGB = [number,number,number];
export type ColorPalette = {recent:string[];saved:string[]};
export const RECENT_LIMIT=8, SAVED_LIMIT=24;
export const COLOR_PALETTE_KEY='claw-metrics.color-palette.v1';
export const QUICK_COLORS=['F0F2F5','161820','30E5A0','37C9EF','8BDA62','B077DF','D76AB8','FFBD69'];
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function normalizeHex(value:unknown):string|null {
 if(typeof value!=='string')return null;
 const v=value.trim();
 return /^#?[0-9a-f]{6}$/i.test(v)?v.replace('#','').toUpperCase():null;
}
export function hexToRgb(hex:string):RGB {
 const clean=normalizeHex(hex)??'FFFFFF';
 return [0,2,4].map(i=>parseInt(clean.slice(i,i+2),16)) as RGB;
}
export function rgbToHex(rgb:RGB):string {
 return rgb.map(n=>Math.round(clamp(Number.isFinite(n)?n:0,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase();
}
export function hexToHsv(hex:string,previous?:HSV):HSV {
 const [r,g,b]=hexToRgb(hex).map(n=>n/255),v=Math.max(r,g,b),delta=v-Math.min(r,g,b);
 let h=previous?.h??0;
 if(delta>0){
  if(v===r)h=60*((g-b)/delta);
  else if(v===g)h=60*((b-r)/delta+2);
  else h=60*((r-g)/delta+4);
  h=(h+360)%360;
 }
 // Keep the intended hue when the colour is achromatic. Black also has no
 // recoverable saturation: retain it so moving brightness restores the hue.
 return {h,s:v>0?delta/v*100:previous?.s??0,v:v*100};
}
export function hsvToHex({h,s,v}:HSV):string {
 h=((h%360)+360)%360;s=clamp(s,0,100)/100;v=clamp(v,0,100)/100;
 const c=v*s,x=c*(1-Math.abs(h/60%2-1)),m=v-c;
 const rgb:RGB=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
 return rgbToHex(rgb.map(n=>(n+m)*255) as RGB);
}
function colors(value:unknown,limit:number):string[]{
 if(!Array.isArray(value))return [];
 const safe:string[]=[];
 for(const raw of value.slice(0,128)){
  const hex=normalizeHex(raw);if(hex&&!safe.includes(hex))safe.push(hex);
  if(safe.length>=limit)break;
 }
 return safe;
}
export function sanitizeColorPalette(value:unknown):ColorPalette {
 if(!value||typeof value!=='object')return {recent:[],saved:[]};
 const v=value as Partial<ColorPalette>;
 return {recent:colors(v.recent,RECENT_LIMIT),saved:colors(v.saved,SAVED_LIMIT)};
}
let memory:ColorPalette={recent:[],saved:[]};
export function readColorPalette():ColorPalette {
 try {
  const raw=globalThis.localStorage?.getItem(COLOR_PALETTE_KEY);
  if(raw!==null&&raw!==undefined&&raw.length<=4096)memory=sanitizeColorPalette(JSON.parse(raw));
 }catch{/* Steam popup origins may disallow storage; keep the session palette. */}
 return sanitizeColorPalette(memory);
}
export function writeColorPalette(value:ColorPalette):ColorPalette {
 memory=sanitizeColorPalette(value);
 try{globalThis.localStorage?.setItem(COLOR_PALETTE_KEY,JSON.stringify(memory))}catch{/* session fallback */}
 return sanitizeColorPalette(memory);
}
export function recentColor(palette:ColorPalette,hex:string):ColorPalette {
 const value=normalizeHex(hex);if(!value)return sanitizeColorPalette(palette);
 return {saved:palette.saved,recent:[value,...palette.recent.filter(x=>x!==value)].slice(0,RECENT_LIMIT)};
}
