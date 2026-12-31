// SPDX-License-Identifier: GPL-3.0-only
// Draft-only gradient editing. Preview and presets use the same validated spec
// as Advanced HUD painting; opacity stops never enter the opaque color picker.
import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent,type ReactNode} from 'react';
import {ConfirmModal,DialogButton,Focusable,TextField,showModal} from '@decky/ui';
import {FiArrowLeft,FiCheck,FiPlus,FiTrash2} from 'react-icons/fi';
import {OpaqueColorPicker} from '../components/OpaqueColorPicker';
import {CompactNumber,CompactSelect,CompactToggle} from './CompactControls';
import {gradientCss,gradientDefault,sampleGradient,validateGradient,type GradientSpec,type GradientType} from './gradient-spec';
import {themeCSS} from '../ui-theme';
import {studioCSS} from './studio-css';

type Lane='colors'|'opacity';
type Selected={lane:Lane;index:number};
type Stop=GradientSpec['colors'][number]|GradientSpec['opacity'][number];
type Preset={name:string;gradient:GradientSpec};
export type GradientEditorProps={value:GradientSpec;onConfirm:(value:GradientSpec)=>void;onClose:()=>void;title?:string;topSafeInset?:number;previewKind?:'fill'|'stroke'|'text'|'indicator';previewWidth?:number;previewHeight?:number;renderPreview?:(value:GradientSpec,width:number,height:number)=>ReactNode};
const MAX_STOPS=16, PRESET_KEY='claw-gradient-presets-v1', MAX_PRESETS=24;
const types:GradientType[]=['linear','radial','angle','reflected','diamond'];
const cap=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const round=(n:number)=>Math.round(n*10)/10;
const titleCase=(s:string)=>s[0].toUpperCase()+s.slice(1);
const colorRamp=(g:GradientSpec):GradientSpec=>({...g,type:'linear',angle:0,scale:100,offsetX:0,offsetY:0,reverse:false,repeat:false,dither:false});
const preset=(name:string,colors:string[]):Preset=>({name,gradient:{...gradientDefault(colors[0],colors[colors.length-1]),colors:colors.map((color,i)=>({color,position:round(i*100/(colors.length-1))}))}});
const builtins:Preset[]=[
 preset('Arctic',['#152643','#4778E3','#4ED8CF','#BBF7DB']),
 preset('Steel',['#0D1017','#777E9D','#E4E6ED']),
 preset('Sunset',['#33183B','#D74D72','#FFC377']),
 preset('Emerald',['#091611','#16886F','#BBF7DB']),
 preset('Graphite',['#15151A','#72747E','#15151A']),
 preset('Violet',['#141228','#5456CC','#D587EE']),
];
export function loadGradientPresets(storage?:Pick<Storage,'getItem'>):Preset[]{
 try{
  const raw=(storage??localStorage).getItem(PRESET_KEY);
  if(!raw||raw.length>200000)return [];
  const parsed:unknown=JSON.parse(raw);
  if(!Array.isArray(parsed))return [];
  const out:Preset[]=[];
  for(const entry of parsed.slice(0,MAX_PRESETS)){
   if(!entry||typeof entry.name!=='string'||!entry.name.trim()||entry.name.length>32)continue;
   try{out.push({name:entry.name,gradient:validateGradient(entry.gradient)})}catch{}
  }
  return out;
 }catch{return []}
}
function savePresets(values:Preset[]):boolean{
 try{localStorage.setItem(PRESET_KEY,JSON.stringify(values));return true}catch{return false}
}
function PresetDialog({name,onSave,onClose}:{name:string;onSave:(name:string)=>void;onClose:()=>void}){
 const [draft,setDraft]=useState(name);
 return <ConfirmModal strTitle="Save gradient preset" strOKButtonText="Save preset" strCancelButtonText="Cancel" onCancel={onClose} onOK={()=>{if(draft.trim()){onSave(draft.trim());onClose()}}}>
  <TextField label="Preset name" value={draft} aria-label="Preset name" onChange={e=>setDraft(e.target.value.slice(0,32))}/>
 </ConfirmModal>
}

