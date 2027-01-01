import {CustomShape} from './CustomShape';
import {MetricIndicator} from './MetricIndicator';
import {GradientEditor} from './GradientEditor';
import {TextPaint} from './AppearancePaint';
import {gradientCss,gradientDefault,sampleGradient,type GradientSpec} from './gradient-spec';
import {isCustom,isCustomShape,isCustomText,shapeDefault,textDefault,creatableShapes,canRoundCorners,shapeCornerRadius,shapeNames,type ShapeKind,type ShapeSpec,type TextSpec} from './custom-shapes';
import type {StudioProps} from './Studio';
import {useEffect,useLayoutEffect,useRef,useState, type ReactNode} from 'react';
import {viewScroll,type PreviewView} from './preview-touch';
import {ConfirmModal,DialogButton,DropdownItem,Focusable,TextField,ToggleField,showModal} from '@decky/ui';
import {OpaqueColorPicker,graphStyleChoices,type GraphStyle} from '../controller';
import {LayoutSliderField} from '../components/LayoutSliderField';
import {CompactSelect,CompactNumber,CompactToggle,CompactText} from './CompactControls';
import {Graph,ModularHud,initialData} from './Hud';
import {previewFontCSS} from './preview-fonts';
import {fontPreviewChoices} from "./font-preview";
import {fontFamily,fontItalicLabel,fontWeightNames} from './font-options';
import {MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE,isGraph,isTextMetric,defaultTextOutline,graphDefault,graphRecommended,graphHistories,graphSmoothing,graphTargets,type GraphPresentation,type GraphNodeStyle,isIcon,canTransformIcon,type IconRotation,isIndicator,isSegmentedIndicator,DEFAULT_SEGMENT_COUNT,DEFAULT_SEGMENT_GAP,indicatorCatalog,indicatorSources,indicatorSettings,indicatorDimensions,indicatorShapes,anchors,paddingSides,catalog,duplicateElement,find,flatten,group,metric,move,parent,splitLegacyTdp,validate,type Layout,type Node,type FontWeight,type IndicatorSettings,type IndicatorShape} from './model';
import {needsFreeMigration,readFreeBoxes,resolvePreviewScreen} from './free-layout';
import {FreeMigration} from './FreeMigration';
import {resizeElement} from './resize';
import {reparentElement,reparentTargets} from './selection-group';
import {styleSlotIds} from '../style-presets';

