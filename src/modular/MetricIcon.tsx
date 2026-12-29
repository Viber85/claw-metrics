// SPDX-License-Identifier: GPL-3.0-only
// Original 24-unit monoline symbols. The same paths generate the native
// drawing header, so the existing Native fallback needs no icon font.
import {metricIcons as geometry,type IconToken} from './icon-data';
export function MetricIcon({token,width,height,color='currentColor'}:{token:IconToken;width:number|string;height:number|string;color?:string}){
 const icon=geometry[token];
 return <svg data-metric-icon={token} role="img" aria-label={icon.label+' icon'} width={width} height={height} viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet" style={{display:'block',flexShrink:0}} fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
 {icon.paths.map((path,i)=><polyline key={i} points={path.map(p=>p.join(',')).join(' ')}/>)}
 </svg>;
}
