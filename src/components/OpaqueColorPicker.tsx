// SPDX-License-Identifier: GPL-3.0-only
import {useRef,useState,type PointerEvent,type KeyboardEvent} from 'react';
import {ConfirmModal,DialogButton,Focusable,GamepadButton,TextField} from '@decky/ui';
import {FiCheck,FiCopy,FiClipboard,FiPlus,FiTrash2} from 'react-icons/fi';
import {clamp,hexToHsv,hexToRgb,hsvToHex,normalizeHex,readColorPalette,recentColor,rgbToHex,SAVED_LIMIT,writeColorPalette,QUICK_COLORS,type HSV,type ColorPalette} from './color-picker';

export type OpaqueColorPickerProps={title:string;hex:string;closeModal:()=>void;onConfirm:(hex:string)=>void};
type Channel='hex'|'red'|'green'|'blue'|'h'|'s'|'v';
type Choice={hex:string;hsv:HSV};
type Draft={channel:Channel;value:string;valid:boolean};
const rgbKeys:Channel[]=['red','green','blue'];
const hsKeys:Channel[]=['h','s','v'];
const labels:Record<Channel,string>={hex:'HEX color (#RRGGBB)',red:'Red',green:'Green',blue:'Blue',h:'Hue',s:'Saturation',v:'Brightness'};
const fmt=(n:number)=>String(Number(n.toFixed(1)));
const foreground=(hex:string)=>{
 const luminance=hexToRgb(hex).map(n=>n/255).map(n=>n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4));
 return .2126*luminance[0]+.7152*luminance[1]+.0722*luminance[2]>.18?'#08090a':'#ffffff';
};
const css=`
.cm-color-picker{
 --cp-bg:#08090a;--cp-panel:#0f1011;--cp-control:#1c1e22;--cp-edge:#292a2e;
 --cp-ink:#f7f8f8;--cp-muted:#a1a7b2;--cp-focus:#959fff;--cp-meter:#36383b;--cp-alert:#ffb1b1;
 width:min(940px,calc(100vw - 64px));max-width:100%;box-sizing:border-box;padding:8px;
 display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px;
 max-height:calc(100vh - 190px);overflow-y:auto;overflow-x:hidden;color:var(--cp-ink);
 background:var(--cp-panel);font-size:14px;scrollbar-width:thin;
}
.cm-color-picker *{box-sizing:border-box;min-width:0}
.cm-cp-left,.cm-cp-right{display:flex;flex-direction:column;gap:12px;min-width:0}
.cm-cp-right{border-left:1px solid var(--cp-edge);padding-left:16px}
.cm-cp-head{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;color:var(--cp-muted)}
.cm-cp-head strong{font-size:16px;color:var(--cp-ink)}
.cm-cp-fieldrow{display:grid;grid-template-columns:minmax(0,1fr) 36px;gap:12px}
.cm-cp-sv,.cm-cp-hue{
 position:relative;touch-action:none;user-select:none;cursor:crosshair;height:clamp(200px,38vh,352px);
 border:1px solid var(--cp-edge);border-radius:8px;outline:none;
}
.cm-cp-sv{background:linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent),var(--cp-hue)}
.cm-cp-hue{background:linear-gradient(to bottom,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)}
.cm-cp-sv:focus-visible,.cm-cp-hue:focus-visible,.cm-cp-sv.gpfocus,.cm-cp-hue.gpfocus,.cm-cp-sv[data-adjusting=true],.cm-cp-hue[data-adjusting=true]{outline:2px solid var(--cp-focus);outline-offset:3px}
.cm-cp-marker{pointer-events:none;position:absolute;transform:translate(-50%,-50%);width:20px;height:20px;border-radius:50%;border:2px solid #fff;outline:2px solid #111}
.cm-cp-huemarker{pointer-events:none;position:absolute;left:-4px;right:-4px;height:12px;border:2px solid #fff;border-radius:4px;transform:translateY(-50%);outline:1px solid #111}
.cm-cp-axis{display:flex;justify-content:space-between;color:var(--cp-muted);font-size:12px;padding-right:48px}
.cm-cp-tip{font-size:12px;line-height:1.45;color:var(--cp-muted);min-height:32px}
.cm-cp-preview{padding:12px;background:var(--cp-bg);border-radius:8px;border:1px solid var(--cp-edge)}
.cm-cp-preview small{display:block;color:var(--cp-muted);margin-bottom:8px}
.cm-cp-sample{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-weight:600;font-variant-numeric:tabular-nums}
.cm-cp-sample strong{font-size:23px}
.cm-cp-meter{height:8px;flex:1;background:var(--cp-meter);border-radius:3px;overflow:hidden;min-width:48px;align-self:center}
.cm-cp-meter i{display:block;width:87%;height:100%;background:var(--cp-example)}
.cm-cp-compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.cm-color-picker .cm-cp-swatch{display:flex!important;flex-direction:column;align-items:flex-start!important;justify-content:center;gap:2px;min-height:60px!important;text-align:left!important;padding:8px 12px!important;border-radius:7px!important;border:1px solid var(--cp-edge)!important;background:var(--cp-paint)!important;color:var(--cp-onpaint)!important;box-shadow:none!important;margin:0!important;min-width:0!important}
.cm-cp-swatch small{font-size:11px;font-weight:600;opacity:1}
.cm-cp-swatch strong{font-size:17px;font-variant-numeric:tabular-nums}
.cm-cp-hexrow{display:grid;grid-template-columns:minmax(0,1fr) 64px 64px;gap:8px;align-items:end}
.cm-cp-channel{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--cp-muted)}
.cm-cp-channel input{width:100%;min-height:34px!important;box-sizing:border-box;font-variant-numeric:tabular-nums}
.cm-cp-channel[data-invalid=true] input{outline:2px solid #ff8e8e}
.cm-cp-numbers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.cm-color-picker .cm-cp-icon,.cm-color-picker .cm-cp-action{display:flex!important;align-items:center;justify-content:center;gap:5px;border:1px solid var(--cp-edge)!important;background:var(--cp-control)!important;border-radius:6px!important;padding:5px 8px!important;min-width:0!important;min-height:36px!important;box-shadow:none!important;margin:0!important;color:var(--cp-ink)!important}
.cm-color-picker .cm-cp-icon{height:38px!important;width:64px!important;font-size:12px!important}
.cm-color-picker .cm-cp-icon svg{width:16px;height:16px;flex:none}
.cm-cp-pal-head{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--cp-muted);font-size:12px;font-weight:600}
.cm-cp-actions{display:flex;gap:4px}
.cm-color-picker .cm-cp-action{min-height:30px!important;font-size:12px!important;white-space:nowrap;line-height:1.1}
.cm-cp-palette{display:flex;flex-direction:column;gap:6px}.cm-cp-palette-row{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:6px}
.cm-color-picker .cm-cp-chip{position:relative;display:grid!important;place-items:center;min-height:35px!important;width:100%!important;min-width:0!important;padding:0!important;border-radius:6px!important;background:var(--cp-paint)!important;border:1px solid #ffffff25!important;color:var(--cp-onpaint)!important;margin:0!important;box-shadow:none!important}
.cm-color-picker .cm-cp-chip[aria-pressed=true]{border:2px solid var(--cp-focus)!important}
.cm-color-picker button:focus-visible,.cm-color-picker .DialogButton.gpfocus,.cm-color-picker button.gpfocus{outline:2px solid var(--cp-focus)!important;outline-offset:2px}
.cm-color-picker .cm-cp-action[disabled],.cm-color-picker .cm-cp-action[aria-disabled=true]{opacity:.48;cursor:not-allowed}
.cm-cp-message{font-size:12px;min-height:17px;line-height:1.4;color:var(--cp-muted)}
.cm-cp-message[role=alert]{color:var(--cp-alert)}
@media(max-width:700px){.cm-color-picker{width:min(610px,calc(100vw - 40px));grid-template-columns:1fr;gap:16px}.cm-cp-right{border-left:0;border-top:1px solid var(--cp-edge);padding:16px 0 0}.cm-cp-sv,.cm-cp-hue{height:clamp(180px,30vh,286px)}}
`;
let appClipboard:string|null=null;
type Direction={dx:number;dy:number};
function direction(key:string):Direction|null{
 if(key==='ArrowLeft')return {dx:-1,dy:0};if(key==='ArrowRight')return {dx:1,dy:0};
 if(key==='ArrowUp')return {dx:0,dy:-1};if(key==='ArrowDown')return {dx:0,dy:1};return null;
}
function ColorSurface({kind,choice,onChange}:{kind:'sv'|'hue';choice:Choice;onChange:(hsv:HSV)=>void}){
 const [adjusting,setAdjusting]=useState(false);
 const drag=useRef<number|null>(null);
 const hsv=choice.hsv;
 const setPoint=(e:PointerEvent<HTMLDivElement>)=>{
  const r=e.currentTarget.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const x=clamp((e.clientX-r.left)/r.width,0,1),y=clamp((e.clientY-r.top)/r.height,0,1);
  onChange(kind==='hue'?{...hsv,h:y*360}:{...hsv,s:x*100,v:(1-y)*100});
 };
 const nudge=({dx,dy}:Direction,step:number)=>{
  onChange(kind==='hue'?{...hsv,h:clamp(hsv.h+(dy||dx)*step,0,360)}:{...hsv,s:clamp(hsv.s+dx*step,0,100),v:clamp(hsv.v-dy*step,0,100)});
 };
 const keyboard=(e:KeyboardEvent<HTMLDivElement>)=>{
  const dir=direction(e.key);if(dir){e.preventDefault();e.stopPropagation();nudge(dir,e.shiftKey?5:1)}
  else if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();setAdjusting(v=>!v)}
  else if(e.key==='Escape'&&adjusting){e.preventDefault();e.stopPropagation();setAdjusting(false)}
 };
 const bg=kind==='sv'?{'--cp-hue':'#'+hsvToHex({h:hsv.h,s:100,v:100})}:undefined;
 const label=kind==='sv'?'Saturation and brightness':'Hue spectrum';
 return <Focusable className={kind==='sv'?'cm-cp-sv':'cm-cp-hue'} tabIndex={0} role={kind==='sv'?'group':'slider'} aria-label={label}
  aria-valuenow={kind==='hue'?Number(fmt(hsv.h)):undefined} aria-valuemin={kind==='hue'?0:undefined} aria-valuemax={kind==='hue'?360:undefined}
  aria-valuetext={kind==='hue'?fmt(hsv.h)+' degrees':undefined} data-adjusting={adjusting} style={bg as React.CSSProperties}
  onPointerDown={e=>{if(e.button!==0||drag.current!==null)return;e.preventDefault();e.stopPropagation();e.currentTarget.focus();drag.current=e.pointerId;try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}setPoint(e)}}
  onPointerMove={e=>{if(drag.current===e.pointerId){e.preventDefault();setPoint(e)}}}
  onPointerUp={e=>{if(drag.current===e.pointerId){setPoint(e);drag.current=null}}}
  onPointerCancel={()=>{drag.current=null}} onLostPointerCapture={()=>{drag.current=null}}
  onKeyDown={keyboard} onBlur={()=>setAdjusting(false)} onGamepadBlur={()=>setAdjusting(false)}
  onOKButton={e=>{e.preventDefault();e.stopPropagation();setAdjusting(v=>!v)}}
  onCancelButton={e=>{if(adjusting){e.preventDefault();e.stopPropagation();setAdjusting(false)}}}
  onGamepadDirection={e=>{if(!adjusting)return;const b=e.detail.button;const dx=b===GamepadButton.DIR_LEFT?-1:b===GamepadButton.DIR_RIGHT?1:0,dy=b===GamepadButton.DIR_UP?-1:b===GamepadButton.DIR_DOWN?1:0;if(dx||dy){e.preventDefault();e.stopPropagation();nudge({dx,dy},1)}}}>
  {kind==='sv'?<span className="cm-cp-marker" style={{left:hsv.s+'%',top:(100-hsv.v)+'%',background:'#'+choice.hex}}/>:<span className="cm-cp-huemarker" style={{top:hsv.h/360*100+'%'}}/>}
 </Focusable>;
}
export function OpaqueColorPicker({title,hex,closeModal,onConfirm}:OpaqueColorPickerProps){
 const original=useRef(normalizeHex(hex)??'FFFFFF').current;
 const [choice,setChoice]=useState<Choice>(()=>({hex:original,hsv:hexToHsv(original)}));
 const current=useRef(choice);current.current=choice;
 const [draft,setDraft]=useState<Draft|null>(null);
 const [palette,setPalette]=useState(readColorPalette);
 const [message,setMessage]=useState('');
 const root=useRef<HTMLDivElement>(null);
 const pick=(next:string,hsv=hexToHsv(next,current.current.hsv))=>{const c={hex:next,hsv};current.current=c;setChoice(c);setDraft(null);setMessage('')};
 const chooseHSV=(hsv:HSV)=>pick(hsvToHex(hsv),hsv);
 const remember=(next:ColorPalette)=>setPalette(writeColorPalette(next));
 const edit=(channel:Channel,value:string)=>{
  const raw=value.slice(0,channel==='hex'?32:16).trim();
  let next:Choice|null=null;
  if(channel==='hex'){
   const parsed=normalizeHex(raw);if(parsed)next={hex:parsed,hsv:hexToHsv(parsed,current.current.hsv)};
  }else if(/^\d+(?:\.\d*)?$/.test(raw)){
   const n=Number(raw),rgbIndex=rgbKeys.indexOf(channel);
   if(rgbIndex>=0&&Number.isInteger(n)&&n<=255){
    const rgb=hexToRgb(current.current.hex);rgb[rgbIndex]=n;const hex=rgbToHex(rgb);next={hex,hsv:hexToHsv(hex,current.current.hsv)};
   }else if(hsKeys.includes(channel)&&n<=(channel==='h'?360:100)){
    const hsv={...current.current.hsv,[channel]:n};next={hex:hsvToHex(hsv),hsv};
   }
  }
  if(next){current.current=next;setChoice(next)}
  setDraft({channel,value,valid:!!next});setMessage('');
 };
 const values:Record<Channel,string>={hex:'#'+choice.hex,red:String(hexToRgb(choice.hex)[0]),green:String(hexToRgb(choice.hex)[1]),blue:String(hexToRgb(choice.hex)[2]),h:fmt(choice.hsv.h),s:fmt(choice.hsv.s),v:fmt(choice.hsv.v)};
 const input=(key:Channel)=> <div className="cm-cp-channel" data-invalid={draft?.channel===key&&!draft.valid}><span>{key==='hex'?'HEX':labels[key]+(key==='h'?' (°)':key==='s'||key==='v'?' (%)':'')}</span>
  <TextField aria-label={labels[key]} value={draft?.channel===key?draft.value:values[key]} onChange={e=>edit(key,e.currentTarget.value)}
   onBlur={()=>setDraft(old=>old?.valid?null:old)}/>
 </div>;
 const copy=async()=>{
  const text='#'+current.current.hex;appClipboard=text;const doc=root.current?.ownerDocument??document;
  const active=doc.activeElement as HTMLElement|null;let copied=false;
  const ta=doc.createElement('textarea');ta.value=text;ta.readOnly=true;ta.style.position='fixed';ta.style.left='-9999px';doc.body.appendChild(ta);
  try{ta.select();copied=doc.execCommand('copy')}catch{}finally{ta.remove();active?.focus()}
  if(!copied){try{await doc.defaultView?.navigator.clipboard?.writeText(text);copied=!!doc.defaultView?.navigator.clipboard?.writeText}catch{}}
  setMessage(copied?'HEX copied.':'HEX copied within BetterOverlay.');
 };
 const paste=async()=>{
  let value:string|null=null;
  try{const clipboard=root.current?.ownerDocument.defaultView?.navigator.clipboard;if(clipboard?.readText)value=await clipboard.readText()}catch{}
  if(value===null)value=appClipboard;
  const hex=normalizeHex(value);if(hex){pick(hex);setMessage('HEX pasted.')}else setMessage('Clipboard unavailable or not a valid HEX color. Paste into the HEX field.');
 };
 const colorStyle=(c:string)=>({'--cp-paint':'#'+c,'--cp-onpaint':foreground(c)}) as React.CSSProperties;
 const chips=(colors:string[],name:string)=> <Focusable className="cm-cp-palette" flow-children="column">{Array.from({length:Math.ceil(colors.length/8)},(_,i)=><Focusable className="cm-cp-palette-row" flow-children="row" key={i}>{colors.slice(i*8,(i+1)*8).map(c=><DialogButton key={c} className="cm-cp-chip" style={colorStyle(c)} aria-label={name+' #'+c} aria-pressed={choice.hex===c} onClick={()=>pick(c)}>{choice.hex===c&&<FiCheck aria-hidden="true"/>}</DialogButton>)}</Focusable>)}</Focusable>;
 const save=()=>{
  const hex=current.current.hex,p=readColorPalette();
  if(p.saved.includes(hex)){setMessage('Color already saved.');return}
  if(p.saved.length>=SAVED_LIMIT){setMessage('Saved palette full. Remove a saved color first.');return}
  remember({...p,saved:[...p.saved,hex]});setMessage('Color saved.');
 };
 const remove=()=>{const p=readColorPalette();remember({...p,saved:p.saved.filter(c=>c!==current.current.hex)});setMessage('Saved color removed.')};
 const done=()=>{if(draft&&!draft.valid)return;const hex=current.current.hex;remember(recentColor(readColorPalette(),hex));onConfirm(hex);closeModal()};
 return <ConfirmModal strTitle={title} strOKButtonText="Done" strCancelButtonText="Cancel" bAllowFullSize bOKDisabled={draft?.valid===false} onCancel={closeModal} onOK={done}>
  <style>{css}</style>
  <Focusable className="cm-color-picker" flow-children="row" ref={root}>
   <Focusable className="cm-cp-left" flow-children="column">
    <div className="cm-cp-head"><strong>Saturation &amp; brightness</strong><span>Drag to choose</span></div>
    <Focusable className="cm-cp-fieldrow" flow-children="row"><ColorSurface kind="sv" choice={choice} onChange={chooseHSV}/><ColorSurface kind="hue" choice={choice} onChange={chooseHSV}/></Focusable>
    <div className="cm-cp-axis"><span>0% saturation</span><span className="tabular-nums" style={{fontVariantNumeric:'tabular-nums'}}>100%</span></div>
    <div className="cm-cp-tip">Touch: drag in the color field or hue bar.<br/>Controller: press A to adjust, D-pad to move, A or B to finish adjusting.</div>
    <div className="cm-cp-preview" style={{'--cp-example':'#'+choice.hex} as React.CSSProperties}><small>Example overlay preview</small><div className="cm-cp-sample"><span style={{color:'#'+choice.hex}}>GPU</span><strong style={{color:'#'+choice.hex}}>72°</strong><span>LOAD</span><strong className="tabular-nums" style={{fontVariantNumeric:'tabular-nums'}}>87%</strong><span className="cm-cp-meter"><i/></span></div></div>
    <small className="cm-cp-tip">Opacity is controlled separately from the opaque RGB color.</small>
   </Focusable>
   <Focusable className="cm-cp-right" flow-children="column">
    <div className="cm-cp-head"><strong>Selected color</strong><span>Tap previous to restore</span></div>
    <Focusable className="cm-cp-compare" flow-children="row"><DialogButton className="cm-cp-swatch" style={colorStyle(original)} aria-label="Restore previous color" onClick={()=>pick(original)}><small>Previous</small><strong>#{original}</strong></DialogButton><div className="cm-cp-swatch" style={colorStyle(choice.hex)} aria-label="New color"><small>New</small><strong>#{choice.hex}</strong></div></Focusable>
    <Focusable className="cm-cp-hexrow" flow-children="row">{input('hex')}<DialogButton className="cm-cp-icon" aria-label="Copy HEX" onClick={copy}><FiCopy/>Copy</DialogButton><DialogButton className="cm-cp-icon" aria-label="Paste HEX" onClick={paste}><FiClipboard/>Paste</DialogButton></Focusable>
    <Focusable className="cm-cp-numbers" flow-children="row">{rgbKeys.map(k=><div key={k}>{input(k)}</div>)}</Focusable>
    <Focusable className="cm-cp-numbers" flow-children="row">{hsKeys.map(k=><div key={k}>{input(k)}</div>)}</Focusable>
    <div className="cm-cp-pal-head">{palette.recent.length?'Recent colors':'Quick colors'}</div>{chips(palette.recent.length?palette.recent:QUICK_COLORS,palette.recent.length?'Recent color':'Quick color')}
    <Focusable className="cm-cp-pal-head" flow-children="row"><span>Saved colors · {palette.saved.length}/{SAVED_LIMIT}</span><Focusable className="cm-cp-actions" flow-children="row"><DialogButton className="cm-cp-action" aria-label="Save color" disabled={palette.saved.includes(choice.hex)||palette.saved.length>=SAVED_LIMIT||draft?.valid===false} onClick={save}><FiPlus/>Save</DialogButton><DialogButton className="cm-cp-action" aria-label="Remove saved color" disabled={!palette.saved.includes(choice.hex)} onClick={remove}><FiTrash2/>Remove</DialogButton></Focusable></Focusable>
    {palette.saved.length?chips(palette.saved,'Saved color'):<small className="cm-cp-message">Save your favorite colors to reuse in any overlay.</small>}
    {draft?.valid===false?<div className="cm-cp-message" role="alert">{draft.channel==='hex'?'Enter exactly six HEX digits.':rgbKeys.includes(draft.channel)?'Use a whole RGB value from 0 to 255.':draft.channel==='h'?'Enter a hue from 0 to 360.':'Enter a percentage from 0 to 100.'}</div>:<div className="cm-cp-message" role="status">{message}</div>}
   </Focusable>
  </Focusable>
 </ConfirmModal>;
}
