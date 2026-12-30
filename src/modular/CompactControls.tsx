// SPDX-License-Identifier: GPL-3.0-only
// Compact full-screen inspector controls. Use the existing Decky context menu,
// modal and focus primitives without the oversized Quick Access Item wrapper.
import {useRef,useState,type ReactNode} from 'react';
import {ConfirmModal,DialogButton,Focusable,Menu,MenuItem,TextField,showContextMenu,showModal} from '@decky/ui';
import {FiCheck,FiChevronDown,FiMinus,FiPlus} from 'react-icons/fi';
import {LayoutSliderField} from '../components/LayoutSliderField';

type Choice={data:string;label:ReactNode};
export function CompactSelect({label,value,options,onChange,disabled=false}:{label:string;value:string;options:Choice[];onChange:(value:string)=>void;disabled?:boolean}){
 const ref=useRef<HTMLDivElement>(null);
 const current=options.find(o=>o.data===value);
 const open=()=>{
  const anchor=ref.current?.querySelector<HTMLElement>('button,.DialogButton')??ref.current;
  if(!anchor||disabled)return;
  let menu:ReturnType<typeof showContextMenu>|undefined;
  const close=()=>{menu?.Hide();anchor.ownerDocument.defaultView?.setTimeout(()=>anchor.focus(),0)};
  menu=showContextMenu(<Menu label={label} onCancel={close}>
   {options.map(o=><MenuItem key={o.data} selected={o.data===value} onSelected={()=>{close();if(o.data!==value)onChange(o.data)}}>{o.label}</MenuItem>)}
  </Menu>,anchor,{bFitToWindow:true,bShiftToFitWindow:true});
 };
 return <div ref={ref} className="cm-compact-wrap"><DialogButton className="cm-compact-row cm-compact-select" disabled={disabled} aria-label={label} onClick={open}>
  <span className="cm-compact-label">{label}</span><span className="cm-compact-value">{current?.label??value}<FiChevronDown aria-hidden="true"/></span>
 </DialogButton></div>;
}
export function CompactToggle({label,checked,onChange,disabled=false}:{label:string;checked:boolean;onChange:(checked:boolean)=>void;disabled?:boolean}){
 return <DialogButton className="cm-compact-row cm-compact-toggle" aria-label={label} aria-pressed={checked} disabled={disabled} onClick={()=>onChange(!checked)}>
  <span className="cm-compact-label">{label}</span><span className="cm-compact-check" data-checked={checked} aria-hidden="true">{checked&&<FiCheck/>}</span>
 </DialogButton>;
}
export function stepNumber(value:number,delta:number,min:number,max:number,step:number){
 const places=Math.min(6,Math.max(0,(String(step).split('.')[1]||'').length,(String(min).split('.')[1]||'').length));
 const next=Number((value+delta*step).toFixed(places));
 return Math.max(min,Math.min(max,next));
}
function NumberDialog({label,value,min,max,step,onConfirm,close}:{label:string;value:number;min:number;max:number;step:number;onConfirm:(value:number)=>void;close:()=>void}){
 const [draft,setDraft]=useState(String(value));
 const parsed=draft.trim()===''?NaN:Number(draft);
 const valid=Number.isFinite(parsed)&&parsed>=min&&parsed<=max;
 const apply=()=>{if(!valid)return;onConfirm(parsed);close()};
 return <ConfirmModal strTitle={label} strOKButtonText="Set" strCancelButtonText="Cancel" onOK={apply} onCancel={close}>
  <TextField aria-label={label+' exact value'} label={label} value={draft} onChange={e=>setDraft(e.target.value)}/>
  <div style={{fontSize:13,marginBottom:8}}>Range: {min} – {max}</div>
  {valid&&max>min&&<LayoutSliderField label="Adjust value" min={min} max={max} step={step} value={parsed} onChange={v=>setDraft(String(v))}/>}
  {!valid&&<div role="alert">Enter a number within the range.</div>}
 </ConfirmModal>
}
export function CompactNumber({label,value,min,max,step=1,onChange,disabled=false}:{label:string;value:number;min:number;max:number;step?:number;onChange:(value:number)=>void;disabled?:boolean}){
 const locked=disabled||max<=min;
 const move=(delta:number)=>{const next=stepNumber(value,delta,min,max,step);if(!locked&&next!==value)onChange(next)};
 const exact=()=>{if(locked)return;const modal=showModal(<NumberDialog label={label} value={value} min={min} max={max} step={step} onConfirm={onChange} close={()=>modal.Close()}/>,undefined,{bNeverPopOut:true})};
 return <Focusable flow-children="row" className="cm-compact-row cm-compact-number">
  <span className="cm-compact-label">{label}</span>
  <Focusable flow-children="row" className="cm-compact-step" aria-label={label}>
   <DialogButton aria-label={label+' decrease'} aria-disabled={locked||value<=min} disabled={locked} onClick={()=>move(-1)}><FiMinus/></DialogButton>
   <DialogButton className="cm-compact-number-value" aria-label={label+' exact value'} disabled={locked} onClick={exact}>{value}</DialogButton>
   <DialogButton aria-label={label+' increase'} aria-disabled={locked||value>=max} disabled={locked} onClick={()=>move(1)}><FiPlus/></DialogButton>
  </Focusable>
 </Focusable>
}
function TextDialog({label,value,maxLength,onConfirm,close}:{label:string;value:string;maxLength:number;onConfirm:(value:string)=>void;close:()=>void}){
 const [draft,setDraft]=useState(value);
 return <ConfirmModal strTitle={label} strOKButtonText="Set" strCancelButtonText="Cancel" onCancel={close} onOK={()=>{onConfirm(draft);close()}}>
  <TextField label={label} aria-label={label+' text'} value={draft} onChange={e=>setDraft(e.target.value.slice(0,maxLength))}/>
 </ConfirmModal>
}
export function CompactText({label,value,maxLength=80,onChange,disabled=false}:{label:string;value:string;maxLength?:number;onChange:(value:string)=>void;disabled?:boolean}){
 const open=()=>{const modal=showModal(<TextDialog label={label} value={value} maxLength={maxLength} onConfirm={onChange} close={()=>modal.Close()}/>,undefined,{bNeverPopOut:true})};
 return <DialogButton className="cm-compact-row cm-compact-text" aria-label={label} disabled={disabled} onClick={open}>
  <span className="cm-compact-label">{label}</span><span className="cm-compact-value">{value||'—'}<FiChevronDown aria-hidden="true"/></span>
 </DialogButton>;
}
