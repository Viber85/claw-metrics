import {LEGACY_REFERENCE_WIDTH,LEGACY_REFERENCE_HEIGHT,type Layout} from './model';
export type Resolution={width:number;height:number};
export function designResolution(layout:Layout):Resolution{
 return {width:layout.referenceWidth??LEGACY_REFERENCE_WIDTH,height:layout.referenceHeight??LEGACY_REFERENCE_HEIGHT};
}
// Fit a single proportional design scale into the render viewport. Matching
// aspect ratios preserve fractions exactly; changing ratio preserves fit and
// anchor without stretching. The authoritative document is never modified.
export function resolutionScale(layout:Layout,viewport:Resolution):number{
 if(layout.autoScale===false||!Number.isFinite(viewport.width)||!Number.isFinite(viewport.height)||viewport.width<=0||viewport.height<=0)return 1;
 const ref=designResolution(layout);return Math.min(viewport.width/ref.width,viewport.height/ref.height);
}
export function logicalResolution(layout:Layout,viewport:Resolution){
 const scale=resolutionScale(layout,viewport);
 return {scale,width:viewport.width/scale,height:viewport.height/scale};
}
