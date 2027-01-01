import {useEffect,useLayoutEffect,useRef,useState,useMemo} from "react";
import {DialogButton,Focusable} from "@decky/ui";
import {FiMoreHorizontal,FiCheck,FiMonitor,FiChevronDown,FiChevronRight} from "react-icons/fi";
import type {ClawController} from "../controller";
import {initialData,ModularHud} from "../modular/Hud";
import {preset, type Layout} from "../modular/model";
import {scene} from "../modular/scene";
import {previewFontCSS} from "../modular/preview-fonts";
import {advancedStatus,watchAdvancedStatus} from "../modular/AdvancedOverlay";
import {designName} from "../modular/design-name";

// Show an enlarged schematic with the real anchor, preserving room for offsets.
function Thumbnail({layout,settings}:{layout:Layout;settings:ClawController['settings']}){
 const host=useRef<HTMLDivElement>(null);
 const [scale,resize]=useState(.2);
 useLayoutEffect(()=>{
   const el=host.current, hud=el?.querySelector<HTMLElement>('.modular-hud');
   if(!el||!hud)return;
   const measure=()=>{
     if(!el.clientWidth||!hud.offsetWidth||!hud.offsetHeight)return;
     const w=hud.offsetWidth+Math.abs(layout.x)*(layout.anchor.endsWith('center')?2:1);
     const h=hud.offsetHeight+Math.abs(layout.y)*(layout.anchor.startsWith('center-')?2:1);
     resize(Math.min(.7,el.clientWidth/w,el.clientHeight/h));
   };
   measure();
   if(typeof ResizeObserver==='undefined')return;
   const observer=new ResizeObserver(measure);observer.observe(el);observer.observe(hud);
   return ()=>observer.disconnect();
 },[layout]);
 return <div className="cm-thumb" style={{backgroundImage:'url('+scene+')'}} aria-label="Overlay preview with sample readings">
   <div ref={host} style={{position:'absolute',inset:6}}>
    <div style={{position:'relative',width:100/scale+'%',height:100/scale+'%',transform:'scale('+scale+')',transformOrigin:'top left'}}>
     <ModularHud layout={layout} settings={{...settings,enabled:true}} data={initialData} editing={false} selected="" onSelect={()=>{}}/>
    </div>
   </div>
   <span className="bo-preview-label" aria-hidden="true">Preview</span>
 </div>
}
function usePreviewLayout(s:ClawController['settings']){
 return useMemo<Layout>(()=>{
   if(s.modular_enabled&&s.modular_layout)return s.modular_layout;
   const legacy=preset(s.hud_orientation,s);
   return {...legacy,anchor:s.hud_position,x:Math.max(0,s.offset_x),y:s.hud_position.startsWith('center-')?s.offset_y:Math.max(0,s.offset_y),paddingX:s.padding_x,paddingY:s.padding_y};
 },[s]);
}
export function OverlayCard({vm}:{vm:ClawController}){
 const {settings:s,ready,connecting}=vm;
 const layout=usePreviewLayout(s);
 const name=vm.loadedPreset&&s.active_style?vm.styleTitle(s.active_style):designName(layout);
 return <>
  <style>{previewFontCSS}</style>
  <DialogButton className="cm-power" aria-pressed={s.enabled} disabled={!ready} onClick={()=>vm.update({enabled:!s.enabled})}>
    <span>Performance overlay<small><span className="bo-dot" data-connected={ready}/>{ready?'Connected':connecting?'Connecting…':'Disconnected'}</small></span>
    <span className="cm-switch" aria-hidden="true"/>
  </DialogButton>
  <div className="cm-current">
    <div><small>{s.enabled?'Active overlay':'Overlay off'}</small><strong>{name}{vm.presetDirty?' · modified':''}</strong></div>
    {ready&&s.enabled&&<span className="bo-active"><FiCheck aria-hidden="true"/>Active</span>}
    <DialogButton aria-label="Overlay actions" aria-expanded={vm.openSection==='overlay'} onClick={()=>vm.toggleSection('overlay')}><FiMoreHorizontal/></DialogButton>
  </div>
  {ready&&<Thumbnail layout={layout} settings={s}/>}
 </>
}


// Renderer choice and status remain available in the main overlay page,
// but the explicit selector opens only when requested.
export function RendererCard({vm}:{vm:ClawController}){
 const {settings:s,ready}=vm;
 const layout=usePreviewLayout(s);
 const [open,setOpen]=useState(false);
 const [runtimeStatus,setRuntimeStatus]=useState(advancedStatus);
 useEffect(()=>watchAdvancedStatus(setRuntimeStatus),[]);
 return <div className="cm-section" data-section="renderer">
  <div className="claw-accordion-header bo-renderer-header">
   <DialogButton aria-expanded={open} onClick={()=>setOpen(!open)}>
    <span className="claw-accordion-icon"><FiMonitor/></span>
    <strong>Renderer</strong><small>{s.renderer_mode==='advanced'?'Advanced':'Native'}</small>
    {open?<FiChevronDown/>:<FiChevronRight/>}
   </DialogButton>
  </div>
  {open&&<div className="cm-drawer">
    <Focusable flow-children="row" className="bo-renderer-options">
      <DialogButton disabled={!ready} aria-pressed={s.renderer_mode!=='advanced'} onClick={()=>vm.update({renderer_mode:"native"})}>Native</DialogButton>
      <DialogButton disabled={!ready} aria-pressed={s.renderer_mode==='advanced'} onClick={()=>vm.update({renderer_mode:"advanced",modular_enabled:true,modular_layout:layout})}>Advanced (beta)</DialogButton>
    </Focusable>
    {s.renderer_mode==='advanced'&&<small className="bo-runtime">{runtimeStatus}<br/>HTML/SVG overlay · same launch command. Native fallback if unavailable.</small>}
  </div>}
 </div>
}
