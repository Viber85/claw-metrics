// SPDX-License-Identifier: GPL-3.0-only
// Experimental separate Steam composition; native game HUD remains fallback.
import {useEffect,useRef,useState,Component,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {callable} from '@decky/api';
import {findSP,findModuleChild,Router} from '@decky/ui';
import type {Settings} from '../controller';
import {ModularHud} from './Hud';
import {previewFontCSS} from './preview-fonts';
import {logicalResolution} from './resolution';
import type {Layout} from './model';

type Sample={source:number;identity:string;at:number;readings:Record<string,string>;graphs:Record<string,number[]>};
type Result={active:boolean;sample?:Sample;settings?:Settings;revision?:string};
const snapshot=callable<[string,number|null,string],Result>('get_advanced_snapshot');
type CompositionStore={
 AddMinimumCompositionStateRequest:(level:number,name:string)=>void;
 RemoveMinimumCompositionStateRequest:(level:number,name:string)=>void;
};
type MainWindow={m_locationPathname?:string;CompositionStateStore?:CompositionStore;m_CompositionStateStore?:CompositionStore;BrowserWindow?:Window};
type CompositionHook=(level:number)=>unknown;
let fallbackHook:CompositionHook|null|undefined;
function getCompositionHook():CompositionHook|null {
 if(fallbackHook!==undefined)return fallbackHook;
 try{
  fallbackHook=findModuleChild((module:Record<string,unknown>)=>{
   for(const candidate of Object.values(module??{})){
    if(typeof candidate!=='function')continue;
    const source=Function.prototype.toString.call(candidate);
    if(['AddMinimumCompositionStateRequest','ChangeMinimumCompositionStateRequest','RemoveMinimumCompositionStateRequest'].every(value=>source.includes(value))&&!source.includes('m_mapCompositionStateRequests'))return candidate as CompositionHook;
   }
   return undefined;
  })??null;
 }catch{fallbackHook=null}
 return fallbackHook??null;
}
function steamMain():MainWindow|undefined {
 return (globalThis as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance;
}
export function gameContext(focus:number|null=null){
 try{
  const raw=Number(Router?.MainRunningApp?.appid??0),appid=String(raw>>>0);
  const main=steamMain();
  if(!raw||!(main?.m_locationPathname?.startsWith('/apprunning')||(focus!==null&&(focus>>>0)===(raw>>>0))))return null;
  const store=main?.CompositionStateStore??main?.m_CompositionStateStore;
  const doc=(findSP()?.document??main?.BrowserWindow?.document);
  if(!doc?.body||doc.querySelector('.FullModalOverlay .ModalOverlayContent.active .GenericDialogBase'))return null;
  const valid=store&&typeof store.AddMinimumCompositionStateRequest==='function'&&typeof store.RemoveMinimumCompositionStateRequest==='function';
  const hook=valid?null:getCompositionHook();
  if(!valid&&!hook)return null;
  return {appid,store:valid?store:null,hook,doc};
 }catch{return null}
}
const name='ClawMetricsAdvanced';
let currentStatus='Waiting for a running game';
const listeners=new Set<(status:string)=>void>();
export function advancedStatus(){return currentStatus}
export function watchAdvancedStatus(listener:(status:string)=>void){
 listeners.add(listener);listener(currentStatus);
 return ()=>{listeners.delete(listener)};
}
function reportStatus(status:string){
 if(status===currentStatus)return;
 currentStatus=status;
 listeners.forEach(listener=>listener(status));
}
function CompositionRequest({hook,ready}:{hook:CompositionHook;ready:()=>void}){
 hook(1);
 useEffect(ready,[hook]);
 return null;
}
class OverlayBoundary extends Component<{children:ReactNode;failed:()=>void},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(){this.props.failed()}
 render(){return this.state.failed?null:this.props.children}
}
// Steam UI composition stays at its own viewport resolution even when a
// game changes internal render size. Observe this actual host, not game or
// screen dimensions; CSS scales the authored SVG/text as vectors.
function ResolutionHud({layout,settings,sample,host}:{layout:Layout;settings:Settings;sample:Sample;host:HTMLElement}){
 const read=()=>({width:host.clientWidth||host.ownerDocument.defaultView?.innerWidth||1920,height:host.clientHeight||host.ownerDocument.defaultView?.innerHeight||1200});
 const [,setViewport]=useState(read);
 useEffect(()=>{
  const update=()=>{const v=read();setViewport(old=>old.width===v.width&&old.height===v.height?old:v)};
  update();const win=host.ownerDocument.defaultView;win?.addEventListener('resize',update);
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(update);observer?.observe(host);
  return ()=>{observer?.disconnect();win?.removeEventListener('resize',update)};
 },[host]);
 // Read the current composition surface on each telemetry frame as well.\n // A hidden or throttled CEF surface may defer ResizeObserver notifications.\n const logical=logicalResolution(layout,read());
 return <div data-resolution-scale={logical.scale} style={{position:'absolute',top:0,left:0,width:logical.width,height:logical.height,transform:'scale('+logical.scale+')',transformOrigin:'top left'}}>
   <ModularHud layout={layout} settings={settings} data={{liveReadings:sample.readings,liveGraphs:sample.graphs}} selected="" onSelect={()=>{}} editing={false}/>
 </div>;
}
export function AdvancedOverlay(){
 const [frame,setFrame]=useState<{sample:Sample;settings:Settings;host:HTMLElement;hook:CompositionHook|null}|null>(null);
 const mounted=useRef<number|null>(null),compositionReady=useRef(false),focus=useRef<number|null>(null),failed=useRef(false);
 const state=useRef<{host:HTMLElement;store:CompositionStore|null;hook:CompositionHook|null;appid:string}|null>(null);
 // Only a committed React frame can acknowledge drawing to the native HUD.
 useEffect(()=>{mounted.current=frame?.sample.source??null},[frame?.sample.source]);
 useEffect(()=>{
  let stopped=false,pending=false,revision='',settings:Settings|undefined,request=0;
  let timer:ReturnType<typeof setTimeout>;
  const release=()=>{
   compositionReady.current=false;mounted.current=null;revision='';settings=undefined;
   const previous=state.current;state.current=null;
   if(previous){try{previous.store?.RemoveMinimumCompositionStateRequest(1,name)}catch{}previous.host.remove()}
   if(!stopped)setFrame(null);
  };
  const poll=async()=>{
   if(stopped||pending)return;
   const context=failed.current?null:gameContext(focus.current);
   if(!context){release();reportStatus(failed.current?'Native fallback · composition error':'Waiting for game / Steam composition');timer=setTimeout(poll,750);return}
   if(state.current&&(state.current.appid!==context.appid||state.current.store!==context.store||state.current.hook!==context.hook||state.current.host.ownerDocument!==context.doc))release();
   pending=true;
   const serial=++request;
   const timeout=setTimeout(()=>{if(serial===request){request++;pending=false;release();reportStatus('Native fallback · connection timed out');if(!stopped)timer=setTimeout(poll,750)}},1600);
   try{
    const response=await snapshot(context.appid,compositionReady.current?mounted.current:null,revision);
    if(stopped||serial!==request)return;
    const now=gameContext(focus.current);
    if(!now||now.appid!==context.appid||!response.active||!response.sample){release();reportStatus('Native fallback · waiting for live telemetry');return}
    if(response.settings)settings=response.settings;
    revision=response.revision??'';
    if(!settings?.modular_layout||!settings.enabled||settings.renderer_mode!=='advanced'){release();return}
    if(!state.current){
      const host=context.doc.createElement('div');host.id='claw-metrics-advanced';
      Object.assign(host.style,{position:'fixed',inset:'0',pointerEvents:'none',zIndex:'2147482900',overflow:'hidden',contain:'strict'});
      context.doc.body.appendChild(host);
      try{if(context.store){context.store.AddMinimumCompositionStateRequest(1,name);compositionReady.current=true}}catch{host.remove();release();return}
      state.current={host,store:context.store,hook:context.hook,appid:context.appid};
    }
    setFrame({sample:response.sample,settings,host:state.current.host,hook:state.current.hook});
    reportStatus(compositionReady.current&&mounted.current===response.sample.source?'Advanced · live HTML/SVG':'Starting Advanced layer…');
   }catch{if(serial===request){release();reportStatus('Native fallback · connection unavailable')}}
   finally{clearTimeout(timeout);if(serial===request){pending=false;if(!stopped)timer=setTimeout(poll,state.current?350:1500)}}
  };
  let subscription:{unregister?:()=>void}|undefined;
  try{subscription=(globalThis as any).SteamClient?.System?.UI?.RegisterForFocusChangeEvents?.((event:any)=>{
   if(typeof event?.focusedApp?.appid==='number')focus.current=event.focusedApp.appid;
  })}catch{}
  void poll();
  return ()=>{stopped=true;clearTimeout(timer);request++;release();try{subscription?.unregister?.()}catch{}};
 },[]);
 if(!frame)return null;
 return createPortal(<OverlayBoundary failed={()=>{failed.current=true;compositionReady.current=false;mounted.current=null}}>{frame.hook&&<CompositionRequest hook={frame.hook} ready={()=>{compositionReady.current=true}}/>}<style>{previewFontCSS}{'#claw-metrics-advanced .modular-hud{width:max-content}#claw-metrics-advanced .hud-node{white-space:nowrap;min-width:0;box-sizing:border-box}'}</style><ResolutionHud layout={frame.settings.modular_layout!} settings={frame.settings} sample={frame.sample} host={frame.host}/></OverlayBoundary>,frame.host);
}
