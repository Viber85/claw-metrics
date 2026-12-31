// SPDX-License-Identifier: GPL-3.0-only
// Preview gesture geometry is view-only: no overlay layout/style writes.
export type Point={x:number;y:number};
export type PreviewView={zoom:number;world:Point;midpoint:Point};
export type PinchBasis={zoom:number;distance:number;world:Point};
export const MIN_PREVIEW_ZOOM=.1,MAX_PREVIEW_ZOOM=5;
const cap=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const center=(a:Point,b:Point):Point=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const span=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);

// The game origin is measured in client coordinates. This works even when
// the fitted (smaller) canvas is centered with auto margins.
export function beginPinch(zoom:number,gameOrigin:Point,a:Point,b:Point):PinchBasis{
 const mid=center(a,b);
 return {zoom,distance:Math.max(1,span(a,b)),world:{x:(mid.x-gameOrigin.x)/zoom,y:(mid.y-gameOrigin.y)/zoom}};
}
export function pinchView(base:PinchBasis,a:Point,b:Point):PreviewView{
 // Fit can be less than 10% in a very small window; allow that existing
 // fitted scale without jumping, but do not shrink below it.
 const min=Math.min(MIN_PREVIEW_ZOOM,base.zoom);
 return {zoom:cap(base.zoom*span(a,b)/base.distance,min,MAX_PREVIEW_ZOOM),world:base.world,midpoint:center(a,b)};
}
export function viewScroll(scroll:Point,gameOrigin:Point,view:PreviewView):Point{
 return {x:scroll.x+gameOrigin.x+view.world.x*view.zoom-view.midpoint.x,y:scroll.y+gameOrigin.y+view.world.y*view.zoom-view.midpoint.y};
}
