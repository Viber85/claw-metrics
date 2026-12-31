// SPDX-License-Identifier: GPL-3.0-only
// Only the editor draft migrates. Existing active/saved documents remain
// readable by their old renderer until the user applies/saves the new draft.
import {useEffect,useMemo,useRef,useState} from 'react';
import {DialogButton,Focusable} from '@decky/ui';
import {ModularHud,initialData} from './Hud';
import {convertMeasuredFree,measurableLegacy,needsFreeMigration,preserveLegacyRootPaint,readFreeBoxes} from './free-layout';
import {validate,type Layout} from './model';
import {previewFontCSS} from './preview-fonts';
import {themeCSS} from '../ui-theme';

export function FreeMigration({layout,settings,transparentNew,onDone,onCancel,topSafeInset=0}:{layout:Layout;settings:any;transparentNew:boolean;onDone:(value:Layout)=>void;onCancel:()=>void;topSafeInset?:number}){
 const visible=useRef<HTMLDivElement>(null),all=useRef<HTMLDivElement>(null);
 const callbacks=useRef({onDone});callbacks.current={onDone};
 const [failed,setFailed]=useState(false);
 const show=useMemo(()=>measurableLegacy(layout),[layout]),reveal=useMemo(()=>measurableLegacy(layout,true),[layout]);
 useEffect(()=>{
  const el=visible.current,hidden=all.current,win=el?.ownerDocument.defaultView;
  if(!el||!hidden||!win){setFailed(true);return}
  let stopped=false,timer:number|undefined,attempt=0,last='';
  const measure=()=>{
   if(stopped)return;
   try{
    const boxes=readFreeBoxes(el,1,true),allBoxes=readFreeBoxes(hidden,1,true),signature=JSON.stringify([boxes,allBoxes]);
    const converted=convertMeasuredFree(layout,boxes,true,allBoxes);
    // Wait for two matching passes: fitted legacy graph widths and bundled
    // fonts can update after the first DOM commit.
    if(last===signature&&!needsFreeMigration(converted)){
     callbacks.current.onDone(validate(preserveLegacyRootPaint(layout,converted,settings,transparentNew)));return;
    }
    last=signature;
   }catch{/* retry until fonts/geometry are available */}
   if(++attempt>=24){setFailed(true);return}
   timer=win.setTimeout(measure,50);
  };
  void (el.ownerDocument.fonts?.ready??Promise.resolve()).then(()=>{if(!stopped)timer=win.setTimeout(measure,50)});
  return()=>{stopped=true;if(timer!==undefined)win.clearTimeout(timer)};
 },[layout,settings,transparentNew]);
 const previewSettings={...settings,enabled:true};
 // Independent unscaled measurement surfaces. The second temporarily makes
 // every node visible to recover hidden group geometry without changing the
 // saved visibility or the measured positions of current visible children.
 const surface={position:'absolute' as const,left:0,top:0,width:32768,height:32768,visibility:'hidden' as const,pointerEvents:'none' as const,overflow:'hidden'};
 return <Focusable className="claw-theme cm-free-migration" flow-children="column" style={{position:'relative',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:12,minHeight:'100vh',paddingTop:topSafeInset,boxSizing:'border-box',background:'var(--bg)',color:'var(--ink)',overflow:'hidden'}}>
  <style>{themeCSS}</style><style>{previewFontCSS}</style>
  <div ref={visible} aria-hidden="true" style={surface}><ModularHud layout={show} settings={previewSettings} data={initialData} selected="" onSelect={()=>{}} editing={false}/></div>
  <div ref={all} aria-hidden="true" style={surface}><ModularHud layout={reveal} settings={previewSettings} data={initialData} selected="" onSelect={()=>{}} editing={false}/></div>
  <strong>{failed?'Overlay could not be opened safely':'Preparing overlay'}</strong>
  <small>{failed?'The original saved design has not changed. Cancel and reopen the editor.':'Preserving existing positions and appearance.'}</small>
  <DialogButton onClick={onCancel}>Cancel</DialogButton>
 </Focusable>;
}