// UI-only safety margin; never part of the saved overlay.
export const PREVIEW_SAFE_MARGIN=10;
export function previewCanvasSize(viewport:{width:number;height:number},overlay:{width:number;height:number},zoom:number,offset:{x:number;y:number}){
 return {width:Math.max(viewport.width,Math.ceil(overlay.width+2*PREVIEW_SAFE_MARGIN+Math.abs(offset.x)*zoom)),
   height:Math.max(viewport.height,Math.ceil(overlay.height+2*PREVIEW_SAFE_MARGIN+Math.abs(offset.y)*zoom))};
}
export type BuilderAppearance=Partial<Pick<import("../controller").Settings,"fontsize"|"sans"|"colors"|"background"|"font_weight"|"font_family"|"font_italic"|"token_colors"|"token_weights"|"custom_labels">> & {rounding:number;opacity:number;graph_style:GraphStyle;unit_superscript:boolean};
export type BuilderStyleStore={presets:Record<string,unknown>;names:Record<string,string>};
export function Builder({initial,settings,onApply,onSaveStyle,onExport,onMigrated,closeModal,topSafeInset=0,preferFree=false,workspace:Workspace}:{workspace?:React.ComponentType<StudioProps>;initial:Layout;settings:any;onApply:(doc:Layout,appearance:BuilderAppearance,styleSlot?:string)=>void;onSaveStyle?:(slot:string,doc:Layout,appearance:BuilderAppearance,name:string)=>Promise<BuilderStyleStore>;onExport?:(doc:Layout,appearance:BuilderAppearance)=>void;onMigrated?:(doc:Layout)=>void;closeModal?:()=>void;topSafeInset?:number;preferFree?:boolean}) {
 const [open,O]=useState<'element'|'appearance'|'position'|null>('element');
 const [layout,L]=useState(()=>validate(splitLegacyTdp(initial))),[selected,S]=useState(initial.root.id),[token,T]=useState('fps.average'),[past,P]=useState<Layout[]>([]),[future,F]=useState<Layout[]>([]),[error,E]=useState('');
 const migrating=needsFreeMigration(layout);
 const migrationNew=useRef(preferFree);
 const stage=useRef<HTMLDivElement>(null),[zoom,Z]=useState(Workspace?1:.5);
 // A pinch request is anchored in game coordinates. Apply it only after
 // React updates the canvas dimensions; ordinary +/- and Fit retain the
 // previous overlay-anchor scrolling behavior.
 const pendingView=useRef<PreviewView|null>(null);
 const applyView=(view:PreviewView)=>{
   const element=stage.current,game=element?.querySelector<HTMLElement>('.claw-builder-game-screen');
   if(!element||!game)return;
   const box=game.getBoundingClientRect();
   const scroll=viewScroll({x:element.scrollLeft,y:element.scrollTop},{x:box.left,y:box.top},view);
   element.scrollLeft=scroll.x;element.scrollTop=scroll.y;
 };
 const zoomView=(view:PreviewView)=>{
   pendingView.current=view;
   if(view.zoom===zoom){
     // Parallel finger motion at a fixed scale is pure scrolling.
     applyView(view);pendingView.current=null;
   }
   Z(view.zoom);
 };
 const setZoom=(value:number)=>{pendingView.current=null;Z(value)};

 const [previewViewport,PV]=useState({width:760,height:100}),[overlaySize,OS]=useState({width:0,height:0});
 const [deviceScreenSize,SScreen]=useState(()=>resolvePreviewScreen(typeof window!=='undefined'?window:null));
 const screenSize=Workspace&&layout.autoScale!==false?{width:layout.referenceWidth??1920,height:layout.referenceHeight??1200}:deviceScreenSize;
 const [structureOpen,SO]=useState(true),[collapsed,C]=useState<Set<string>>(()=>new Set(flatten(splitLegacyTdp(initial).root).filter(n=>n.kind==='group'&&n.id!==initial.root.id).map(n=>n.id)));
 const [appearance,A]=useState<BuilderAppearance>(()=>({rounding:settings.rounding??10,opacity:settings.opacity??80,graph_style:settings.graph_style??'line',unit_superscript:settings.unit_superscript??false}));
 const [appearancePast,AP]=useState<BuilderAppearance[]>([]),[appearanceFuture,AF]=useState<BuilderAppearance[]>([]);
 const [styleStore,SS]=useState<BuilderStyleStore>(()=>({presets:settings.style_presets||{},names:settings.style_names||{}}));
 const [saveOpen,SaveOpen]=useState(false),[saveSlot,SaveSlot]=useState('new'),[styleName,StyleName]=useState(''),[saving,Saving]=useState(false),[saveMessage,SaveMessage]=useState('');
 const [saved,Saved]=useState<{slot:string;snapshot:string}|null>(null);
 const [gradientEdit,setGradientEdit]=useState<{value:GradientSpec;key:'fillGradient'|'strokeGradient'|'backgroundGradient'|'graphStrokeGradient'|'graphFillGradient';title:string;kind:'fill'|'stroke'|'text'|'indicator'|'background'|'graph';width:number;height:number}|null>(null);
 const initialSnapshot=useRef(JSON.stringify([validate(splitLegacyTdp(initial)),{rounding:settings.rounding??10,opacity:settings.opacity??80,graph_style:settings.graph_style??'line',unit_superscript:settings.unit_superscript??false}]));
 useEffect(()=>{
   const el=stage.current;if(!el)return;
   const read=()=>{const width=el.clientWidth,height=el.clientHeight;
     if(width>0&&height>0)PV(old=>old.width===width&&old.height===height?old:{width,height});};
   const win=el.ownerDocument.defaultView;
   const updateScreen=()=>{const next=resolvePreviewScreen(win);SScreen(old=>old.width===next.width&&old.height===next.height?old:next)};
   read();updateScreen();
   win?.addEventListener('resize',updateScreen);
   if(typeof ResizeObserver==='undefined')return ()=>win?.removeEventListener('resize',updateScreen);
   const observer=new ResizeObserver(()=>{read();updateScreen()});observer.observe(el);
   return ()=>{observer.disconnect();win?.removeEventListener('resize',updateScreen)};
 },[!!gradientEdit,migrating]);
 useEffect(()=>{
   const node=stage.current?.querySelector<HTMLElement>('.modular-hud > .hud-group-node');
   if(!node)return;
   const read=()=>{const bounds=node.getBoundingClientRect(),width=Math.ceil(bounds.width/zoom),height=Math.ceil(bounds.height/zoom);
     if(width>0&&height>0)OS(old=>old.width===width&&old.height===height?old:{width,height});};
   read();
   if(typeof ResizeObserver==='undefined')return;
   const observer=new ResizeObserver(read);observer.observe(node);
   return ()=>observer.disconnect();
 },[layout,appearance,zoom,previewViewport.width,previewViewport.height,settings.fontsize,settings.sans,!!gradientEdit,migrating]);
 const freeCanvas=Workspace&&layout.root.free;
 const previewContent=freeCanvas?{width:Math.max(1,screenSize.width*zoom)+2*PREVIEW_SAFE_MARGIN,height:Math.max(1,screenSize.height*zoom)+2*PREVIEW_SAFE_MARGIN}:previewCanvasSize(previewViewport,{width:overlaySize.width*zoom,height:overlaySize.height*zoom},zoom,Workspace?{
   x:layout.x*(layout.anchor.endsWith('center')?2:1),y:layout.y*(layout.anchor.startsWith('center-')?2:1)
 }:layout);
 useLayoutEffect(()=>{
   const element=stage.current;if(!element)return;
   const view=pendingView.current;
   if(view){if(view.zoom===zoom){applyView(view);pendingView.current=null}return}
   const maxX=Math.max(0,element.scrollWidth-element.clientWidth),maxY=Math.max(0,element.scrollHeight-element.clientHeight);
   element.scrollLeft=layout.anchor.endsWith('right')?maxX:layout.anchor.endsWith('center')?maxX/2:0;
   element.scrollTop=layout.anchor.startsWith('bottom')?maxY:layout.anchor.startsWith('center-')?maxY/2:0;
 },[layout.anchor,zoom,previewContent.width,previewContent.height]);
 const active=find(layout.root,selected)||layout.root,all=flatten(layout.root),owner=parent(layout.root,active.id);
 const scaleBaseline=useRef<{id:string;doc:Layout;boxes:ReturnType<typeof readFreeBoxes>;expected:string}|null>(null);
 const commit=(next:Layout)=>{try{const valid=validate(next);if(JSON.stringify(valid)===JSON.stringify(layout))return;P([...past.slice(-39),layout]);AP([...appearancePast.slice(-39),appearance]);F([]);AF([]);L(valid);E('')}catch(e){E(String(e))}};
 // Keep absolute percentage changes relative to the same unrounded geometry.
 // A held + button sends 1% steps; rescaling the rounded prior step would
 // leave small offsets unchanged while the inherited font keeps growing.
 const scaleActive=(scale:number)=>{
   const snapshot=JSON.stringify(layout);
   let base=scaleBaseline.current;
   if(!base||base.id!==active.id||base.expected!==snapshot){
     base={id:active.id,doc:layout,boxes:readFreeBoxes(stage.current,zoom),expected:snapshot};scaleBaseline.current=base;
   }
   const initial=find(base.doc.root,active.id)!;const factor=scale/initial.scale;
   const resized=resizeElement(base.doc,active.id,{x:factor,y:factor},base.boxes);
   const next=validate(resized);
   // Once stretched, the existing percentage slider still scales both axes
   // proportionally; its font baseline value remains editable and responsive.
   const changed=find(next.root,active.id)!;
   if(changed.textSize&&isTextMetric(changed.token))changed.scale=scale;
   base.expected=JSON.stringify(next);commit(next);
 };
 // Reparent/arrange operations are expressed in world-space. If a centred
 // or right/bottom anchored overlay changes its bounds, remeasure the
 // candidate off-screen before committing and keep its former root origin.
 // The actual DOM includes the editor's fonts, padding and nested dimensions.
 const commitGeometry=(next:Layout,done?:()=>void)=>{
   if(next===layout)return;
   if(!Workspace||layout.anchor==='top-left'){commit(next);done?.();return}
   const root=stage.current?.querySelector<HTMLElement>('.modular-hud > .hud-group-node');
   const game=stage.current?.querySelector<HTMLElement>('.claw-builder-game-screen');
   if(!root||!game){E('Wait for the preview to finish measuring.');return}
   const b=root.getBoundingClientRect(),g=game.getBoundingClientRect();
   setGeometry({next,before:{x:(b.left-g.left)/zoom,y:(b.top-g.top)/zoom},done});
 };

 const patchAppearance=(values:Partial<BuilderAppearance>)=>{const next={...appearance,...values};if(JSON.stringify(next)===JSON.stringify(appearance))return;P([...past.slice(-39),layout]);AP([...appearancePast.slice(-39),appearance]);F([]);AF([]);A(next)};
 const patch=(values:Partial<Node>)=>{if(active.positionLocked&&Object.keys(values).some(k=>['freeX','freeY','free','axis','align','selfAlign','scale','width','height','minWidth','textSize','gap','paddingX','paddingY','paddingLeft','paddingRight','paddingTop','paddingBottom'].includes(k)))return;const next=structuredClone(layout);Object.assign(find(next.root,active.id)!,values);if(active.id===layout.root.id&&('background' in values||'backgroundGradient' in values))delete next.legacyRootBackground;commit(next)};

 const [inspect,Inspect]=useState(false);
 const [thresholdDisclosure,setThresholdDisclosure]=useState<string|null>(null),[appearanceDisclosure,setAppearanceDisclosure]=useState<string|null>(null),[paddingDisclosure,setPaddingDisclosure]=useState<string|null>(null);
 const choose=(id:string)=>{if(Workspace)SaveOpen(false);Inspect(true);const ancestors=new Set<string>();let node=find(layout.root,id);const selectedToken=node?.token;while(node){const p=parent(layout.root,node.id);if(!p)break;ancestors.add(p.id);node=p}C(previous=>new Set([...previous].filter(key=>!ancestors.has(key))));SO(true);S(id);O(selectedToken==='separator'?'appearance':'element')};
 const add=(kind:'group'|'metric',reading=token,extra:Partial<Node>={})=>{const next=structuredClone(layout),target=find(next.root,active.kind==='group'?active.id:owner!.id)!;const child=kind==='group'?group('New group',[],{free:true}):metric(reading,{...(Workspace&&isGraph(reading)?{graphPresentation:graphRecommended(reading)}:{}),...extra});if(target.free){child.freeX=8;child.freeY=Math.min(2000,target.children.length*40)}target.children.push(child);if(flatten(next.root).length>96)return;try{validate(next)}catch(e){E(String(e));return}commit(next);choose(child.id);if(child.token==='separator'&&kind==='metric')O('appearance')};
 const shift=(delta:number)=>{if(owner&&!active.positionLocked){const index=owner.children.findIndex(n=>n.id===active.id)+delta;if(index>=0&&index<owner.children.length)commit(move(layout,active.id,owner.id,index))}};
 const duplicate=()=>{try{
   const copy=duplicateElement(layout,active.id);
   commit(copy.layout);
   // Select the copy and show its editor; the original stays unchanged.
   Inspect(true);S(copy.id);O(active.token==='separator'?'appearance':'element');SO(true);
   const ancestors=new Set<string>();let groupNode:Node|undefined=owner;
   while(groupNode){ancestors.add(groupNode.id);groupNode=parent(layout.root,groupNode.id)}
   C(previous=>new Set([...previous].filter(id=>!ancestors.has(id))));
 }catch(e){E(String(e))}};
 const button=(label:string,fn:()=>void,disabled=false)=><DialogButton disabled={disabled} onClick={fn} style={{minWidth:0,width:'100%',whiteSpace:'normal'}}>{label}</DialogButton>;
 const Toggle=Workspace?CompactToggle:ToggleField;
 const select=(label:string,value:string,options:{data:string;label:React.ReactNode}[],fn:(s:string)=>void,disabled=false)=>Workspace?<CompactSelect label={label} value={value} options={options} disabled={disabled} onChange={fn}/>:<DropdownItem disabled={disabled} label={label} selectedOption={value} rgOptions={options} onChange={o=>fn(String(o.data))}/>;
 const slider=(label:string,value:number,min:number,max:number,fn:(v:number)=>void)=>Workspace?<CompactNumber key={active.id+":"+label} label={label} value={value} min={min} max={max} step={1} onChange={fn}/>:<LayoutSliderField label={label} value={value} min={min} max={max} step={1} onChange={fn}/>;
 const colors=(label:string,key:'color'|'background'|'outlineColor')=>{
  const fallback=key==='outlineColor'?'#8fb8d9':key==='color'&&active.token==='separator'?'#'+((appearance.colors??settings.colors)?.separator||'777C87'):'#ffffff';
  const resetLabel=key==='outlineColor'?'Default outline color':key==='color'?'Use plugin color':active.id===layout.root.id?'Use plugin background':'Transparent';
  const open=()=>{const dialog=showModal(<OpaqueColorPicker title={label} hex={(active[key]||fallback).replace('#','')} closeModal={()=>dialog.Close()} onConfirm={hex=>patch({[key]:'#'+hex.replace('#','')})}/>,undefined,{bNeverPopOut:true})};
  return Workspace?<Focusable flow-children="row" className="cm-compact-row cm-compact-color">
    <DialogButton className="cm-compact-row cm-compact-color-value" aria-label={label} onClick={open}><span className="cm-compact-label">{label}</span><span className="cm-compact-value"><span className="cm-color-chip" style={{background:active[key]||'transparent'}}/>{active[key]||'Default'}</span></DialogButton>
    <DialogButton className="cm-reset-color" aria-label={resetLabel} disabled={!active[key]} onClick={()=>patch({[key]:''})}>Reset</DialogButton>
  </Focusable>:<Focusable flow-children="row" className="claw-builder-tools">{button(label,open)}{button(resetLabel,()=>patch({[key]:''}),!active[key])}</Focusable>
 };
 const tree=(n:Node,depth=0):ReactNode=><div key={n.id}><Focusable flow-children="row" className="claw-builder-tree-row" style={{paddingLeft:depth*12}}><DialogButton aria-pressed={active.id===n.id} aria-expanded={n.kind==='group'?!collapsed.has(n.id):undefined} onClick={()=>{choose(n.id);if(n.kind==='group')C(previous=>{const next=new Set(previous);next.has(n.id)?next.delete(n.id):next.add(n.id);return next})}} className="claw-builder-tree-select" style={{background:active.id===n.id?'#233d5d':'transparent'}}>{n.kind==='group'?(collapsed.has(n.id)?'› ':'⌄ '):'· '}{n.kind==='group'?<strong>{n.name}</strong>:n.name}{!n.visible?' · hidden':''}</DialogButton></Focusable>{n.kind==='group'&&!collapsed.has(n.id)&&n.children.map(c=>tree(c,depth+1))}</div>;
 const card=(id:'structure'|Exclude<typeof open,null>,title:string,subtitle:string,icon:string,body:ReactNode)=>{const expanded=id==='structure'?structureOpen:open===id;return <div className="claw-builder-accordion" data-selected={expanded}><DialogButton aria-pressed={expanded} onClick={()=>id==='structure'?SO(!structureOpen):O(open===id?null:id)} className="claw-builder-accordion-button"><span className="claw-builder-icon">{icon}</span><span className="claw-builder-card-title"><strong>{title}</strong><small>{subtitle}</small></span><span aria-hidden="true">{expanded?'⌄':'›'}</span></DialogButton>{expanded&&<Focusable flow-children="column" className="claw-builder-card-body">{body}</Focusable>}</div>};
 const snapshot=()=>JSON.stringify([layout,appearance]);
 const apply=()=>onApply(validate(layout),appearance,saved?.snapshot===snapshot()?saved.slot:snapshot()===initialSnapshot.current?settings.active_style||undefined:undefined);
 const freeSlot=styleSlotIds.find(id=>!styleStore.presets[id]);
 const saveStyle=async()=>{
  const slot=saveSlot==='new'?freeSlot:saveSlot;
  if(!slot||!onSaveStyle||saving)return;
  Saving(true);SaveMessage('');
  try{
   const doc=validate(layout),look={...appearance},captured=JSON.stringify([doc,look]);
   const store=await onSaveStyle(slot,doc,look,styleName);
   SS(store);SaveSlot(slot);Saved({slot,snapshot:captured});
   SaveMessage('Saved: '+(store.names[slot]||'Style '+slot));
  }catch(error){SaveMessage('Save failed: '+String(error))}finally{Saving(false)}
 };
 const close=()=>{
   if(saving)return;
   if(snapshot()===initialSnapshot.current){closeModal?.();return;}
   const dialog=showModal(<ConfirmModal strTitle="Unsaved overlay changes"
    strDescription="You have changes that have not been applied to the current overlay."
    strOKButtonText="Apply layout" strCancelButtonText="Keep editing"
    onOK={()=>{dialog.Close();void dialog.ClosedPromise.then(()=>apply())}}
    onCancel={()=>dialog.Close()}>
    <DialogButton onClick={()=>{dialog.Close();void dialog.ClosedPromise.then(()=>closeModal?.())}}>Discard changes</DialogButton>
   </ConfirmModal>,undefined,{bNeverPopOut:true});
  };
 const guardTextEnter=(event:any)=>{
  const target=event.target;
  if(event.key==='Enter'&&(target?.tagName==='INPUT'||target?.tagName==='TEXTAREA')&&!['range','checkbox','button'].includes(target.type)){
   event.preventDefault();event.stopPropagation();
  }
 };
 const isOverlay=active.id===layout.root.id;
 const padding=isOverlay?layout:active;
 const paddingControls=<Focusable flow-children="row" className="claw-builder-fields">
  {paddingSides.map((side,index)=>{
   const fallback=(index<2?padding.paddingX:padding.paddingY)??0;
   return <div key={side}>{slider(`${isOverlay?'Overlay ':''}${['Left','Right','Top','Bottom'][index]} padding (px)`,padding[side]??fallback,0,160,value=>{
    const changes={[side]:value===fallback?undefined:value};
    if(isOverlay)commit({...layout,...changes});else patch(changes);
   })}</div>;
  })}
 </Focusable>;
 const metricTextSelected=active.kind==='metric'&&isTextMetric(active.token);
 const graphSelected=isGraph(active.token),iconSelected=isIcon(active.token),indicatorSelected=isIndicator(active.token),shapeSelected=isCustomShape(active.token),textSelected=isCustomText(active.token),customSelected=isCustom(active.token);
 const shape=active.shape??shapeDefault(),customText=active.customText??textDefault();
 const patchShape=(values:Partial<ShapeSpec>)=>patch({shape:{...shape,...values}});
 const patchText=(values:Partial<TextSpec>)=>patch({customText:{...customText,...values}});

 const indicator=active.indicator??indicatorSettings(active.token);
 const autoFgGraph=active.token==='graph.framegen';
 const graph=active.graphPresentation??graphDefault(active.token);
 const patchGraph=(values:Partial<GraphPresentation>)=>patch({graphPresentation:{...graph,...values}});
 const switchReading=(token:string)=>{
  const family=(t:string)=>isIcon(t)?'icon':isGraph(t)?'graph':isIndicator(t)?'indicator':t==='separator'?'line':'text';
  const dims=family(token)===family(active.token)?{}:(({width,height})=>({width,height}))(metric(token));
  const i=isIndicator(token)?indicatorSettings(token):undefined;
  const config=i&&indicatorSelected?{...indicator,...{min:i.min,max:i.max,thresholds:[]}}:i;
  patch({token,name:catalog[token],...dims,indicator:config,...((isIndicator(token)&&indicatorSelected)||(isTextMetric(token)&&metricTextSelected)?{}:{fillGradient:undefined}),...(isGraph(token)&&graphSelected?{}:{graphStrokeGradient:undefined,graphFillGradient:undefined,graphFillColor:undefined}),...(!isTextMetric(token)?{textOutline:undefined,textSize:undefined}:{}),...(!isTextMetric(token)||isCustomText(token)?{textWidthMode:undefined,textAlignment:undefined}:{}),graphPresentation:isGraph(token)?active.graphPresentation??(Workspace?graphRecommended(token):undefined):undefined,...(canTransformIcon(token)?{}:{iconRotation:undefined,iconFlipX:undefined,iconFlipY:undefined}),minWidth:isIcon(token)||isGraph(token)||isIndicator(token)||token==='separator'||token==='tdp.value'?undefined:active.minWidth});
 };
 const canSetMinimumWidth=active.kind==='metric'&&!active.textSize&&!graphSelected&&!iconSelected&&!indicatorSelected&&!customSelected&&!['separator','tdp.value'].includes(active.token);
 const setAnchor=(anchor:string)=>commit({...layout,anchor,y:anchor.startsWith('center-')?(layout.anchor.startsWith('center-')?layout.y:0):Math.max(0,layout.y)});

 const patchIndicator=(values:Partial<IndicatorSettings>)=>patch({indicator:{...indicator,...values}});
 const beginGradient=(key:'fillGradient'|'strokeGradient'|'backgroundGradient'|'graphStrokeGradient'|'graphFillGradient',title:string,kind:'fill'|'stroke'|'text'|'indicator'|'background'|'graph',value:GradientSpec)=>{
  const measured=kind==='background'||(kind==='text'&&(!textSelected||active.textSize))?readFreeBoxes(stage.current,zoom)[active.id]:undefined;
  // Graph width may be auto-fit; inspect its actual SVG content dimensions
  // (not the surrounding padding box) to match the Gradient Editor handles.
  const svg=kind==='graph'&&stage.current?Array.from(stage.current.querySelectorAll<HTMLElement>('[data-node-id]')).find(n=>n.dataset.nodeId===active.id)?.querySelector('svg'):null;
  const graphWidth=svg?Number(svg.getAttribute('width')):undefined,graphHeight=svg?Number(svg.getAttribute('height')):undefined;
  setGradientEdit({key,title,kind,value,width:Math.max(1,measured?.width??(kind==='graph'?(graphWidth||active.width||180):active.width)),height:Math.max(1,measured?.height??graphHeight??active.height)});
 };
 const solidBase=active.color||'#5E6AD2';
 const [readingCategory,readingPart]=active.token.split('.');
 const readingPalette=active.token==='fps.label'?'fps_label':active.token==='fps.value'?'fps_value':active.token==='battery.power'?'draw':active.token==='time.value'?'time':readingPart==='label'?readingCategory:'text';
 const tokenColors=appearance.token_colors??settings.token_colors;
 const palette=appearance.colors??settings.colors;
 const textBase=active.color||'#'+(tokenColors?.[active.token]||tokenColors?.[active.token==='tdp.reading'?'tdp.value':active.token]||palette?.[readingPalette]||palette?.text||'FFFFFF');
 const graphBase=active.color||'#'+(tokenColors?.[active.token]||palette?.graph||palette?.text||'FFFFFF');
 const effectiveGraphStyle=graph.style==='inherit'?appearance.graph_style:graph.style;
 const graphFillBase=active.graphFillColor||graphBase;
 const makeGraphGradient=(fill:boolean)=>{
  const g=gradientDefault(fill?graphFillBase:graphBase,'#A1D678');
  // A new fill starts at the old visual opacity; individual stops then
  // control actual alpha without multiplying by the old hardcoded opacity.
  const alpha=fill?(effectiveGraphStyle==='dual'?22:effectiveGraphStyle==='dual_layer'?14:100):100;
  return {...g,opacity:g.opacity.map(s=>({...s,opacity:alpha}))};
 };
 const backgroundBase=active.background||'#161820';
 const legacyShapeGradient=()=>gradientDefault(solidBase,shape.endColor||'#A1D678',shape.angle);
 const legacyIndicatorGradient=()=>{
  const g=indicator.gradient;
  const result=gradientDefault(g?.colors[0]||solidBase,g?.colors[g.colors.length-1]||'#D7A642',indicator.shape==='vertical'?-90:0);
  if(g){result.colors=g.colors.map((color,i)=>({color,position:100*i/(g.colors.length-1)}));result.reverse=g.reverse;}
  return result;
 };
 const gradientButton=(label:string,key:'fillGradient'|'strokeGradient'|'backgroundGradient'|'graphStrokeGradient'|'graphFillGradient',kind:'fill'|'stroke'|'text'|'indicator'|'background'|'graph',value:GradientSpec)=> <DialogButton className="cm-compact-row" aria-label={label} onClick={()=>beginGradient(key,label,kind,value)}><span className="cm-compact-label">{label}</span><span className="cm-compact-value"><span className="cm-color-chip" style={{backgroundImage:gradientCss(value,96,24),backgroundSize:'100% 100%',backgroundRepeat:'no-repeat'}}/>Edit</span></DialogButton>;
 const gradientPanel=gradientEdit?<GradientEditor value={gradientEdit.value} title={gradientEdit.title} previewKind={gradientEdit.kind==='background'?'fill':gradientEdit.kind==='graph'?(gradientEdit.key==='graphStrokeGradient'?'stroke':'fill'):gradientEdit.kind} previewWidth={gradientEdit.width} previewHeight={gradientEdit.height} topSafeInset={topSafeInset} renderPreview={(draft,w,h)=>{
   const factor=Math.min(w/gradientEdit.width,h/gradientEdit.height);
   // Work in the element's local (unrotated) coordinate space like a vector editor.
   if(gradientEdit.kind==='fill'||gradientEdit.kind==='stroke'){
    const preview={...active,width:w,height:h,rotation:0,skew:0,shape:{...shape,fill:gradientEdit.kind==='fill'?'gradient' as const:shape.fill,radius:shape.radius*factor,cornerRadius:shape.cornerRadius===undefined?undefined:shape.cornerRadius*factor},outlineWidth:(active.outlineWidth??1)*factor,[gradientEdit.key]:draft};
    return <CustomShape node={preview} color={solidBase}/>;
   }
   if(gradientEdit.kind==='graph'){
    return <Graph width={w} height={h} color={graphBase} kind={autoFgGraph?'framegen':appearance.graph_style}
      presentation={active.graphPresentation} overlayStyle={appearance.graph_style} fillColor={active.graphFillColor}
      strokeGradient={gradientEdit.key==='graphStrokeGradient'?draft:active.graphStrokeGradient} fillGradient={gradientEdit.key==='graphFillGradient'?draft:active.graphFillGradient}/>;
   }
   if(gradientEdit.kind==='indicator'){
    const source=indicatorSources[active.token],sample=indicator.min+(indicator.max-indicator.min)*.75;
    return <MetricIndicator node={{...active,width:w,height:h,indicator:{...indicator,thickness:indicator.thickness*factor,thresholds:[]},fillGradient:draft}} reading={sample.toFixed(1)+(source?.unit?' '+source.unit:'')} color={solidBase}/>;
   }
   if(gradientEdit.kind==='background'||!textSelected||active.textSize){
    const previewNode={...active,freeX:0,freeY:0,[gradientEdit.key]:draft,...(active.id===layout.root.id?{paddingLeft:layout.paddingLeft??layout.paddingX??0,paddingRight:layout.paddingRight??layout.paddingX??0,paddingTop:layout.paddingTop??layout.paddingY??0,paddingBottom:layout.paddingBottom??layout.paddingY??0,cornerRadius:appearance.rounding}:{} )};
    const root=group('Gradient preview',[previewNode],{id:'gradient-preview-'+active.id,free:true});
    const preview:Layout={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root};
    return <div style={{position:'relative',width:w,height:h,overflow:'visible'}}><div style={{position:'relative',width:gradientEdit.width,height:gradientEdit.height,transform:`scale(${factor})`,transformOrigin:'top left'}}><ModularHud layout={preview} settings={{...settings,...appearance,enabled:true}} data={initialData} selected="" onSelect={()=>{}} editing={false}/></div></div>;
   }
   return <TextPaint gradient={draft} outline={active.textOutline&&{...active.textOutline,width:active.textOutline.width*factor}} fixed={{width:w,height:h}} custom style={{display:'block',width:w,height:h,overflow:'hidden',overflowWrap:'anywhere',whiteSpace:'pre-wrap',textAlign:customText.alignment,fontSize:Math.max(1,customText.size*factor),letterSpacing:customText.spacing*factor,opacity:customText.opacity/100}}>{customText.content}</TextPaint>;
 }} onClose={()=>setGradientEdit(null)} onConfirm={value=>{
    const change:Partial<Node>={[gradientEdit.key]:value};
    if(gradientEdit.kind==='indicator'){
      const colors=[value.colors[0].color,value.colors[value.colors.length-1].color];
      change.indicator={...indicator,gradient:{colors,reverse:value.reverse}};
    }
    if(gradientEdit.kind==='fill')change.shape={...shape,fill:'gradient'};
    if(gradientEdit.kind==='background')change.background=sampleGradient(value,0).color;
    if(gradientEdit.kind==='text'&&!textSelected)change.color=sampleGradient(value,0).color;
    patch(change);setGradientEdit(null);
 }}/>:null;
 const shapeLabels:Record<IndicatorShape,string>={horizontal:'Horizontal bar',vertical:'Vertical bar',ring:'Circular gauge',semicircle:'Semicircular gauge',segmented:'Segmented bar','radial-segments':'Radial segments'};
 const changeShape=(shape:IndicatorShape)=>patch({...indicatorDimensions(shape),indicator:{...indicator,shape,...(isSegmentedIndicator(shape)?{segmentCount:indicator.segmentCount??DEFAULT_SEGMENT_COUNT,segmentGap:indicator.segmentGap??DEFAULT_SEGMENT_GAP,...(shape==='radial-segments'&&!isSegmentedIndicator(indicator.shape)?{rounded:false}:{})}:{segmentCount:undefined,segmentGap:undefined})}});
 const sourceRange=indicatorSources[active.token]?.max??100;
 const boundRange=Math.min(1000000,Math.max(100,Math.ceil(sourceRange*4),Math.ceil(Math.abs(indicator.min)+1),Math.ceil(Math.abs(indicator.max)+1)));
 const changeRange=(low:number,high:number)=>{if(high>low)patchIndicator({min:low,max:high,thresholds:indicator.thresholds.filter(t=>t.value>=low&&t.value<=high)})};
 const numberSlider=(label:string,value:number,min:number,max:number,fn:(v:number)=>void)=>{
  // Align both bounds to the slider's step grid (native input steps from min).
  // Imported fractional values remain readable; a deliberately tiny imported
  // range with no grid point gets a fine step instead of invalidating the layout.
  const step=sourceRange<=120?.1:1;
  const grid=(v:number)=>Number(v.toFixed(6));
  const low=grid(Math.ceil((min-1e-8)/step)*step),high=grid(Math.floor((max+1e-8)/step)*step);
  const Numeric=Workspace?CompactNumber:LayoutSliderField;
  if(low>high)return <Numeric label={label} value={value} min={min} max={Math.max(min,max)} step={Math.max(Number.EPSILON,(max-min)/100)} onChange={fn}/>;
  return <Numeric label={label} value={value} min={low} max={high} step={step} onChange={next=>fn(grid(Math.max(low,Math.min(high,Math.round(next/step)*step))))}/>;
 };
 const indicatorColor=(label:string,value:string,set:(color:string)=>void,className='cm-compact-row')=>{
  const open=()=>{const dialog=showModal(<OpaqueColorPicker title={label} hex={value.replace('#','')} closeModal={()=>dialog.Close()} onConfirm={hex=>set('#'+hex.replace('#',''))}/>,undefined,{bNeverPopOut:true})};
  return Workspace?<DialogButton className={className} aria-label={label} onClick={open}><span className="cm-compact-label">{label}</span><span className="cm-compact-value"><span className="cm-color-chip" style={{background:value}}/>{value}</span></DialogButton>:button(label+' · '+value,open)
 };
 const graphPaintFields=<>
  {effectiveGraphStyle!=='bars'&&<>
    {select('Graph line',active.graphStrokeGradient?'gradient':'solid',[{data:'solid',label:'Solid'},{data:'gradient',label:'Gradient'}],style=>patch({graphStrokeGradient:style==='gradient'?makeGraphGradient(false):undefined}))}
    {active.graphStrokeGradient?gradientButton('Edit line gradient','graphStrokeGradient','graph',active.graphStrokeGradient):colors('Graph color','color')}
  </>}
  {['area','dual','dual_layer','bars'].includes(effectiveGraphStyle)&&<>
    {select('Graph fill',active.graphFillGradient?'gradient':'solid',[{data:'solid',label:'Solid'},{data:'gradient',label:'Gradient'}],style=>patch({graphFillGradient:style==='gradient'?makeGraphGradient(true):undefined}))}
    {active.graphFillGradient?gradientButton('Edit fill gradient','graphFillGradient','graph',active.graphFillGradient):
     <Focusable flow-children="row" className="cm-compact-row cm-compact-color">
       {indicatorColor('Graph fill color',graphFillBase,color=>patch({graphFillColor:color}),'cm-compact-row cm-compact-color-value')}
       <DialogButton className="cm-reset-color" aria-label="Reset graph fill color" disabled={!active.graphFillColor} onClick={()=>patch({graphFillColor:undefined})}>Reset</DialogButton>
     </Focusable>}
  </>}
  {(active.graphStrokeGradient||active.graphFillGradient||active.graphFillColor)&&<small>Advanced paint only; Native retains the existing graph color.</small>}
 </>;
 const threshold=(index:number,change:{value?:number;color?:string})=>{
  const thresholds=indicator.thresholds.map((t,i)=>i===index?{...t,...change}:t);patchIndicator({thresholds});
 };
 const addThreshold=()=>{
  const count=indicator.thresholds.length;if(count>=2)return;
  const after=count?indicator.thresholds[count-1].value:indicator.min;
  if(after>=indicator.max)return;
  const next=after+(indicator.max-after)*.65;
  patchIndicator({thresholds:[...indicator.thresholds,{value:Math.min(indicator.max,Math.max(after+.0001,Math.round(next*100)/100)),color:count?'#EB5757':'#D7A642'}]});
 };
 const thresholdFields=<>
  <DialogButton aria-label="Threshold colors" aria-expanded={thresholdDisclosure===active.id} onClick={()=>setThresholdDisclosure(thresholdDisclosure===active.id?null:active.id)}>Threshold colors {thresholdDisclosure===active.id?'▾':'›'}</DialogButton>
  {thresholdDisclosure===active.id&&<>
  <small>Threshold colors use the highest reached value (same units as the reading).</small>
  {indicator.thresholds.map((t,i)=><div key={i}>
    {numberSlider('Threshold '+(i+1)+' value',t.value,i?Math.min(t.value,indicator.thresholds[i-1].value+.01):indicator.min,i+1<indicator.thresholds.length?Math.max(t.value,indicator.thresholds[i+1].value-.01):indicator.max,value=>threshold(i,{value}))}
    <Focusable flow-children="row" className="claw-builder-tools">{indicatorColor('Threshold '+(i+1)+' color',t.color,color=>threshold(i,{color}))}{button('Remove threshold '+(i+1),()=>patchIndicator({thresholds:indicator.thresholds.filter((_,index)=>index!==i)}))}</Focusable>
  </div>)}
  {button('Add threshold',addThreshold,indicator.thresholds.length>=2||(indicator.thresholds.length>0&&indicator.thresholds[indicator.thresholds.length-1].value>=indicator.max))}
  </>}
 </>;
 const placementFields=<>{active.kind==='group'&&<small>Drag an element or use X/Y. Layers are drawn back to front.</small>}{owner&&<>{slider('Element X (px)',active.freeX??0,-2000,2000,freeX=>patch({freeX}))}{slider('Element Y (px)',active.freeY??0,-2000,2000,freeY=>patch({freeY}))}{!Workspace&&<Focusable flow-children="row" className="claw-builder-tools">{button('Send backward',()=>shift(-1),owner.children[0].id===active.id||!!active.positionLocked)}{button('Bring forward',()=>shift(1),owner.children[owner.children.length-1].id===active.id||!!active.positionLocked)}</Focusable>}</>}</>;
 const reparent=(id:string)=>{
  if(id===owner?.id)return;
  if(!Workspace){commit(move(layout,active.id,id));return}
  const result=reparentElement(layout,active.id,readFreeBoxes(stage.current,zoom,true),id,{...settings,...appearance});
  if(result.error){E(result.error);return}
  commitGeometry(result.layout);
 };
 const dataFields=<>{owner&&select('Move to group',owner.id,Workspace?[{data:owner.id,label:owner.name},...reparentTargets(layout,active.id)]:all.filter(n=>n.kind==='group'&&!find(active,n.id)).map(n=>({data:n.id,label:n.name})),reparent,!!active.positionLocked)}<Focusable flow-children="row" className="claw-builder-fields">{Workspace?<CompactText label="Name" value={active.name} onChange={name=>patch({name})}/>:<TextField label="Name" value={active.name} onChange={e=>patch({name:e.target.value.slice(0,80)})}/>}<Toggle label="Visible" checked={active.visible} onChange={visible=>patch({visible})}/></Focusable>{active.kind==='metric'&&!customSelected&&select(indicatorSelected?'Indicator source':'Reading',active.token,Object.entries(indicatorSelected?indicatorCatalog:catalog).filter(([token])=>!isCustom(token)).map(([data,label])=>({data,label})),switchReading)}{indicatorSelected&&<>{numberSlider('Minimum value',indicator.min,Math.min(-boundRange,indicator.min),Math.max(indicator.min,indicator.max-.01),low=>changeRange(low,indicator.max))}{numberSlider('Maximum value',indicator.max,Math.min(indicator.max,indicator.min+.01),boundRange,high=>changeRange(indicator.min,high))}<small>{indicatorSources[active.token]?.unit==='°C'?'Temperature limits use °C, including when display uses °F.':('Units: '+(indicatorSources[active.token]?.unit||'FPS'))} · No data shows an empty track with dashes.</small></>}</>;
 const actionFields=owner&&<>{Workspace&&<Focusable flow-children="row" className="claw-builder-tools">{button('Send to back',()=>commit(move(layout,active.id,owner.id,0)),owner.children[0].id===active.id||!!active.positionLocked)}{button('Bring to front',()=>commit(move(layout,active.id,owner.id,owner.children.length-1)),owner.children[owner.children.length-1].id===active.id||!!active.positionLocked)}</Focusable>}{Workspace&&<Focusable flow-children="row" className="claw-builder-tools">{button('Send backward',()=>shift(-1),owner.children[0].id===active.id||!!active.positionLocked)}{button('Bring forward',()=>shift(1),owner.children[owner.children.length-1].id===active.id||!!active.positionLocked)}</Focusable>}<Focusable flow-children="row" className="claw-builder-tools">{button(active.kind==='group'?'Duplicate group':customSelected?'Duplicate element':'Duplicate reading',duplicate,all.length+flatten(active).length>96)}{button(active.kind==='group'?'Delete group & contents':'Delete element',()=>{const next=structuredClone(layout),p=parent(next.root,active.id)!;p.children=p.children.filter(c=>c.id!==active.id);commit(next);S(p.id)})}</Focusable></>;
 const sizeFields=<>{customSelected&&!Workspace&&<>{slider('Width (px)',active.textSize?.width??active.width,1,active.textSize?2000:1000,width=>patch(active.textSize?{textSize:{...active.textSize,width}}:{width}))}{slider('Height (px)',active.textSize?.height??active.height,1,active.textSize?2000:1000,height=>patch(active.textSize?{textSize:{...active.textSize,height}}:{height}))}</>}{canSetMinimumWidth&&slider('Minimum width (px, 0 = auto)',active.minWidth??0,0,240,minWidth=>patch({minWidth:minWidth||undefined}))}{active.kind==='metric'&&<>{!Workspace&&iconSelected&&<>{slider('Icon size (px)',Math.min(active.width,active.height),1,240,size=>patch({width:size,height:size}))}<small>Use Width and Height for the independent icon box. Icon proportions are preserved.</small></>}{!Workspace&&graphSelected&&<><Focusable flow-children="row" className="claw-builder-fields">{slider('Graph width',active.width||180,1,1000,width=>patch({width}))}{slider('Graph height',active.height,1,240,height=>patch({height}))}</Focusable></>}{indicatorSelected&&<>{select('Indicator style',indicator.shape,indicatorShapes.map(data=>({data,label:shapeLabels[data]})),value=>changeShape(value as IndicatorShape))}{!Workspace&&<Focusable flow-children="row" className="claw-builder-fields">{slider('Indicator width (px)',active.width,1,1000,width=>patch({width}))}{slider('Indicator height (px)',active.height,1,240,height=>patch({height}))}</Focusable>}</>}</>}{!(active.kind==='metric'&&(graphSelected||iconSelected||indicatorSelected||customSelected||active.token==='separator'))&&slider('Element scale (%)',active.scale,MIN_ELEMENT_SCALE,MAX_ELEMENT_SCALE,scaleActive)}{Workspace?<><DialogButton aria-expanded={paddingDisclosure===active.id} onClick={()=>setPaddingDisclosure(paddingDisclosure===active.id?null:active.id)}>Padding {paddingDisclosure===active.id?'▾':'›'}</DialogButton>{paddingDisclosure===active.id&&paddingControls}</>:paddingControls}</>;
 const elementFields=<>{indicatorSelected?sizeFields:placementFields}{indicatorSelected?placementFields:sizeFields}</>;
 const graphControls=Workspace&&graphSelected&&<>
   <small className="cm-graph-section">Graph behaviour · Advanced renderer</small>
   {select('History length',String(graph.history),graphHistories.map(n=>({data:String(n),label:n+(autoFgGraph?' points':' frames')})),history=>patchGraph({history:Number(history) as GraphPresentation['history']}))}
   {select('Smoothing',graph.smoothing,graphSmoothing.map(data=>({data,label:data[0].toUpperCase()+data.slice(1)})),smoothing=>patchGraph({smoothing:smoothing as GraphPresentation['smoothing']}))}
   {select('Y-axis scale',graph.axis,[{data:'auto',label:'Auto'},{data:'fixed',label:'Fixed'}],axis=>patchGraph({axis:axis as GraphPresentation['axis']}))}
   {graph.axis==='fixed'&&<><CompactNumber label="Maximum (ms)" value={graph.maxMs} min={5} max={1000} step={.1} onChange={maxMs=>patchGraph({maxMs})}/>{autoFgGraph&&<CompactNumber label="Generated max (FPS)" value={graph.maxFps??120} min={1} max={8000} step={1} onChange={maxFps=>patchGraph({maxFps})}/>}</>}
   <Toggle label="Target line" checked={graph.target} onChange={target=>patchGraph({target})}/>
   {graph.target&&select('Target',String(graph.targetFps),graphTargets.map(n=>({data:String(n),label:n+' FPS · '+(1000/n).toFixed(2)+' ms'})),targetFps=>patchGraph({targetFps:Number(targetFps) as GraphPresentation['targetFps']}))}
   {graph.target&&graph.axis==='fixed'&&(1000/graph.targetFps>graph.maxMs||(autoFgGraph&&graph.targetFps>(graph.maxFps??120)))&&<small>The target exceeds this graph's fixed range.</small>}
   <small>{autoFgGraph?'Auto: measured intervals first, then SDK queued generated FPS, then nominal estimated FG FPS (~). Queued rates are not display timings. Native shows measured intervals only.':'Preview uses simulated samples. Smoothing affects only the line; peak markers retain raw spikes. Native uses the overlay’s default graph style.'}</small>
 </>;
 const customShapeFields=<>
 {select('Shape type',shape.kind,([...creatableShapes,...(creatableShapes.some(k=>k===shape.kind)?[]:[shape.kind])]).map(data=>({data,label:shapeNames[data]})),value=>patch({shape:{...shapeDefault(value as ShapeKind),fill:value==='line'?'none':shape.fill,endColor:shape.endColor,angle:shape.angle,cornerRadius:shapeCornerRadius(shape),lineCap:shape.lineCap}}))}
 {shape.closed&&shape.kind!=='line'&&<>
 {select('Fill',shape.fill,[{data:'solid',label:'Solid'},{data:'gradient',label:'Gradient'},{data:'none',label:'None'}],fill=>patch({shape:{...shape,fill:fill as ShapeSpec['fill']},...(fill!=='gradient'?{fillGradient:undefined}:{})}))}
 {shape.fill==='solid'&&colors('Shape color','color')}
 {shape.fill==='gradient'&&<>{!active.fillGradient&&<>{colors('Start color','color')}{indicatorColor('End color',shape.endColor,endColor=>patchShape({endColor}))}{slider('Gradient angle (°)',shape.angle,-180,360,angle=>patchShape({angle}))}</>}{gradientButton('Edit fill gradient','fillGradient','fill',active.fillGradient??legacyShapeGradient())}</>}
 </>}
 {slider('Opacity (%)',active.opacity,0,100,opacity=>patch({opacity}))}
 {canRoundCorners(shape.kind)&&slider('Corner radius (px)',shapeCornerRadius(shape),0,500,cornerRadius=>patchShape({cornerRadius}))}
 {shape.kind==='slanted'&&slider('Legacy slant (°)',shape.slant,-45,45,slant=>patchShape({slant}))}
 {shape.kind!=='line'&&slider('Skew (°)',active.skew??0,-45,45,skew=>patch({skew}))}
 {(shape.kind==='line'||!shape.closed)&&select('Line cap',shape.lineCap??'round',[{data:'butt',label:'Flat'},{data:'round',label:'Round'}],lineCap=>patchShape({lineCap:lineCap as ShapeSpec['lineCap']}))}
 <Toggle label="Outline" checked={active.outline} onChange={outline=>patch({outline})}/>
 {(active.outline||shape.kind==='line'||!shape.closed)&&<>
 {select('Stroke style',active.strokeGradient?'gradient':'solid',[{data:'solid',label:'Solid'},{data:'gradient',label:'Gradient'}],style=>patch({strokeGradient:style==='gradient'?gradientDefault(active.outlineColor||solidBase,shape.endColor||'#A1D678'):undefined}))}
 {active.strokeGradient?gradientButton('Edit stroke gradient','strokeGradient','stroke',active.strokeGradient):colors('Outline color',active.outline?'outlineColor':'color')}
 {active.outline&&<>{slider('Outline width (px)',active.outlineWidth??1,0,12,outlineWidth=>patch({outlineWidth}))}{slider('Outline opacity (%)',active.outlineOpacity??100,0,100,outlineOpacity=>patch({outlineOpacity}))}</>}
 </>}
 {slider('Rotation (°)',active.rotation??0,-180,180,rotation=>patch({rotation}))}<small>Custom shapes are drawn by Advanced. Native reserves their space without drawing them.</small>
 </>;
 const metricTextControls=<>
 {select('Text width',active.textWidthMode??'reserved',[{data:'reserved',label:'Reserved'},{data:'fit',label:'Fit to content'}],value=>patch({textWidthMode:value==='fit'?'fit':undefined}))}
 {select('Text alignment',active.textAlignment??'inherit',[{data:'inherit',label:'Inherit'},{data:'left',label:'Left'},{data:'center',label:'Center'},{data:'right',label:'Right'}],value=>patch({textAlignment:value==='inherit'?undefined:value as Node['textAlignment']}))}
 {active.textWidthMode==='fit'&&<small>Width follows the current value and may grow. Padding, minimum width and any resized text box are retained.</small>}
 {(active.textWidthMode==='fit'||active.textAlignment)&&<small>Text width and alignment use Advanced. Native keeps the original text layout.</small>}
 </>;
 const textPaintFields=<>
 {select('Text fill',active.fillGradient?'gradient':'solid',[{data:'solid',label:'Solid'},{data:'gradient',label:'Gradient'}],style=>{
  const g=gradientDefault(textBase,'#A1D678');patch({fillGradient:style==='gradient'?g:undefined,...(style==='gradient'&&!textSelected?{color:sampleGradient(g,0).color}:{})});
 })}
 {active.fillGradient&&gradientButton('Edit text gradient','fillGradient','text',active.fillGradient)}
 <Toggle label="Text outline" checked={!!active.textOutline} onChange={enabled=>patch({textOutline:enabled?defaultTextOutline():undefined})}/>
 {active.textOutline&&<>{indicatorColor('Text outline color',active.textOutline.color,color=>patch({textOutline:{...active.textOutline!,color}}))}
 {Workspace?<CompactNumber label="Text outline width (px)" value={active.textOutline.width} min={.25} max={6} step={.25} onChange={width=>patch({textOutline:{...active.textOutline!,width}})}/>:<LayoutSliderField label="Text outline width (px)" value={active.textOutline.width} min={.25} max={6} step={.25} onChange={width=>patch({textOutline:{...active.textOutline!,width}})}/> }
 </>}
 {(active.fillGradient||active.textOutline)&&!textSelected&&<small>Text gradients and glyph outlines use Advanced. Native keeps the selected solid color.</small>}
 </>;
 const groupPaintFields=<>
 {isOverlay&&layout.legacyRootBackground&&<small>Existing background preserved. Choose a color or gradient to replace it, or remove the canvas fill.</small>}
 {select('Background fill',active.backgroundGradient?'gradient':'solid',[{data:'solid',label:'Solid / none'},{data:'gradient',label:'Gradient'}],style=>{
  const g=gradientDefault(backgroundBase,'#5E6AD2');
  patch({backgroundGradient:style==='gradient'?g:undefined,...(style==='gradient'?{background:sampleGradient(g,0).color,...(active.id===layout.root.id&&!active.background?{opacity:appearance.opacity}:{})}:{})});
 })}
 {active.backgroundGradient?<>{gradientButton('Edit background gradient','backgroundGradient','background',active.backgroundGradient)}<small>Advanced gradient; Native uses the first stop color.</small></>:colors('Group / element background','background')}
 </>;
 const appearanceFields=shapeSelected?customShapeFields:<>{textSelected&&<>
 <CompactText label="Text content" value={customText.content} maxLength={240} onChange={content=>patchText({content})}/>
 {slider('Font size (px)',customText.size,1,300,size=>patchText({size}))}
 {slider('Letter spacing (px)',customText.spacing,-5,40,spacing=>patchText({spacing}))}
 {select('Text alignment',customText.alignment,['left','center','right'].map(data=>({data,label:data})),alignment=>patchText({alignment:alignment as TextSpec['alignment']}))}
 {slider('Text opacity (%)',customText.opacity,0,100,opacity=>patchText({opacity}))}
 {slider('Skew (°)',active.skew??0,-45,45,skew=>patch({skew}))}
 {slider('Rotation (°)',active.rotation??0,-180,180,rotation=>patch({rotation}))}
 {textPaintFields}
 <small>Custom text is displayed by Advanced.</small></>}{metricTextSelected&&!textSelected&&<>{metricTextControls}{textPaintFields}</>}{active.kind==='metric'&&canTransformIcon(active.token)&&<>{select('Icon rotation',String(active.iconRotation??0),[0,90,180,270].map(degrees=>({data:String(degrees),label:`${degrees}°`})),value=>patch({iconRotation:Number(value) as IconRotation}))}<Toggle label="Flip horizontally" checked={active.iconFlipX??false} onChange={iconFlipX=>patch({iconFlipX})}/><Toggle label="Flip vertically" checked={active.iconFlipY??false} onChange={iconFlipY=>patch({iconFlipY})}/></>}{!Workspace&&isOverlay&&<>{select('Font family',fontFamily(appearance.font_family??settings.font_family),fontPreviewChoices(false,Boolean(appearance.font_italic??settings.font_italic)),value=>patchAppearance({font_family:fontFamily(value),font_italic:value==='barlow'?false:appearance.font_italic??settings.font_italic}),!(appearance.sans??settings.sans))}<Toggle label={fontItalicLabel(fontFamily(appearance.font_family??settings.font_family))} checked={Boolean(appearance.font_italic??settings.font_italic)} onChange={font_italic=>patchAppearance({font_italic})} disabled={fontFamily(appearance.font_family??settings.font_family)==='barlow'||!(appearance.sans??settings.sans)}/></>}{active.kind==='group'&&active.id!==layout.root.id&&<>{slider('Corner radius',active.cornerRadius??(active.outline?6:0),0,1000,cornerRadius=>patch({cornerRadius}))}{slider('Background skew (°)',active.backgroundSkew??0,-20,20,backgroundSkew=>patch({backgroundSkew}))}</>}{!(active.kind==='metric'&&(graphSelected||iconSelected||indicatorSelected||active.token==='separator'))&&<>{active.kind==='metric'&&select('Font family',active.fontFamily??'inherit',fontPreviewChoices(true,active.fontStyle==='italic'||(active.fontStyle===undefined&&Boolean(appearance.font_italic??settings.font_italic))),value=>patch({fontFamily:value==='inherit'?undefined:fontFamily(value),...(value==='barlow'?{fontStyle:undefined}:{})}),(appearance.sans??settings.sans)===false)}{active.kind==='metric'&&select('Font style',(active.fontFamily??fontFamily(appearance.font_family??settings.font_family))==='barlow'?'normal':active.fontStyle??'inherit',[{data:'inherit',label:'Use global style'},{data:'normal',label:'Normal'},...((active.fontFamily??fontFamily(appearance.font_family??settings.font_family))==='barlow'?[]:[{data:'italic',label:fontItalicLabel(active.fontFamily??fontFamily(appearance.font_family??settings.font_family))}])],value=>patch({fontStyle:value==='inherit'?undefined:value as 'normal'|'italic'}),(appearance.sans??settings.sans)===false||(active.fontFamily??fontFamily(appearance.font_family??settings.font_family))==='barlow')}{active.kind==='metric'&&(active.fontFamily??fontFamily(appearance.font_family??settings.font_family))==='barlow'&&<small>Barlow: normal cut only.</small>}{select('Font weight',active.fontWeight||'inherit',[{data:'inherit',label:'Automatic (group / plugin)'},...['light','regular','semibold','bold'].map((data,index)=>({data,label:fontWeightNames(active.fontFamily??fontFamily(appearance.font_family??settings.font_family))[index]+((active.fontFamily??fontFamily(appearance.font_family??settings.font_family))==='quantico'&&[0,2].includes(index)?' (fallback)':'')}))],value=>patch({fontWeight:value==='inherit'?undefined:value as FontWeight}),(appearance.sans??settings.sans)===false)}{(appearance.sans??settings.sans)===false&&<small>Enable Use bundled font in Colors &amp; Fonts to choose font family and weight.</small>}</>}{isOverlay&&<><Focusable flow-children="row" className="claw-builder-fields">{slider('Corner radius',appearance.rounding,0,1000,rounding=>patchAppearance({rounding}))}{slider('Overlay background opacity (%)',(active.background||active.backgroundGradient)?active.opacity:appearance.opacity,0,100,opacity=>(active.background||active.backgroundGradient)?patch({opacity}):patchAppearance({opacity}))}</Focusable><Focusable flow-children="row" className="claw-builder-tools">{button('Pill shape',()=>patchAppearance({rounding:1000}))}</Focusable><Toggle label="Superscript units (°C, MHz, GiB, ms, W, %)" checked={appearance.unit_superscript} onChange={unit_superscript=>patchAppearance({unit_superscript})}/></>}{active.kind==='metric'&&<>{Workspace&&graphSelected&&<small className="cm-graph-section">Graph appearance · Advanced renderer</small>}{graphSelected&&(Workspace?select('Graph style',graph.style,[{data:'inherit',label:'Use overlay style'},...graphStyleChoices.map(({id,label})=>({data:id,label}))],style=>patchGraph({style:style as GraphNodeStyle})):select('Graph style',appearance.graph_style,graphStyleChoices.map(({id,label})=>({data:id,label})),graph_style=>patchAppearance({graph_style:graph_style as GraphStyle})))}{Workspace&&active.token==='graph.framegen'&&<small>Auto selects measured FG intervals, SDK queued FG FPS, or estimated FG FPS (~).</small>}{active.token==='separator'&&<>
    {select('Separator orientation',active.axis,[{data:'row',label:'Horizontal'},{data:'column',label:'Vertical'}],axis=>patch({axis:axis as Node['axis']}))}
    <Focusable flow-children="row" className="claw-builder-fields">
      {!Workspace&&slider('Line length (px)',active.width,1,1000,width=>patch({width}))}
      {slider('Line thickness (px)',active.height,1,20,height=>patch({height}))}
      {slider('Line corner radius (px)',active.cornerRadius??0,0,10,cornerRadius=>patch({cornerRadius}))}
      {slider('Line opacity (%)',active.separatorOpacity??100,0,100,separatorOpacity=>patch({separatorOpacity}))}
    </Focusable>
  </>}{Workspace&&graphSelected?graphPaintFields:colors(indicatorSelected?'Fill color':iconSelected?'Icon color':graphSelected?'Graph color':active.token==='separator'?'Separator color':'Color override','color')}
 {Workspace&&graphSelected&&<CompactNumber disabled={graph.style==='bars'||(graph.style==='inherit'&&appearance.graph_style==='bars')} label="Line thickness (px)" value={graph.thickness} min={.5} max={3} step={.5} onChange={thickness=>patchGraph({thickness})}/>}
 {graphControls}
 {indicatorSelected&&<>{select('Fill style',indicator.gradient?'gradient':'solid',[{data:'solid',label:'Solid'},{data:'gradient',label:'Gradient'}],style=>patch({indicator:{...indicator,gradient:style==='gradient'?{colors:[active.color||'#5AB6D9','#D7A642'],reverse:false}:undefined},fillGradient:undefined}))}
 {indicator.gradient&&!active.fillGradient&&<>{select('Gradient colors',String(indicator.gradient.colors.length),[{data:'2',label:'2 colors'},{data:'3',label:'3 colors'}],count=>{const g=indicator.gradient!;patchIndicator({gradient:{...g,colors:count==='3'?[g.colors[0],'#A1D678',g.colors[g.colors.length-1]]:[g.colors[0],g.colors[g.colors.length-1]]}})})}{indicator.gradient.colors.map((c,index)=>indicatorColor('Gradient color '+(index+1),c,color=>{const g=indicator.gradient!;patchIndicator({gradient:{...g,colors:g.colors.map((old,j)=>j===index?color:old)}})}))}<Toggle label="Reverse gradient" checked={indicator.gradient.reverse} onChange={reverse=>patchIndicator({gradient:{...indicator.gradient!,reverse}})}/><small>Colors span the full range. An active threshold replaces the gradient with its solid color.</small></>}
 {indicator.gradient&&gradientButton('Edit advanced gradient','fillGradient','indicator',active.fillGradient??legacyIndicatorGradient())}
 {active.fillGradient&&<small>Advanced gradient; active thresholds override it. Native uses the two endpoint colors.</small>}
 {indicatorColor('Track color',indicator.trackColor,trackColor=>patchIndicator({trackColor}))}{slider('Thickness (px)',indicator.thickness,1,120,thickness=>patchIndicator({thickness}))}{isSegmentedIndicator(indicator.shape)&&<>{slider('Segments',indicator.segmentCount??DEFAULT_SEGMENT_COUNT,2,32,segmentCount=>patchIndicator({segmentCount}))}{slider('Segment gap (px)',indicator.segmentGap??DEFAULT_SEGMENT_GAP,0,24,segmentGap=>patchIndicator({segmentGap}))}<small>Filled segments approximate the reading. Gaps and rounded radial ends adapt to small sizes.</small></>}<Toggle label="Rounded ends" checked={indicator.rounded} onChange={rounded=>patchIndicator({rounded})}/>{slider('Fill opacity (%)',indicator.fillOpacity,0,100,fillOpacity=>patchIndicator({fillOpacity}))}{slider('Track opacity (%)',indicator.trackOpacity,0,100,trackOpacity=>patchIndicator({trackOpacity}))}{thresholdFields}</>}</>}{indicatorSelected&&<DialogButton aria-label="Background & outline" aria-expanded={appearanceDisclosure===active.id} onClick={()=>setAppearanceDisclosure(appearanceDisclosure===active.id?null:active.id)}>Background & outline {appearanceDisclosure===active.id?'▾':'›'}</DialogButton>}{!textSelected&&(!indicatorSelected||appearanceDisclosure===active.id)&&<>{active.kind==='group'?groupPaintFields:colors('Group / element background','background')}{(active.background||active.backgroundGradient)&&active.id!==layout.root.id&&slider('Background opacity (%)',active.opacity,0,100,opacity=>patch({opacity}))}<Toggle label={metricTextSelected?'Box outline':'Outline'} checked={active.outline} onChange={outline=>patch({outline})}/>{active.kind==='group'&&active.outline&&<>{colors('Outline color','outlineColor')}<Focusable flow-children="row" className="claw-builder-fields">{slider('Outline thickness (px)',active.outlineWidth??1,0,12,outlineWidth=>patch({outlineWidth}))}{slider('Outline opacity (%)',active.outlineOpacity??100,0,100,outlineOpacity=>patch({outlineOpacity}))}</Focusable></>}</>}</>;
 const positionFields=<>{select('Anchor',layout.anchor,anchors.map(data=>({data,label:data==='center-left'?'Center left':data==='center-right'?'Center right':data})),setAnchor)}<Focusable flow-children="row" className="claw-builder-fields">{slider('Horizontal offset',layout.x,0,2000,x=>commit({...layout,x}))}{slider(layout.anchor.startsWith('center-')?'Vertical offset from center':'Vertical offset',layout.y,layout.anchor.startsWith('center-')?-2000:0,2000,y=>commit({...layout,y}))}</Focusable></>;
 const preview=(highlight='',view=layout)=><><div ref={stage} className="claw-builder-stage" data-free={!!view.root.free} tabIndex={0} role="region" aria-label="Scrollable overlay preview" title={Workspace?"Pinch to zoom. Drag to pan the preview.":"Scroll only when the overlay exceeds this view"} onKeyDown={event=>{if(event.target!==event.currentTarget)return;const directions:Record<string,[number,number]>={ArrowLeft:[-60,0],ArrowRight:[60,0],ArrowUp:[0,-60],ArrowDown:[0,60]};const delta=directions[event.key];if(delta&&(event.currentTarget.scrollWidth>event.currentTarget.clientWidth||event.currentTarget.scrollHeight>event.currentTarget.clientHeight)){event.preventDefault();event.stopPropagation();event.currentTarget.scrollBy({left:delta[0],top:delta[1],behavior:'auto'})}}}><div className="claw-builder-screen" style={{width:previewContent.width,height:previewContent.height,padding:PREVIEW_SAFE_MARGIN}}><div className="claw-builder-game-screen" style={{position:'relative',width:previewContent.width-PREVIEW_SAFE_MARGIN*2,height:previewContent.height-PREVIEW_SAFE_MARGIN*2,overflow:'hidden'}}><div style={{position:'relative',width:(previewContent.width-PREVIEW_SAFE_MARGIN*2)/zoom,height:(previewContent.height-PREVIEW_SAFE_MARGIN*2)/zoom,transform:`scale(${zoom})`,transformOrigin:'top left'}}><ModularHud layout={view} settings={{...settings,...appearance,enabled:true}} data={initialData} selected={highlight||(Workspace&&!inspect?'':active.id)} onSelect={choose}/></div></div></div></div>{geometry&&<div aria-hidden="true" ref={geometryPreview} style={{position:'fixed',left:-100000,top:-100000,width:(previewContent.width-PREVIEW_SAFE_MARGIN*2)/zoom,height:(previewContent.height-PREVIEW_SAFE_MARGIN*2)/zoom,visibility:'hidden',pointerEvents:'none'}}><ModularHud layout={geometry.next} settings={{...settings,...appearance,enabled:true}} data={initialData} selected="" onSelect={()=>{}}/></div>}</>;
 const saveForm=saveOpen&&<Focusable flow-children="column" className="claw-builder-save-style" style={{padding:'5px 7px',borderTop:'1px solid #2b3643'}}>
 {select('Style slot',saveSlot,[...(freeSlot?[{data:'new',label:'+ New style'}]:[]),...styleSlotIds.filter(id=>styleStore.presets[id]).map(id=>({data:id,label:styleStore.names[id]||'Style '+id}))],slot=>{SaveSlot(slot);StyleName(slot==='new'?'':styleStore.names[slot]||'');SaveMessage('')})}
 <TextField label="Style name" value={styleName} disabled={saving} onChange={event=>StyleName(event.target.value.slice(0,24))}/>
 {saveSlot!=='new'&&<small>Replaces this style with the current editor draft.</small>}
 {button(saving?'Saving…':saveSlot==='new'?'Save new style':'Overwrite style',()=>void saveStyle(),saving||!onSaveStyle||(saveSlot==='new'&&!freeSlot))}
 {saveMessage&&<div role="status" style={{fontSize:12,padding:'4px 0'}}>{saveMessage}</div>}
 </Focusable>;
 const toggleSave=()=>{if(!saveOpen&&saveSlot==='new'&&!freeSlot){const slot=styleSlotIds.find(id=>styleStore.presets[id])!;SaveSlot(slot);StyleName(styleStore.names[slot]||'');}SaveOpen(!saveOpen)};
 const undo=()=>{const prev=past[past.length-1];if(prev){F([layout,...future]);AF([appearance,...appearanceFuture]);P(past.slice(0,-1));AP(appearancePast.slice(0,-1));L(prev);A(appearancePast[appearancePast.length-1])}};
 const redo=()=>{const next=future[0];if(next){P([...past,layout]);AP([...appearancePast,appearance]);F(future.slice(1));AF(appearanceFuture.slice(1));L(next);A(appearanceFuture[0])}};

 const replaceDraft=(doc:Layout,look:Partial<BuilderAppearance>={},slot?:string,newDesign=false)=>{
   try{
     const valid=validate(splitLegacyTdp(doc));
     migrationNew.current=newDesign;
     const next={rounding:settings.rounding??10,opacity:settings.opacity??80,graph_style:settings.graph_style??'line',unit_superscript:settings.unit_superscript??false,...look};
     P([...past.slice(-39),layout]);AP([...appearancePast.slice(-39),appearance]);F([]);AF([]);
     L(valid);A(next);S(valid.root.id);Inspect(false);E('');SaveOpen(false);
     Saved(slot?{slot,snapshot:JSON.stringify([valid,next])}:null);
   }catch(e){E(String(e))}
 };
 const finishFreeMigration=(converted:Layout)=>{
   const previous=snapshot(),next=JSON.stringify([converted,appearance]);
   if(initialSnapshot.current===previous)initialSnapshot.current=next;
   if(saved?.snapshot===previous)Saved({...saved,snapshot:next});
   L(converted);E('');onMigrated?.(converted);
 };
 const [geometry,setGeometry]=useState<{next:Layout;before:{x:number;y:number};done?:()=>void}|null>(null);
 const geometryPreview=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
   if(!geometry)return;
   const candidate=geometryPreview.current?.querySelector<HTMLElement>('.modular-hud > .hud-group-node');
   const host=geometryPreview.current;
   if(!candidate||!host){setGeometry(null);E('Wait for the preview to finish measuring.');return}
   const b=candidate.getBoundingClientRect(),g=host.getBoundingClientRect();
   const diffX=geometry.before.x-(b.left-g.left),diffY=geometry.before.y-(b.top-g.top);
   const dx=Math.abs(diffX)<.1?0:diffX,dy=Math.abs(diffY)<.1?0:diffY;
   const next={...geometry.next,x:Math.round((geometry.next.x+(layout.anchor.endsWith('right')?-dx:dx))*1000)/1000,y:Math.round((geometry.next.y+(layout.anchor.startsWith('bottom')?-dy:dy))*1000)/1000};
   setGeometry(null);
   try{validate(next)}catch{E('Cannot preserve the position with this overlay anchor. Adjust the overlay offset first.');return}
   commit(next);geometry.done?.();
 },[geometry]);
 if(migrating)return <FreeMigration key={layout.root.id} layout={layout} settings={{...settings,...appearance}} transparentNew={migrationNew.current} onDone={finishFreeMigration} onCancel={()=>closeModal?.()} topSafeInset={topSafeInset}/>;
 const unchanged=snapshot()===initialSnapshot.current;
 const currentSlot=saved?.snapshot===snapshot()?saved.slot:unchanged?settings.active_style:null;
 if(Workspace)return <Workspace {...{gradientPanel,dirty:!unchanged,currentSlot,layout,active,owner,choose,inspect,Inspect,commit,commitGeometry,patch,add,appearance,patchAppearance,
   settings:{...settings,...appearance},elementFields,appearanceFields,dataFields,actionFields,positionFields,preview,
   undo,redo,canUndo:!!past.length,canRedo:!!future.length,zoom,setZoom,setZoomView:zoomView,previewViewport,overlaySize,screenSize,
   styleStore,saveForm,toggleSave,saveOpen,saving,replaceDraft,apply,close,error,topSafeInset,preferFree,guardTextEnter}}/>;
 if(gradientPanel)return gradientPanel;
 // SteamOS draws the status/navigation row over routed plugin pages. Reserve
 // its height INSIDE the fixed page box so the footer remains at its old Y.
 // DevLab uses zero inset because its page has no SteamOS status overlay.
 return <Focusable flow-children="column" className="claw-builder-page" style={{paddingTop:8+Math.max(0,topSafeInset)}} onCancelButton={event=>{event.preventDefault();event.stopPropagation();close()}}>
 <style>{previewFontCSS}</style>
 <style>{`
 .claw-builder-page{width:100%;height:calc(100dvh - 80px);max-height:calc(100dvh - 80px);min-height:0;padding:8px;background:#0b1016;box-sizing:border-box;overflow:hidden}
 .claw-builder{width:100%;height:100%;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) clamp(330px,30vw,420px);gap:8px;color:#e9eef5;box-sizing:border-box}
 .claw-builder[data-orientation="horizontal"]{grid-template-columns:minmax(0,1fr);grid-template-rows:clamp(106px,13dvh,126px) minmax(0,1fr)}
 .claw-builder[data-orientation="vertical"]{grid-template-columns:clamp(310px,29vw,380px) minmax(0,1fr)}
 .claw-builder[data-orientation="horizontal"] .claw-builder-properties{max-width:none}
 .claw-builder *{box-sizing:border-box}.claw-builder-preview,.claw-builder-panel{background:#121922;border:1px solid #2b3544;border-radius:10px;min-width:0;min-height:0}
 .claw-builder-preview{display:flex;flex-direction:column;padding:7px}.claw-builder-preview-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px}.claw-builder-preview-head strong{font-size:16px}.claw-builder small{color:#9eafc5;font-size:12px;line-height:1.35}
 .claw-builder-preview-tools{display:flex;align-items:center;gap:6px}.claw-builder-preview-tools button{width:auto!important;min-width:75px!important;padding:5px 10px!important;font-size:12px!important}.claw-builder-stage{position:relative;flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#6a859b #172c38;touch-action:pan-x pan-y;border:1px solid #456078;border-radius:8px;background:linear-gradient(150deg,#587687,#172c38 75%)}.claw-builder-stage:focus-visible{outline:2px solid #96c6ee;outline-offset:-2px}.claw-builder-screen{position:relative;margin-inline:0}.claw-builder .modular-hud{width:max-content}.claw-builder .hud-node{white-space:nowrap;min-width:0}.claw-builder-preview-note{padding-top:6px}
 .claw-builder-panel{display:flex;flex-direction:column;padding:10px;overflow:hidden}.claw-builder-panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 2px 8px}.claw-builder-panel-head strong{font-size:15px}.claw-builder-panel-head button{width:auto!important;min-width:72px!important;font-size:12px!important;padding:5px 10px!important}
 .claw-builder-menu{flex:1;overflow:auto;scrollbar-width:thin;padding:2px}.claw-builder-accordion{background:#10161e;border:1px solid #29333f;border-radius:10px;overflow:hidden;margin-bottom:8px}.claw-builder-accordion[data-selected=true]{background:#151d27;border-color:#3b5678}.claw-builder-accordion-button{width:100%!important;min-height:58px!important;margin:0!important;padding:8px!important;border:0!important;border-radius:0!important;background:#121a23!important;text-align:left!important;display:flex!important;align-items:center;gap:10px}.claw-builder-accordion[data-selected=true] .claw-builder-accordion-button{background:#1b2c43!important}.claw-builder-icon{display:flex;align-items:center;justify-content:center;flex:none;width:34px;height:34px;border-radius:7px;background:#243449;color:#e1e6ed}.claw-builder-card-title{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.claw-builder-card-title strong{font-size:15px}.claw-builder-card-body{padding:10px 8px 12px;border-top:1px solid #2b3643;min-width:0}.claw-builder-card-body>div{margin-bottom:9px}
 .claw-builder-tools{display:flex;gap:8px;margin:8px 0}.claw-builder-tools>*{min-width:0;flex:1}.claw-builder-tree{max-height:42vh;overflow:auto;scrollbar-width:thin}.claw-builder h3{font-size:14px;margin:12px 0 7px}.claw-builder button{white-space:normal!important}.claw-builder button:disabled{opacity:.45}.claw-builder button:focus{background-color:#365270!important}.claw-builder-error{color:#ffb9b9;padding:8px}
 .claw-builder .claw-slider-control,.claw-builder .claw-slider-native{display:block;width:100%;min-width:0}.claw-builder .claw-slider-heading{display:grid;grid-template-columns:minmax(0,1fr) minmax(56px,max-content);gap:12px;align-items:center;padding:8px 0}.claw-builder .claw-slider-label{white-space:normal;overflow-wrap:anywhere;line-height:1.3}.claw-builder .claw-slider-number{min-width:56px;text-align:right;font-variant-numeric:tabular-nums}.claw-builder .claw-slider-native>*,.claw-builder .claw-slider-native input[type=range]{width:100%!important;max-width:100%!important;min-width:0!important}
 .claw-builder-preview-controls{display:flex;align-items:center;min-width:0;width:100%}.claw-builder-preview-controls .claw-slider-control{flex:1;min-width:0}.claw-builder-preview-controls .claw-slider-heading{padding:0 0 2px}.claw-builder-preview-controls .claw-slider-number{min-width:34px}
 .claw-builder[data-orientation="horizontal"] .claw-builder-preview{display:grid;grid-template-columns:minmax(0,1fr) 188px;gap:8px;align-items:stretch}.claw-builder[data-orientation="horizontal"] .claw-builder-preview-head{grid-column:2;grid-row:1;min-width:0;padding:4px 6px;align-self:start;border:1px solid #3c526a;border-radius:8px;background:#152436}.claw-builder[data-orientation="horizontal"] .claw-builder-stage{grid-column:1;grid-row:1;min-width:0}
 .claw-builder-menu{display:grid;grid-template-columns:clamp(300px,34%,430px) minmax(0,1fr);gap:8px;overflow:hidden;min-height:0}.claw-builder-navigator,.claw-builder-properties{min-width:0;min-height:0}.claw-builder-navigator,.claw-builder-property-scroll{overflow:auto;scrollbar-width:thin}.claw-builder-properties{display:flex;flex-direction:column}.claw-builder-property-scroll{flex:1;min-height:0}.claw-builder-actions{flex:none;display:flex;gap:8px;padding:8px 2px 2px;border-top:1px solid #2b3643}.claw-builder-actions button{flex:1;min-width:0;min-height:38px!important;padding:5px 8px!important}.claw-builder-tree{max-height:none}.claw-builder-properties .claw-builder-accordion{margin-bottom:5px}.claw-builder-panel-head{padding-bottom:4px}
 .claw-builder-panel{padding:7px}.claw-builder-panel-head{height:38px;padding:0 2px 4px}.claw-builder-panel-head .claw-builder-tools{margin:0}.claw-builder-panel-head button{padding:4px 9px!important;min-height:30px!important}
 .claw-builder-accordion-button{min-height:40px!important;padding:4px 7px!important;gap:7px!important}.claw-builder-icon{height:24px;width:24px;min-width:24px}.claw-builder-card-title strong{font-size:14px}.claw-builder-card-title small{font-size:11px;line-height:1.1}.claw-builder-properties .claw-builder-card-title{flex-direction:row;align-items:baseline;gap:8px}.claw-builder-properties .claw-builder-card-title small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.claw-builder-card-body{padding:5px 7px 6px}.claw-builder-card-body>div{margin-bottom:3px}.claw-builder-tree-row{display:flex;align-items:center;min-width:0}.claw-builder-tree-row .claw-builder-tree-select{flex:1;min-width:0;width:100%!important;text-align:left;padding:4px 6px!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap!important}.claw-builder-tree button{min-height:32px!important;font-size:13px!important;font-weight:400!important}.claw-builder-tree-select strong{font-weight:700}
 .claw-builder-tools{margin:3px 0}.claw-builder-tools button{min-height:30px!important;padding:3px 6px!important;font-size:12px!important}.claw-builder-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;align-items:start}.claw-builder-fields>*{min-width:0;max-width:100%}.claw-builder-fields .claw-slider-heading{padding:3px 0}.claw-builder-properties .claw-builder-card-body :is(input,select){min-height:30px!important}.claw-builder-properties .claw-builder-card-body :is([class*="DialogButton"],[class*="dropdown"]){min-height:32px!important}
 @media(max-width:800px){.claw-builder{grid-template-columns:minmax(0,1fr) 300px;gap:8px}.claw-builder-preview-tools{flex-wrap:wrap}}
 `}</style>
 {/* Keep preview → controls in a column so Up/Down leaves Zoom; Left/Right stays available to its native slider. The menu below supplies cross-panel navigation. */}
 <Focusable flow-children="column" className="claw-builder" onKeyDownCapture={guardTextEnter} onKeyUpCapture={guardTextEnter} data-orientation={overlaySize.width>=overlaySize.height?'horizontal':'vertical'}>
 <Focusable flow-children="column" className="claw-builder-preview"><div className="claw-builder-preview-head"><Focusable flow-children="row" className="claw-builder-preview-controls"><LayoutSliderField label="Zoom (%)" value={Math.round(zoom*200)} min={100} max={200} step={10} onChange={value=>Z(value/200)}/></Focusable></div>
 {preview()}
 </Focusable>
 <Focusable flow-children="column" className="claw-builder-panel"><div className="claw-builder-panel-head"><strong>Layout controls</strong><Focusable flow-children="row" className="claw-builder-tools">{button('Undo',undo,!past.length)}{button('Redo',redo,!future.length)}</Focusable></div>
 <Focusable flow-children="row" className="claw-builder-menu"><Focusable flow-children="column" className="claw-builder-navigator">
 {card('structure','Elements',`${all.length}/96 elements · select or add`,'☷',<><Focusable flow-children="column" className="claw-builder-tree">{tree(layout.root)}</Focusable><h3>Add an element</h3>{select('Reading',token,Object.entries(catalog).filter(([token])=>!isCustom(token)).map(([data,label])=>({data,label})),T)}<Focusable flow-children="row" className="claw-builder-tools">{button('+ Group',()=>add('group'),all.length>=96)}{button('+ Reading',()=>add('metric'),all.length>=96)}</Focusable></>)}
 </Focusable><Focusable flow-children="column" className="claw-builder-properties"><Focusable flow-children="column" className="claw-builder-property-scroll">
 {card('element','Selected element',`${active.kind==='group'?'Group':'Reading'} · ${active.name}`,'▣',<>{placementFields}{dataFields}{actionFields}</>)}

 {card('appearance','Appearance','Scale, spacing, color and background','◉',<>{sizeFields}{appearanceFields}</>)}
 {active.id===layout.root.id&&card('position','Position on screen','Anchor and horizontal / vertical offset','⌖',positionFields)}
 </Focusable>{saveForm}<Focusable flow-children="row" className="claw-builder-actions">{button('Save style',toggleSave,saving||!onSaveStyle)}{onExport&&button('Export JSON',()=>{try{onExport(validate(layout),appearance)}catch(e){E(String(e))}},saving)}{button('Apply layout',apply,saving)}{button('Cancel',close,saving)}</Focusable></Focusable></Focusable>{error&&<div role="alert" className="claw-builder-error">{error}</div>}</Focusable>
 </Focusable></Focusable>;
}
