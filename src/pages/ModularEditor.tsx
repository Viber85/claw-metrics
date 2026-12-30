import {FiEdit} from 'react-icons/fi';
import {useEffect,useState} from 'react';
import {callable,openFilePicker,FileSelectionType} from '@decky/api';
import {ConfirmModal,DialogButton,Field,PanelSectionRow,showModal} from '@decky/ui';
import {preset as fromSettings} from '../modular/model';

import {openEditorPage,editorRouteAvailable} from '../modular/editor-page';
import {validate, type Layout} from '../modular/model';
import type {ClawController} from '../controller';

const importLayout=callable<[string],any>('import_overlay_design');
const exportDesign=callable<[],{path:string}>('export_overlay_design');
const previousDesign=callable<[],any>('get_previous_overlay_design');
const getInfo=callable<[],{home:string}>('get_modular_info');
export function ModularEditor({vm}:{vm:ClawController}){
 const {settings,ready,update}=vm;const [busy,Busy]=useState(false),[message,Message]=useState(''),[home,Home]=useState('/home');
 useEffect(()=>{if(ready)void getInfo().then(v=>Home(v.home)).catch(()=>{});},[ready]);
 const canEdit=ready&&vm.info?.layout_spacing_supported!==false&&editorRouteAvailable();
 const doc=settings.modular_layout;
 const openBuilder=(layout:Layout,imported:Record<string,any>={},preferFree=false)=>{
  openEditorPage({initial:layout,preferFree,settings:{...settings,...imported},
   onSaveStyle:async(slot,value,appearance,name)=>{
    const ok=await vm.savePreset(slot,{modular_layout:value,modular_enabled:true,...imported,...appearance},name);
    if(!ok)throw new Error('Style was not saved. Try again.');
    const current=vm.current.current;
    return {presets:current.style_presets,names:current.style_names};
   },
   onApply:async(value,appearance,slot)=>{
    // The routed page has already unmounted at this point. Do not claim
    // Apply succeeded until Decky confirms the new live settings were written.
    const ok=await update({modular_layout:value,modular_enabled:true,...imported,...appearance,active_style:slot||null});
    if(!ok)throw new Error('Apply layout could not be saved. The previous live overlay remains active.');
   }});
 };
 const begin=()=>{
   if(doc){openBuilder(doc);return}
   const draft=fromSettings(settings.hud_orientation||'horizontal',settings);
   draft.anchor=settings.hud_position||'top-left';
   draft.x=Math.max(0,settings.offset_x||0);
   draft.y=draft.anchor.startsWith('center-')?settings.offset_y:Math.max(0,settings.offset_y||0);
   draft.paddingX=settings.padding_x;draft.paddingY=settings.padding_y;
   openBuilder(draft,{},true);
 };
 const action=async(fn:()=>Promise<void>)=>{Busy(true);Message('');try{await fn()}catch(error){Message(String(error))}finally{Busy(false)}};
 return <>
  {vm.openSection==='overlay'&&<div className="cm-actions">
  <PanelSectionRow><div className="claw-modular-actions"><DialogButton disabled={!canEdit||busy} onClick={()=>void action(async()=>{let file;try{file=await openFilePicker(FileSelectionType.FILE,home,true,true,undefined,['json'],false,false)}catch(error){if(String(error)==='User canceled'||String(error)==='Error: User canceled')return;throw error}const path=file?.realpath||file?.path;if(!path)return;if(!/\.json$/i.test(file.path||path)){Message('Open a folder, then select a .json file. Do not select the folder itself.');return}const value=await importLayout(path);openBuilder(validate(value.layout),value.appearance);Message('Design opened for preview. Apply layout to save it, or Cancel to keep the current overlay.')})}>Import JSON</DialogButton><DialogButton disabled={!canEdit||busy||!doc} onClick={()=>void action(async()=>{const value=await exportDesign();Message('Design exported to '+value.path)})}>Export JSON</DialogButton></div></PanelSectionRow>
  <PanelSectionRow><DialogButton style={{width:"100%",marginBottom:10}} disabled={!canEdit||busy} onClick={()=>void action(async()=>{const value=await previousDesign();const dialog=showModal(<ConfirmModal strTitle="Restore previous design?" strDescription="Restore the design saved before your last appearance or layout change?" strOKButtonText="Restore" strCancelButtonText="Cancel" onCancel={()=>dialog.Close()} onOK={()=>{dialog.Close();void dialog.ClosedPromise.then(()=>update(value));}}/>);})}>Previous design</DialogButton></PanelSectionRow>
  </div>}
  <DialogButton data-claw-builder-open className="cm-open" disabled={!canEdit||busy} onClick={begin}><FiEdit/>Open editor</DialogButton>
  {!editorRouteAvailable()&&<PanelSectionRow><Field label="Editor navigation unavailable" description="Decky could not register the editor page. Restart Decky Loader before opening the editor."/></PanelSectionRow>}
  {vm.info?.layout_spacing_supported===false&&ready&&<PanelSectionRow><Field label="Native renderer unavailable" description="Reinstall this plugin version to restore its bundled renderer."/></PanelSectionRow>}
  {message&&<PanelSectionRow><div role="status" style={{overflowWrap:'anywhere',fontSize:12,padding:'6px 0'}}>{message}</div></PanelSectionRow>}
 </>;
}
