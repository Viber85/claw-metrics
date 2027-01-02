import React from 'react';
import {createRoot} from 'react-dom/client';
export const GamepadButton={OK:1,CANCEL:2,SECONDARY:3,OPTIONS:4,BUMPER_LEFT:5,BUMPER_RIGHT:6,DIR_UP:9,DIR_DOWN:10,DIR_LEFT:11,DIR_RIGHT:12};
export const DialogButton=({children,...p}:any)=><button {...p}>{children}</button>;
// Browser harness for the callback contract exposed by Decky's Focusable.
// It does not emulate Steam's native navigation engine.
export const Focusable=({children,'flow-children':flow,onButtonDown,onGamepadDirection,onCancelButton,onOKButton,onOptionsButton,onSecondaryButton,onGamepadFocus,onGamepadBlur,onOptionsActionDescription,onSecondaryActionDescription,onOKActionDescription,onCancelActionDescription,...p}:any)=>{
 const ref=React.useRef<HTMLDivElement>(null);
 React.useLayoutEffect(()=>{
   const el=ref.current;if(!el)return;
   const handlers:Record<string,((e:Event)=>void)|undefined>={
     'decky-button-down':onButtonDown,'decky-direction':onGamepadDirection,'decky-cancel':onCancelButton,
     'decky-ok':onOKButton,'decky-options':onOptionsButton,'decky-secondary':onSecondaryButton,
     'decky-focus':onGamepadFocus,'decky-blur':onGamepadBlur,
   };
   for(const [name,fn] of Object.entries(handlers))if(fn)el.addEventListener(name,fn);
   return()=>{for(const [name,fn] of Object.entries(handlers))if(fn)el.removeEventListener(name,fn)};
 });
 return <div ref={ref} {...p}>{children}</div>;
};
export const TextField=({label,value,onChange,...p}:any)=><label className="web-field">{label}<input value={value} onChange={onChange} {...p}/></label>;
export const ToggleField=({label,checked,onChange,disabled}:any)=><label className="web-field">{label}<input type="checkbox" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/></label>;
export const DropdownItem=({label,selectedOption,rgOptions,onChange,disabled}:any)=><label className="web-field">{label}<select disabled={disabled} value={selectedOption} onChange={e=>onChange(rgOptions.find((v:any)=>String(v.data)===e.target.value))}>{rgOptions.map((v:any)=><option key={v.data} value={v.data}>{v.label}</option>)}</select></label>;
export const SliderField=({value,min,max,step,onChange,disabled}:any)=><input aria-label="Adjust value" type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}/>;
export const ConfirmModal=({strTitle,strDescription,strOKButtonText='Apply',strCancelButtonText='Cancel',onOK,onCancel,children}:any)=>
 <section role="dialog" aria-modal="true" aria-label={strTitle}>
  <h2>{strTitle}</h2><p>{strDescription}</p>
  <div className="web-modal-actions">{children}<DialogButton onClick={onOK}>{strOKButtonText}</DialogButton><DialogButton onClick={onCancel}>{strCancelButtonText}</DialogButton></div>
 </section>;
export const ModalRoot=({children}:any)=><div className="web-custom-modal">{children}</div>;
export function showModal(element:any){
 const host=document.createElement('div');host.className='web-modal';document.body.append(host);
 const root=createRoot(host);root.render(element);
 let complete=()=>{};const ClosedPromise=new Promise<void>(resolve=>{complete=resolve});let closed=false;
 return {Close(){if(closed)return;closed=true;root.unmount();host.remove();complete()},ClosedPromise};
}
export const Menu=({label,onCancel,children}:any)=><section role="menu" aria-label={label}>{children}<button onClick={onCancel}>Cancel menu</button></section>;
export const MenuItem=({children,onSelected,selected,disabled}:any)=><button role="menuitem" aria-pressed={selected} disabled={disabled} onClick={onSelected}>{children}</button>;
export function showContextMenu(element:any){const dialog=showModal(element);return {Hide:()=>dialog.Close(),Show:()=>{}}}
