// SPDX-License-Identifier: GPL-3.0-only
// Original 24-unit monoline symbols. The same paths generate the native
// drawing header, so the existing Native fallback needs no icon font.
import {metricIcons as geometry,type IconToken} from './icon-data';
import type {IconRotation} from './model';
type Orientation={rotation?:IconRotation;flipX?:boolean;flipY?:boolean};
const transform=({rotation=0,flipX=false,flipY=false}:Orientation)=>`translate(12 12) rotate(${rotation}) scale(${flipX?-1:1} ${flipY?-1:1}) translate(-12 -12)`;
import plugPaths from './plug-icon.json';
export {plugPaths};
const lines=(paths:readonly (readonly (readonly number[])[])[])=>paths.map((path,i)=><polyline key={i} points={path.map(p=>p.join(',')).join(' ')}/>);
export function PlugIcon(orientation:Orientation){return <svg aria-label="Charger connected" width=".8em" height="1em" viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet" style={{display:'block'}} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><g transform={transform(orientation)}>{lines(plugPaths)}</g></svg>}
export function MetricIcon({token,width,height,color='currentColor',...orientation}:{token:IconToken;width:number|string;height:number|string;color?:string}&Orientation){
 const icon=geometry[token];
 return <svg data-metric-icon={token} role="img" aria-label={icon.label+' icon'} width={width} height={height} viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet" style={{display:'block',flexShrink:0}} fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
 <g transform={transform(orientation)}>{lines(icon.paths)}</g>
 </svg>;
}
