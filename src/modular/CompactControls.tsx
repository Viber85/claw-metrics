// SPDX-License-Identifier: GPL-3.0-only
// Compact full-screen inspector controls. Use the existing Decky context menu,
// modal and focus primitives without the oversized Quick Access Item wrapper.
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ConfirmModal,DialogButton,Focusable,GamepadButton,Menu,MenuItem,TextField,showContextMenu,showModal} from '@decky/ui';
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
// A single press changes precisely one step. Holding repeats at a bounded
// cadence. Keep the latest callback across renders and stop on loss of focus,
// release, pointer cancellation, unmount or a disabled control.
export function RepeatButton({label,disabled=false,atLimit=false,onStep,children}:{label:string;disabled?:boolean;atLimit?:boolean;onStep:()=>void;children:ReactNode}){
 const latest=useRef({onStep,disabled,atLimit});latest.current={onStep,disabled,atLimit};
 const hold=useRef<{kind:'pointer'|'pad'|'key';pointer?:number;timer?:number;win:Window;dispose:()=>void}|null>(null);
 const suppress=useRef(0);
 const stop=()=>{const h=hold.current;if(!h)return;hold.current=null;if(h.timer!==undefined)h.win.clearTimeout(h.timer);h.dispose();suppress.current=Date.now()+300};
 const begin=(kind:'pointer'|'pad'|'key',target:HTMLElement,pointer?:number)=>{
  if(hold.current||latest.current.disabled||latest.current.atLimit)return;
  const win=target.ownerDocument.defaultView;if(!win)return;
  const release=(e:PointerEvent)=>{if(hold.current?.kind==='pointer'&&e.pointerId===pointer)stop()};
  const visibility=()=>{if(target.ownerDocument.hidden)stop()};
  const dispose=()=>{win.removeEventListener('pointerup',release,true);win.removeEventListener('pointercancel',release,true);win.removeEventListener('blur',stop);target.ownerDocument.removeEventListener('visibilitychange',visibility)};
  const h={kind,pointer,win,dispose,timer:undefined as number|undefined};hold.current=h;
  win.addEventListener('pointerup',release,true);win.addEventListener('pointercancel',release,true);win.addEventListener('blur',stop);target.ownerDocument.addEventListener('visibilitychange',visibility);
  latest.current.onStep();
  const repeat=()=>{if(hold.current!==h)return;if(latest.current.disabled||latest.current.atLimit){stop();return}latest.current.onStep();h.timer=win.setTimeout(repeat,75)};
  h.timer=win.setTimeout(repeat,350);
 };
 useEffect(()=>()=>stop(),[]);
 useEffect(()=>{if(disabled||atLimit)stop()},[disabled,atLimit]);
 // Steam's DialogButton handles controller activation; intercept its explicit
 // press/release events to avoid counting the follow-up click twice.
 return <span className="cm-repeat-host" onBlur={stop} onLostPointerCapture={stop}
  onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();if(!e.repeat)begin('key',e.currentTarget)}}}
  onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();stop()}}}>
  <DialogButton className="cm-repeat-button" aria-label={label} aria-disabled={disabled||atLimit} disabled={disabled}
   onPointerDown={e=>{if(e.button!==0)return;const target=e.currentTarget as HTMLElement;if(!target)return;suppress.current=Date.now()+300;begin('pointer',target,e.pointerId);try{target.setPointerCapture(e.pointerId)}catch{}}}
   onPointerUp={stop} onPointerCancel={stop}
   onButtonDown={e=>{if(e.detail.button!==GamepadButton.OK)return;e.preventDefault();e.stopPropagation();if(!e.detail.is_repeat){suppress.current=Date.now()+300;begin('pad',(e.currentTarget??e.target) as HTMLElement)}}}
   onButtonUp={e=>{if(e.detail.button===GamepadButton.OK){e.preventDefault();e.stopPropagation();stop()}}}
   onGamepadBlur={stop} onOKButton={e=>{e.preventDefault();e.stopPropagation();if(!hold.current&&Date.now()>=suppress.current&&!latest.current.atLimit&&!latest.current.disabled){suppress.current=Date.now()+300;latest.current.onStep()}}}
   onClick={()=>{if(!hold.current&&Date.now()>=suppress.current&&!latest.current.atLimit&&!latest.current.disabled)latest.current.onStep()}}>{children}</DialogButton>
 </span>;
}
export function CompactNumber({label,value,min,max,step=1,onChange,disabled=false}:{label:string;value:number;min:number;max:number;step?:number;onChange:(value:number)=>void;disabled?:boolean}){
 const locked=disabled||max<=min;
 const move=(delta:number)=>{const next=stepNumber(value,delta,min,max,step);if(!locked&&next!==value)onChange(next)};
 const exact=()=>{if(locked)return;const modal=showModal(<NumberDialog label={label} value={value} min={min} max={max} step={step} onConfirm={onChange} close={()=>modal.Close()}/>,undefined,{bNeverPopOut:true})};
 return <Focusable flow-children="row" className="cm-compact-row cm-compact-number">
  <span className="cm-compact-label">{label}</span>
  <Focusable flow-children="row" className="cm-compact-step" aria-label={label}>
   <RepeatButton label={label+' decrease'} disabled={locked} atLimit={value<=min} onStep={()=>move(-1)}><FiMinus/></RepeatButton>
   <DialogButton className="cm-compact-number-value" aria-label={label+' exact value'} disabled={locked} onClick={exact}>{value}</DialogButton>
   <RepeatButton label={label+' increase'} disabled={locked} atLimit={value>=max} onStep={()=>move(1)}><FiPlus/></RepeatButton>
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