// The insertion value is sampled from the underlying ramp, not from its
// direction/reverse/repeat transformation. Endpoints are retained, always.
export function insertGradientStop(spec:GradientSpec,lane:Lane,at:number):{value:GradientSpec;index:number}{
 const stops=spec[lane],position=cap(round(at),0,100);
 const near=stops.findIndex(s=>Math.abs(s.position-position)<.001);
 if(near>=0)return {value:spec,index:near};
 if(stops.length>=MAX_STOPS)return {value:spec,index:-1};
 const index=stops.findIndex(s=>s.position>position);
 if(index<1)return {value:spec,index:-1};
 const value=sampleGradient({...spec,reverse:false,repeat:false},position);
 return {value:lane==='colors'?{...spec,colors:[...spec.colors.slice(0,index),{position,color:value.color},...spec.colors.slice(index)]}:{...spec,opacity:[...spec.opacity.slice(0,index),{position,opacity:round(value.opacity)},...spec.opacity.slice(index)]},index};
}
function stopBounds(stops:Stop[],index:number):[number,number]{
 if(index<=0||index>=stops.length-1)return [stops[index]?.position??0,stops[index]?.position??0];
 // Preserve exceptionally close but valid existing stops. Never round a
 // persisted coordinate or collide with a neighbouring position.
 return [Math.min(stops[index].position,stops[index-1].position+.001),Math.max(stops[index].position,stops[index+1].position-.001)];
}
type TouchMode='direct'|'center'|'rotate'|'scale'|'aspect';
type PreviewHandle='center'|'start'|'end'|'aspect';
type PreviewAction=PreviewHandle|'rotate'|'scale'|'reshape';
const TOUCH_HIT=23,TOUCH_PADDING=26;
const ellipseType=(type:GradientType)=>type==='radial'||type==='diamond';
const normalizedAngle=(angle:number)=>round(((angle+180)%360+360)%360-180);
function previewGeometry(g:GradientSpec,w:number,h:number){
 const theta=g.angle*Math.PI/180,ux=Math.cos(theta),uy=Math.sin(theta);
 const cx=w*(.5+g.offsetX/100),cy=h*(.5+g.offsetY/100),ellipse=ellipseType(g.type);
 const baseRadius=ellipse?w/2:g.type==='angle'?Math.min(w,h)*.42:Math.max(1,(Math.abs(w*ux)+Math.abs(h*uy))/2);
 const length=baseRadius*(g.type==='angle'?1:g.scale/100);
 const ry=h*g.scale*(g.aspect??100)/20000;
 return {cx,cy,ux,uy,ellipse,length,ry,endX:cx+ux*length,endY:cy+uy*length,startX:cx-ux*length,startY:cy-uy*length,aspectX:cx-uy*ry,aspectY:cy+ux*ry};
}
function previewChanges(base:GradientSpec,w:number,h:number,action:PreviewAction,dx:number,dy:number):Partial<GradientSpec>{
 const geometry=previewGeometry(base,w,h);
 if(action==='center')return {offsetX:cap(round(base.offsetX+dx*100/w),-100,100),offsetY:cap(round(base.offsetY+dy*100/h),-100,100)};
 if(action==='rotate')return {angle:normalizedAngle(base.angle+dx*360/w)};
 if(action==='scale')return {scale:cap(round(base.scale+dx*200/w),1,400)};
 // The perpendicular aspect axis is projected into the gradient's own local
 // coordinate space. It changes only Y radius, keeping angle and X scale.
 if(action==='aspect'||action==='reshape'){
  const difference=action==='aspect'?(-geometry.uy*dx+geometry.ux*dy):dy;
  const unit=Math.max(.001,h*base.scale/200);
  return {aspect:cap(round((geometry.ry+difference)*100/unit),25,400)};
 }
 // Use relative displacement from the actual mathematical endpoint, not
 // from its clipped on-screen marker. Off-canvas transforms never jump when
 // a finger first touches a proxy handle.
 const direction=action==='start'?-1:1;
 const vx=geometry.ux*geometry.length+dx*direction,vy=geometry.uy*geometry.length+dy*direction;
 if(Math.hypot(vx,vy)<.001)return {};
 const angle=Math.atan2(vy,vx);
 const result={angle:normalizedAngle(angle*180/Math.PI)};
 if(base.type==='angle')return result;
 const unit=geometry.ellipse?w/2:Math.max(1,(Math.abs(w*Math.cos(angle))+Math.abs(h*Math.sin(angle)))/2);
 return {...result,scale:cap(round(Math.hypot(vx,vy)*100/unit),1,400)};
}
type PreviewDrag={action:PreviewAction;id:number;x:number;y:number;w:number;h:number;base:GradientSpec;changed:boolean};
function GradientPreview({value,kind,width,height,renderPreview,onChange}:{value:GradientSpec;kind:GradientEditorProps['previewKind'];width?:number;height?:number;renderPreview?:GradientEditorProps['renderPreview'];onChange:(changes:Partial<GradientSpec>)=>void}){
 const frame=useRef<HTMLDivElement>(null),[size,setSize]=useState({w:320,h:180});
 const [handles,setHandles]=useState(true),[chosenMode,setChosenMode]=useState<TouchMode>('direct'),[dragging,setDragging]=useState<PreviewAction|null>(null);
 const cursor=useRef<PreviewDrag|null>(null);
 useEffect(()=>{
  const el=frame.current;if(!el)return;
  const read=()=>{const r=el.getBoundingClientRect();setSize({w:Math.max(1,r.width),h:Math.max(1,r.height)})};
  read();const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(read);observer?.observe(el);return ()=>observer?.disconnect();
 },[]);
 const w=size.w,h=size.h,{cx,cy,ellipse,length,ry,endX,endY,startX,startY,aspectX,aspectY}=previewGeometry(value,w,h);
 const mode:TouchMode=chosenMode==='aspect'&&!ellipse?'direct':chosenMode;
 const displayPoint=(x:number,y:number)=>({x:cap(x,0,w),y:cap(y,0,h)});
 const points:[PreviewHandle,number,number,string][]=[
  ['center',cx,cy,'Move gradient center'],
  ['end',endX,endY,value.type==='angle'?'Rotate gradient':'Adjust gradient direction and scale'],
 ];
 if(value.type==='linear'||value.type==='reflected')points.push(['start',startX,startY,'Adjust gradient start and scale']);
 if(ellipse)points.push(['aspect',aspectX,aspectY,'Adjust gradient aspect']);
 const visualPoints=points.map(([name,x,y,label])=>({name,...displayPoint(x,y),label,actualX:x,actualY:y}));
 const local=(event:{clientX:number;clientY:number})=>{const r=frame.current!.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top}};
 const begin=(e:ReactPointerEvent<SVGSVGElement>)=>{
  if((e.pointerType!=='touch'&&e.button!==0)||cursor.current)return;
  const p=local(e);
  let action:PreviewAction='center';
  if(mode==='direct'){
   // Resolve the closest marker rather than relying on SVG paint order:
   // enlarged touch targets can naturally overlap when a gradient is small.
   const nearest=visualPoints.map(point=>({...point,distance:Math.hypot(p.x-point.x,p.y-point.y)})).filter(point=>point.distance<=TOUCH_HIT).sort((a,b)=>a.distance-b.distance)[0];
   if(nearest)action=nearest.name;
  }else if(mode==='aspect')action='reshape';
  else action=mode;
  e.preventDefault();e.stopPropagation();
  cursor.current={action,id:e.pointerId,x:e.clientX,y:e.clientY,w,h,base:value,changed:false};setDragging(action);
  // Capture on the stable SVG, not an individual moving marker. The drag
  // continues when the user's finger crosses an edge or another control.
  try{e.currentTarget.setPointerCapture?.(e.pointerId)}catch{}
 };
 const move=(e:ReactPointerEvent<SVGSVGElement>)=>{
  const drag=cursor.current;if(!drag||drag.id!==e.pointerId)return;
  e.preventDefault();e.stopPropagation();
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.changed&&Math.hypot(dx,dy)<.5)return;
  drag.changed=true;onChange(previewChanges(drag.base,drag.w,drag.h,drag.action,dx,dy));
 };
 const restore=(drag:PreviewDrag)=>{if(drag.changed)onChange({angle:drag.base.angle,scale:drag.base.scale,aspect:drag.base.aspect,offsetX:drag.base.offsetX,offsetY:drag.base.offsetY})};
 const finish=(e:ReactPointerEvent<SVGSVGElement>,cancel=false)=>{
  const drag=cursor.current;if(!drag||drag.id!==e.pointerId)return;
  if(!cancel)move(e);
  cursor.current=null;setDragging(null);
  if(cancel)restore(drag);
 };
 const toggle=()=>{
  const drag=cursor.current;if(drag){cursor.current=null;setDragging(null);restore(drag)}
  setHandles(!handles);
 };
 const endpoint=(point:typeof visualPoints[number])=>{
  const {name,x,y,label,actualX,actualY}=point,active=dragging===name;
  return <g key={name} aria-label={label} data-gradient-handle={name}
   data-active={active} data-proxy={Math.abs(x-actualX)>.01||Math.abs(y-actualY)>.01}
   style={{cursor:name==='center'?'move':'crosshair',touchAction:'none'}}>
   <title>{label}</title>
   <circle cx={x} cy={y} r={TOUCH_HIT} fill="transparent" data-touch-target="true"/>
   {name==='aspect'?<rect x={x-11} y={y-11} width="22" height="22" rx="4" fill="var(--bg)" stroke={active?'var(--focus)':'var(--ink)'} strokeWidth="2.5"/>:
    <circle cx={x} cy={y} r={name==='center'?13:11} fill="var(--bg)" stroke={active?'var(--focus)':'var(--ink)'} strokeWidth="2.5"/>}
   {name==='center'&&<path d={`M ${x-6} ${y} H ${x+6} M ${x} ${y-6} V ${y+6}`} stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" fill="none"/>}
   {name==='start'&&<circle cx={x} cy={y} r="3" fill="var(--ink)"/>}
   {name==='end'&&<path d={`M ${x-4} ${y} H ${x+4} M ${x+1} ${y-3} L ${x+5} ${y} L ${x+1} ${y+3}`} transform={`rotate(${value.angle} ${x} ${y})`} stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"/>}
   {name==='aspect'&&<path d={`M ${x} ${y-6} V ${y+6} M ${x-3} ${y-3} L ${x} ${y-6} L ${x+3} ${y-3} M ${x-3} ${y+3} L ${x} ${y+6} L ${x+3} ${y+3}`} transform={`rotate(${value.angle} ${x} ${y})`} stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"/>}
  </g>;
 };
 const image=gradientCss(value,w,h);
 // Safe CSS image only, rendered by the same gradient engine as the HUD.
 const ratio=cap((width??320)/Math.max(1,height??180),.45,6);
 const modes:[TouchMode,string,string][]=[
  ['direct','Direct','Drag center, end or shape handles; drag empty space to move.'],
  ['center','Move','Drag anywhere to move the gradient.'],
  ['rotate','Rotate','Swipe horizontally to turn the gradient.'],
  ['scale',value.type==='angle'?'Sweep':'Size',value.type==='angle'?'Swipe horizontally to change the angular sweep.':'Swipe horizontally to resize the gradient.'],
 ];
 if(ellipse)modes.push(['aspect','Shape','Swipe up or down to change the secondary radius.']);
 const hint=modes.find(([m])=>m===mode)?.[2];
 return <>
  <div className="cm-ge-heading"><strong>Element preview</strong><DialogButton aria-pressed={handles} onClick={toggle}>Handles {handles?'✓':'off'}</DialogButton></div>
  <div className="cm-ge-preview-stage" data-handles={handles}>
   <div ref={frame} className="cm-ge-preview-frame cm-ge-checker" style={{aspectRatio:ratio}}>
    {renderPreview?<div className="cm-ge-custom-preview">{renderPreview(value,w,h)}</div>:kind==='text'?
      <div className="cm-ge-example-text" style={{backgroundImage:image}}>120 FPS</div>:kind==='stroke'?
      <div className="cm-ge-example-stroke" style={{backgroundImage:image}}><div>Shape outline</div></div>:kind==='indicator'?
      <div className="cm-ge-example-indicator"><span>GPU LOAD</span><div><i style={{backgroundImage:image}}/></div><b className="tabular-nums" style={{fontVariantNumeric:'tabular-nums'}}>87%</b></div>:
      <div className="cm-ge-example-fill" style={{backgroundImage:image}}><span>GPU</span><b>72°</b><span className="tabular-nums" style={{fontVariantNumeric:'tabular-nums'}}>87%</span></div>}
    {handles&&<svg className="cm-ge-preview-handles" viewBox={[-TOUCH_PADDING,-TOUCH_PADDING,w+TOUCH_PADDING*2,h+TOUCH_PADDING*2].join(' ')}
      aria-label="Gradient touch preview" data-touch-mode={mode} data-dragging={dragging??''}
      onPointerDown={begin} onPointerMove={move} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}>
      <rect x="0" y="0" width={w} height={h} fill="transparent" data-gradient-surface="true"/>
      <g pointerEvents="none">
        {value.type==='radial'&&<ellipse cx={cx} cy={cy} rx={length} ry={ry} transform={`rotate(${value.angle} ${cx} ${cy})`} fill="none" stroke="var(--ink)" strokeWidth="1.25" opacity=".85"/>}
        {value.type==='diamond'&&<path d={`M ${cx+length} ${cy} L ${cx} ${cy+ry} L ${cx-length} ${cy} L ${cx} ${cy-ry} Z`} transform={`rotate(${value.angle} ${cx} ${cy})`} stroke="var(--ink)" strokeWidth="1.25" fill="none" opacity=".85"/>}
        {value.type==='angle'&&<circle cx={cx} cy={cy} r={Math.min(32,length)} fill="none" stroke="var(--ink)" strokeWidth="1.25"/>}
        <line x1={value.type==='linear'||value.type==='reflected'?startX:cx} y1={value.type==='linear'||value.type==='reflected'?startY:cy} x2={endX} y2={endY} stroke="var(--bg)" strokeWidth="4"/>
        <line x1={value.type==='linear'||value.type==='reflected'?startX:cx} y1={value.type==='linear'||value.type==='reflected'?startY:cy} x2={endX} y2={endY} stroke="var(--ink)" strokeWidth="1.5"/>
        {ellipse&&<><line x1={cx} y1={cy} x2={aspectX} y2={aspectY} stroke="var(--bg)" strokeWidth="4"/><line x1={cx} y1={cy} x2={aspectX} y2={aspectY} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="4 3"/></>}
      </g>
      {visualPoints.map(endpoint)}
    </svg>}
   </div>
  </div>
  {handles&&<><Focusable className="cm-ge-touch-modes" flow-children="row" aria-label="Gradient touch controls">{modes.map(([id,label])=><DialogButton key={id} aria-label={'Touch '+label.toLowerCase()} aria-pressed={mode===id} onClick={()=>setChosenMode(id)}>{label}</DialogButton>)}</Focusable>
   <div className="cm-ge-touch-values" aria-label="Live transform values" style={{fontVariantNumeric:'tabular-nums'}}>
    <span>X <b>{value.offsetX}</b></span><span>Y <b>{value.offsetY}</b></span><span><b>{value.angle}°</b></span><span>Size <b>{value.scale}%</b></span>
    {ellipse&&<span>Shape <b>{value.aspect??100}%</b></span>}
   </div>
  </>}
  <small>{handles?hint:'Touch handles hidden.'} Enter exact values under Transform.</small>
 </>;
}

export function GradientEditor({value,onConfirm,onClose,title='Gradient',topSafeInset=0,previewKind='fill',previewWidth,previewHeight,renderPreview}:GradientEditorProps){
 const [draft,setDraft]=useState(()=>validateGradient(value)),[selected,setSelected]=useState<Selected>({lane:'colors',index:0});
 const [presets,setPresets]=useState(()=>loadGradientPresets()),[presetName,setPresetName]=useState<string|null>(null),[storageNotice,setStorageNotice]=useState('');
 const ref=useRef(draft);ref.current=draft;
 const ramp=useRef<HTMLDivElement>(null);
 const drag=useRef<{selection:Selected;mode:'stop'|'midpoint';id:number;base:GradientSpec}|null>(null),finished=useRef(false);
 const set=(next:GradientSpec)=>{ref.current=next;setDraft(next);setPresetName(null)};
 const update=(changes:Partial<GradientSpec>)=>set({...ref.current,...changes});
 const stops=draft[selected.lane],stop=stops[selected.index]??stops[0],next=stops[selected.index+1];
 const [minPos,maxPos]=stopBounds(stops,selected.index);
 const choose=(selection:Selected)=>setSelected(selection);
 const patchStop=(selection:Selected,changes:Partial<Stop>)=>{
  const current=ref.current;
  if(selection.lane==='colors')update({colors:current.colors.map((p,i)=>i===selection.index?{...p,...changes}:p)});
  else update({opacity:current.opacity.map((p,i)=>i===selection.index?{...p,...changes}:p)});
 };
 const position=(selection:Selected,n:number)=>{
  const bounds=stopBounds(ref.current[selection.lane],selection.index);if(bounds[0]>=bounds[1])return;
  patchStop(selection,{position:cap(n,...bounds)});
 };
 const moveMidpoint=(selection:Selected,n:number)=>{if(selection.index+1<ref.current[selection.lane].length)patchStop(selection,{midpoint:cap(n,1,99)})};
 const add=(lane:Lane,p:number)=>{
  const result=insertGradientStop(ref.current,lane,p);if(result.index<0)return;
  set(result.value);choose({lane,index:result.index});
 };
 const addInGap=(lane:Lane)=>{
  const items=ref.current[lane];let i=0;
  items.slice(0,-1).forEach((_,j)=>{if(items[j+1].position-items[j].position>items[i+1].position-items[i].position)i=j});
  add(lane,(items[i+1].position+items[i].position)/2);
 };
 const remove=()=>{
  const current=ref.current,items=current[selected.lane];if(selected.index===0||selected.index===items.length-1||items.length<=2)return;
  if(selected.lane==='colors')update({colors:current.colors.filter((_,i)=>i!==selected.index)});
  else update({opacity:current.opacity.filter((_,i)=>i!==selected.index)});
  choose({...selected,index:Math.max(0,selected.index-1)});
 };
 const pointerPosition=(e:{clientX:number})=>{const b=ramp.current!.getBoundingClientRect();return cap(round((e.clientX-b.left)*100/b.width),0,100)};
 const begin=(e:ReactPointerEvent<HTMLElement>,selection:Selected,mode:'stop'|'midpoint')=>{
  if(e.button!==0||drag.current)return;e.preventDefault();e.stopPropagation();
  choose(selection);e.currentTarget.querySelector<HTMLElement>('button,.DialogButton')?.focus();
  drag.current={selection,mode,id:e.pointerId,base:ref.current};try{e.currentTarget.setPointerCapture?.(e.pointerId)}catch{}
 };
 const move=(e:ReactPointerEvent<HTMLElement>)=>{
  const active=drag.current;if(!active||active.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();
  const p=pointerPosition(e),selection=active.selection;
  if(active.mode==='stop')position(selection,p);
  else {const ss=ref.current[selection.lane],before=ss[selection.index],after=ss[selection.index+1];if(after)moveMidpoint(selection,round(100*(p-before.position)/(after.position-before.position)))}
 };
 const end=(e:ReactPointerEvent<HTMLElement>,cancel=false)=>{
  const active=drag.current;if(!active||active.id!==e.pointerId)return;
  drag.current=null;if(cancel)set(active.base);
 };
 const openColor=()=>{
  if(selected.lane!=='colors')return;
  const selection=selected,color=ref.current.colors[selection.index].color;
  const modal=showModal(<OpaqueColorPicker title="Gradient stop color" hex={color.replace(/^#/,'')} closeModal={()=>modal.Close()} onConfirm={hex=>patchStop(selection,{color:'#'+hex.replace(/^#/,'').toUpperCase()})}/>,undefined,{bNeverPopOut:true});
 };
 const load=(p:Preset,custom:boolean)=>{set(validateGradient(p.gradient));choose({lane:'colors',index:0});setPresetName(custom?p.name:null)};
 const store=()=>{
  const modal=showModal(<PresetDialog name={'Custom '+(presets.length+1)} onClose={()=>modal.Close()} onSave={name=>{
   if(!presets.some(p=>p.name===name)&&presets.length>=MAX_PRESETS){setStorageNotice('Remove a saved preset before adding another.');return}
   const updated=[{name,gradient:validateGradient(ref.current)},...presets.filter(p=>p.name!==name)].slice(0,MAX_PRESETS);
   setPresets(updated);setPresetName(name);setStorageNotice(savePresets(updated)?'Saved gradient preset.':'Preset is available for this session only.');
  }}/>,undefined,{bNeverPopOut:true});
 };
 const deletePreset=()=>{if(!presetName)return;const next=presets.filter(p=>p.name!==presetName);setPresets(next);setPresetName(null);setStorageNotice(savePresets(next)?'Preset removed.':'Local storage is unavailable.')};
 const confirm=()=>{if(finished.current||drag.current)return;const committed=validateGradient(ref.current);finished.current=true;onConfirm(committed)};
 const cancel=()=>{if(finished.current)return;finished.current=true;onClose()};
 const handleLane=(lane:Lane)=>{
  const items=draft[lane];
  return <div className={'cm-ge-lane cm-ge-lane-'+lane} data-gradient-lane={lane} onPointerDown={e=>{if(e.button===0&&e.target===e.currentTarget){add(lane,pointerPosition(e));e.preventDefault();e.stopPropagation()}}}>
   {items.map((item,index)=>{
    const choice={lane,index},active=selected.lane===lane&&selected.index===index;
    const c='color' in item?item.color:'rgb('+[0,0,0].map(()=>Math.round(item.opacity*255/100)).join(',')+')';
    return <div className="cm-ge-stop-host" data-active={active} style={{left:item.position+'%','--stop':c} as React.CSSProperties} key={index} onPointerDown={e=>begin(e,choice,'stop')} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}>
     <DialogButton className="cm-ge-stop" aria-label={(lane==='colors'?'Color':'Opacity')+' stop '+(index+1)} aria-pressed={active} onClick={()=>choose(choice)}><span/></DialogButton>
    </div>
   })}
   {items.slice(0,-1).map((item,index)=>{
    const choice={lane,index},active=selected.lane===lane&&selected.index===index,p=item.position+(items[index+1].position-item.position)*(item.midpoint??50)/100;
    return <div className="cm-ge-mid-host" key={'mid'+index} style={{left:p+'%'}} onPointerDown={e=>begin(e,choice,'midpoint')} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}>
      <DialogButton className="cm-ge-mid" aria-label={(lane==='colors'?'Color':'Opacity')+' midpoint '+(index+1)} aria-pressed={active} onClick={()=>choose(choice)}><span/></DialogButton>
     </div>
   })}
  </div>;
 };
 const selectedColor=selected.lane==='colors';const swatch=selectedColor?draft.colors[selected.index].color:null;
 const displayPreset=(p:Preset,custom=false)=><DialogButton key={(custom?'custom-':'builtin-')+p.name} className="cm-ge-preset" aria-label={(custom?'Saved preset ':'Preset ')+p.name} aria-pressed={custom&&presetName===p.name} onClick={()=>load(p,custom)}><span className="cm-ge-checker"><i style={{backgroundImage:gradientCss(p.gradient,140,38)}}/></span><small>{p.name}</small></DialogButton>;
 return <Focusable className="cm-studio cm-gradient-editor" flow-children="column" style={{paddingTop:topSafeInset}} onCancelButton={e=>{e.preventDefault();e.stopPropagation();cancel()}}>
  <style>{themeCSS}</style><style>{studioCSS}</style><style>{gradientEditorCSS}</style>
  <div className="cm-top"><DialogButton aria-label="Cancel gradient" onClick={cancel}><FiArrowLeft/></DialogButton><strong>Gradient Editor</strong><span className="cm-title">{title}</span><span className="cm-fill"/><small>Advanced renderer</small></div>
  <div className="cm-ge-main">
   <Focusable className="cm-ge-left cm-ge-scroll" flow-children="column">
    <GradientPreview value={draft} kind={previewKind} width={previewWidth} height={previewHeight} renderPreview={renderPreview} onChange={update}/>
    <div className="cm-ge-heading"><strong>Presets</strong><DialogButton onClick={store}><FiPlus/>Save preset</DialogButton></div>
    <Focusable className="cm-ge-preset-grid" flow-children="grid">{builtins.map(p=>displayPreset(p))}</Focusable>
    {presets.length>0&&<><div className="cm-ge-heading"><strong>Saved presets</strong><DialogButton disabled={!presetName} onClick={deletePreset}><FiTrash2/>Remove selected</DialogButton></div><Focusable className="cm-ge-preset-grid" flow-children="grid">{presets.map(p=>displayPreset(p,true))}</Focusable></>}
    {storageNotice&&<small role="status">{storageNotice}</small>}
   </Focusable>
   <Focusable className="cm-ge-right cm-ge-scroll" flow-children="column">
    <div className="cm-ge-heading"><strong>Type</strong></div>
    <Focusable className="cm-ge-types" flow-children="row">{types.map(type=><DialogButton key={type} className="cm-ge-type" aria-pressed={draft.type===type} aria-label={titleCase(type)} onClick={()=>update({type})}><span style={{backgroundImage:gradientCss({...colorRamp(draft),type},130,40)}}/><span>{titleCase(type)}</span></DialogButton>)}</Focusable>
    <div className="cm-ge-heading"><strong>Gradient stops</strong><small>{draft.colors.length} colors · {draft.opacity.length} opacity</small></div>
    <div className="cm-ge-ramp-wrap">
     <small className="cm-ge-stop-label">OPACITY</small>
     <div className="cm-ge-ramp-inner">
      {handleLane('opacity')}
      <div className="cm-ge-ramp cm-ge-checker" ref={ramp} aria-label="Gradient ramp"><div style={{backgroundImage:gradientCss(colorRamp(draft),400,48)}}/></div>
      {handleLane('colors')}
     </div>
     <small className="cm-ge-stop-label">COLOR</small>
     <small>Tap a lane to add a stop; drag stops or midpoint diamonds. Endpoints stay fixed.</small>
    </div>
    <Focusable className="cm-ge-actions" flow-children="row"><DialogButton aria-label="Add color stop" disabled={draft.colors.length>=MAX_STOPS} onClick={()=>addInGap('colors')}><FiPlus/>Color</DialogButton><DialogButton aria-label="Add opacity stop" disabled={draft.opacity.length>=MAX_STOPS} onClick={()=>addInGap('opacity')}><FiPlus/>Opacity</DialogButton><DialogButton disabled={selected.index===0} onClick={()=>choose({...selected,index:selected.index-1})}>Previous stop</DialogButton><DialogButton disabled={selected.index===stops.length-1} onClick={()=>choose({...selected,index:selected.index+1})}>Next stop</DialogButton></Focusable>
    <div className="cm-ge-stop-inspector">
     <div className="cm-ge-heading"><strong>{selectedColor?'Selected color stop':'Selected opacity stop'} · {selected.index+1}/{stops.length}</strong><DialogButton disabled={selected.index===0||selected.index===stops.length-1} onClick={remove}><FiTrash2/>Delete stop</DialogButton></div>
     {swatch?<DialogButton className="cm-ge-color-edit" onClick={openColor} aria-label="Edit stop color"><span>Color</span><span>{swatch}<i style={{backgroundColor:swatch}}/></span></DialogButton>:
       <CompactNumber label="Opacity (%)" value={draft.opacity[selected.index].opacity} min={0} max={100} onChange={opacity=>patchStop(selected,{opacity})}/>}
     <CompactNumber label="Position (%)" value={stop.position} min={minPos} max={maxPos} step={.1} disabled={minPos>=maxPos} onChange={n=>position(selected,n)}/>
     {next&&<CompactNumber label="Midpoint to next (%)" value={stop.midpoint??50} min={1} max={99} step={1} onChange={n=>moveMidpoint(selected,n)}/>}
    </div>
    <div className="cm-ge-heading"><strong>Transform</strong><DialogButton onClick={()=>update({angle:0,scale:100,aspect:undefined,offsetX:0,offsetY:0})}>Reset transform</DialogButton></div>
    <div className="cm-ge-transform">
     <CompactNumber label="Angle (°)" value={draft.angle} min={-180} max={360} step={1} onChange={angle=>update({angle})}/>
     <CompactNumber label="Scale (%)" value={draft.scale} min={1} max={400} step={1} onChange={scale=>update({scale})}/>
     {ellipseType(draft.type)&&<CompactNumber label="Aspect (%)" value={draft.aspect??100} min={25} max={400} step={1} onChange={aspect=>update({aspect})}/>}
     <CompactNumber label="Offset X (%)" value={draft.offsetX} min={-100} max={100} step={1} onChange={offsetX=>update({offsetX})}/>
     <CompactNumber label="Offset Y (%)" value={draft.offsetY} min={-100} max={100} step={1} onChange={offsetY=>update({offsetY})}/>
     <CompactToggle label="Reverse" checked={draft.reverse} onChange={reverse=>update({reverse})}/>
     <CompactToggle label="Repeat" checked={draft.repeat} onChange={repeat=>update({repeat})}/>
     <CompactToggle label="Dither" checked={draft.dither} onChange={dither=>update({dither})}/>
     <CompactSelect label="Interpolation" value={draft.interpolation} options={['linear','smooth'].map(data=>({data,label:titleCase(data)}))} onChange={interpolation=>update({interpolation:interpolation as GradientSpec['interpolation']})}/>
    </div>
   </Focusable>
  </div>
  <Focusable className="cm-footer" flow-children="row"><small>Live preview · draft until Done</small><span className="cm-fill"/><DialogButton onClick={cancel}>Cancel</DialogButton><DialogButton className="cm-apply" onClick={confirm}><FiCheck/>Done</DialogButton></Focusable>
 </Focusable>;
}
const gradientEditorCSS=`
.cm-gradient-editor{--ge-checker-dark:#303236;--ge-checker-light:#484b50;--ge-preview-ink:#ffffff}
.cm-gradient-editor .cm-ge-main{min-height:0;flex:1;display:grid;grid-template-columns:minmax(0,36fr) minmax(0,64fr);gap:12px;padding:8px var(--studio-inset)}
.cm-gradient-editor .cm-ge-scroll{min-height:0;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:8px;background:var(--surface);border:1px solid var(--studio-border);border-radius:8px;padding:12px;scrollbar-width:thin}
.cm-gradient-editor .cm-ge-heading{display:flex;gap:8px;align-items:center;justify-content:space-between;min-height:var(--studio-hit);flex-shrink:0}
.cm-gradient-editor .cm-ge-heading strong{font-size:15px;line-height:1.2}
.cm-gradient-editor .cm-ge-heading button{font-size:12px!important}
.cm-gradient-editor .cm-ge-checker{background-color:var(--ge-checker-dark);background-image:conic-gradient(var(--ge-checker-light) 25%,var(--ge-checker-dark) 0 50%,var(--ge-checker-light) 0 75%,var(--ge-checker-dark) 0);background-size:16px 16px}
.cm-gradient-editor .cm-ge-preview-stage{min-height:156px;max-height:300px;flex-shrink:0;padding:16px;display:grid;place-items:center;background:var(--bg);border:1px solid var(--studio-border);border-radius:6px;overflow:hidden}
.cm-gradient-editor .cm-ge-preview-frame{position:relative;width:min(100%,520px);height:auto;max-height:220px;min-height:36px;border-radius:8px;overflow:visible}
.cm-gradient-editor .cm-ge-example-fill,.cm-gradient-editor .cm-ge-example-stroke,.cm-gradient-editor .cm-ge-example-text,.cm-gradient-editor .cm-ge-example-indicator i,.cm-gradient-editor .cm-ge-type>span:first-child,.cm-gradient-editor .cm-ge-preset i,.cm-gradient-editor .cm-ge-ramp>div{background-size:100% 100%;background-repeat:no-repeat}
.cm-gradient-editor .cm-ge-example-fill{display:flex;flex-direction:column;padding:16px;color:var(--ge-preview-ink);text-shadow:0 1px 3px #000;position:absolute;inset:0;border-radius:inherit;overflow:hidden}
.cm-gradient-editor .cm-ge-example-fill span{font-size:12px;font-weight:600}.cm-gradient-editor .cm-ge-example-fill b{font-size:clamp(20px,3vw,34px);line-height:1.1}.cm-gradient-editor .cm-ge-example-fill span:last-child{margin-top:auto;align-self:flex-end}
.cm-gradient-editor .cm-ge-example-stroke{position:absolute;inset:0;border-radius:8px;padding:5px}.cm-gradient-editor .cm-ge-example-stroke>div{background:var(--bg);height:100%;display:grid;place-items:center;border-radius:4px}
.cm-gradient-editor .cm-ge-example-text{position:absolute;inset:0;display:grid;place-items:center;font-size:clamp(24px,4vw,48px);font-weight:800;-webkit-background-clip:text;background-clip:text;color:transparent}
.cm-gradient-editor .cm-ge-example-indicator{position:absolute;inset:0;padding:12px;display:grid;grid-template-columns:1fr auto;align-content:center;align-items:center;gap:8px;background:var(--bg);border-radius:8px;color:var(--ink)}.cm-gradient-editor .cm-ge-example-indicator>div{grid-column:1;height:14px;border-radius:4px;background:var(--control);overflow:hidden}.cm-gradient-editor .cm-ge-example-indicator>div>i{display:block;width:87%;height:100%}.cm-gradient-editor .cm-ge-custom-preview{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden}
.cm-gradient-editor .cm-ge-preview-stage[data-handles=true]{padding:26px}
.cm-gradient-editor .cm-ge-preview-handles{width:calc(100% + 52px);height:calc(100% + 52px);position:absolute;left:-26px;top:-26px;overflow:hidden;pointer-events:none;touch-action:none;user-select:none}
.cm-gradient-editor .cm-ge-preview-handles :is([data-gradient-handle],[data-gradient-surface]){pointer-events:all;touch-action:none}
.cm-gradient-editor .cm-ge-preview-handles [data-gradient-surface]{cursor:move}
.cm-gradient-editor .cm-ge-touch-modes{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(60px,1fr));gap:4px;flex-shrink:0}
.cm-gradient-editor .cm-ge-touch-modes button{min-height:44px!important;font-size:12px!important;padding:4px!important}
.cm-gradient-editor .cm-ge-touch-modes button[aria-pressed=true]{background:var(--raised)!important;border-color:var(--focus)!important}
.cm-gradient-editor .cm-ge-touch-values{display:flex;flex-wrap:wrap;gap:4px 10px;justify-content:space-between;font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.cm-gradient-editor .cm-ge-touch-values b{color:var(--ink);font-weight:600}
.cm-gradient-editor .cm-ge-preset-grid,.cm-gradient-editor .cm-ge-types{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.cm-gradient-editor .cm-ge-types{grid-template-columns:repeat(5,minmax(0,1fr))}
.cm-gradient-editor button.cm-ge-preset,.cm-gradient-editor button.cm-ge-type{flex-direction:column;justify-content:flex-start;gap:4px!important;align-items:stretch;width:100%!important;padding:6px!important;min-height:62px!important;overflow:hidden}
.cm-gradient-editor button.cm-ge-type>span:first-child,.cm-gradient-editor button.cm-ge-preset>span{display:block;position:relative;height:28px;min-height:28px;background-size:cover;border-radius:3px;overflow:hidden}
.cm-gradient-editor .cm-ge-preset>span i{display:block;width:100%;height:100%}.cm-gradient-editor .cm-ge-preset small,.cm-gradient-editor .cm-ge-type>span:nth-child(2){font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center}
.cm-gradient-editor button.cm-ge-type[aria-pressed=true],.cm-gradient-editor button.cm-ge-preset[aria-pressed=true]{border-color:var(--focus)!important;background:var(--raised)!important}
.cm-gradient-editor .cm-ge-ramp-wrap{border:1px solid var(--studio-border);border-radius:6px;padding:8px 8px 6px;display:flex;flex-direction:column;gap:2px;flex-shrink:0}
.cm-gradient-editor .cm-ge-ramp-inner{margin:0 16px}
.cm-gradient-editor .cm-ge-stop-label{font-size:10px;font-weight:700;color:var(--muted)}
.cm-gradient-editor .cm-ge-ramp{height:44px;border:1px solid var(--muted);border-radius:3px;overflow:hidden;position:relative}.cm-gradient-editor .cm-ge-ramp>div{height:100%}
.cm-gradient-editor .cm-ge-lane{height:35px;position:relative;touch-action:none;cursor:crosshair}
.cm-gradient-editor .cm-ge-stop-host,.cm-gradient-editor .cm-ge-mid-host{position:absolute;transform:translateX(-50%);touch-action:none}
.cm-gradient-editor .cm-ge-stop-host{width:30px;height:34px;z-index:2;top:0}.cm-gradient-editor .cm-ge-stop-host[data-active=true]{z-index:4}.cm-gradient-editor .cm-ge-mid-host{width:24px;height:24px;z-index:1}.cm-gradient-editor .cm-ge-lane-opacity .cm-ge-mid-host{bottom:0}.cm-gradient-editor .cm-ge-lane-colors .cm-ge-mid-host{top:0}
.cm-gradient-editor button.cm-ge-stop,.cm-gradient-editor button.cm-ge-mid{margin:0!important;min-height:0!important;min-width:0!important;padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;touch-action:none;cursor:ew-resize}
.cm-gradient-editor button.cm-ge-stop{width:30px!important;height:34px!important;z-index:2;top:0;display:grid!important;place-items:center}.cm-gradient-editor button.cm-ge-stop[aria-pressed=true]{z-index:4}
.cm-gradient-editor button.cm-ge-stop span{display:block;width:17px;height:25px;border:1px solid var(--ink);background:var(--stop);clip-path:polygon(0 26%,50% 0,100% 26%,100% 100%,0 100%)}
.cm-gradient-editor .cm-ge-lane-opacity button.cm-ge-stop span{transform:rotate(180deg)}
.cm-gradient-editor button.cm-ge-stop[aria-pressed=true] span{outline:2px solid var(--focus);outline-offset:-3px;border:2px solid var(--focus)}
.cm-gradient-editor button.cm-ge-mid{width:24px!important;height:24px!important;z-index:1;display:grid!important;place-items:center}
.cm-gradient-editor .cm-ge-lane-opacity .cm-ge-mid{bottom:0}.cm-gradient-editor .cm-ge-lane-colors .cm-ge-mid{top:0}
.cm-gradient-editor button.cm-ge-mid span{width:9px;height:9px;transform:rotate(45deg);border:1px solid var(--muted);background:var(--bg)}
.cm-gradient-editor button.cm-ge-mid[aria-pressed=true] span{border-color:var(--focus);background:var(--focus)}
.cm-gradient-editor .cm-ge-actions{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;flex-shrink:0}
.cm-gradient-editor .cm-ge-actions button{font-size:12px!important;gap:4px!important}
.cm-gradient-editor .cm-ge-stop-inspector{padding:8px;border:1px solid var(--studio-border);border-radius:6px;background:var(--bg);flex-shrink:0}
.cm-gradient-editor button.cm-ge-color-edit{width:100%!important;justify-content:space-between!important;padding:4px 8px!important}.cm-gradient-editor .cm-ge-color-edit span:last-child{display:flex;align-items:center;gap:8px}.cm-gradient-editor .cm-ge-color-edit i{width:22px;height:22px;border-radius:4px;border:1px solid var(--muted)}
.cm-gradient-editor .cm-ge-transform{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 8px;flex-shrink:0;padding-bottom:8px}
.cm-gradient-editor .cm-ge-transform .cm-compact-label{font-size:12px}
.cm-gradient-editor .cm-ge-transform .cm-compact-step{flex:none}
.cm-gradient-editor .cm-footer{flex-shrink:0}
@media(max-width:900px){.cm-gradient-editor .cm-ge-main{grid-template-columns:minmax(0,32fr) minmax(0,68fr);gap:8px}.cm-gradient-editor .cm-ge-scroll{padding:8px}.cm-gradient-editor .cm-ge-preset-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cm-gradient-editor .cm-ge-transform{grid-template-columns:minmax(0,1fr)}.cm-gradient-editor .cm-ge-preview-stage{padding:10px}.cm-gradient-editor .cm-ge-heading button{font-size:11px!important}.cm-gradient-editor .cm-ge-type span:nth-child(2){font-size:11px}}
@media(max-width:640px){.cm-gradient-editor .cm-ge-main{display:flex;flex-direction:column;overflow:auto}.cm-gradient-editor .cm-ge-scroll{overflow:visible;flex-shrink:0}.cm-gradient-editor .cm-ge-types{grid-template-columns:repeat(3,minmax(0,1fr))}.cm-gradient-editor .cm-ge-actions{grid-template-columns:repeat(2,minmax(0,1fr))}.cm-gradient-editor .cm-ge-preset-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
`;
