import {ShapePathEditor} from './ShapePathEditor';
import {ShapePaint} from './CustomShape';
import {isCustomShape,isCustomText,shapeDefault,shapeNames,creatableShapes,type ShapeKind} from './custom-shapes';
import {FiSquare,FiType} from 'react-icons/fi';
import {builtInTemplates} from './templates';
import {emptyTemplateLibrary,scanTemplates,type TemplateOrientation} from './template-library';
import {SavedOverlayPreview} from './SavedOverlayPreview';
import { designName } from './design-name';
import { themeCSS } from '../ui-theme';
import {
  FiArrowLeft,
  FiFolder,
  FiCheck,
  FiMaximize,
  FiRotateCcw,
  FiRotateCw,
  FiEye,
  FiEyeOff,
  FiChevronDown,
  FiChevronUp,
  FiChevronRight,
  FiPlus,
  FiMinus,
  FiLayers, FiEdit2, FiSliders, FiMoreHorizontal, FiGrid, FiCrosshair, FiLock, FiKey, FiCopy, FiClipboard, FiX,
} from 'react-icons/fi';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  GamepadButton,
  DialogButton,
  DropdownItem,
  Focusable,
  ToggleField,
  TextField,
  showModal,
} from '@decky/ui';
import {
  FaChartBar,
  FaGripVertical,
  FaMicrochip,
  FaMemory,
  FaBatteryThreeQuarters,
  FaClock,
  FaBolt,
  FaChartLine,
  FaMinus,
  FaLayerGroup,
  FaDesktop,
} from 'react-icons/fa';
import { MetricIcon } from './MetricIcon';
import { metricIcons,isIcon } from './icon-data';
import { catalog, find, flatten, group, metric, move, parent, preset, validate, splitLegacyTdp, type Layout, type Node } from './model';
import { readFreeBoxes, placeFree, nudgeFree, snapFree, type Box } from './free-layout';
import { arrangeGroups, type Alignment, type Arrange } from './align';
import { selectableElement, toggleSelection, selectionFrame, translateSelection } from './selection';
import {copyElementStyle,canPasteElementStyle,pasteElementStyle,elementStyleFields,elementStyleValue,type ElementStyleClipboard,type StyleKey} from './element-style';
import { useResizeEditor } from './ResizeEditor';
import {useMultiTransformEditor} from './MultiTransformEditor';
import {canGroupSelection,groupSelectionTargets,groupSelection,type GroupSelectionAction} from './selection-group';
import { usePreviewTouch } from './usePreviewTouch';
import type {PreviewView} from './preview-touch';
import { previewFontCSS } from './preview-fonts';
import {fontPreviewChoices} from "./font-preview";
import {fontFamily,fontItalicLabel,fontWeightNames} from './font-options';
import { gameScenes } from './scene';
import { studioCSS } from './studio-css';
import { CompactSelect, CompactNumber, CompactToggle, CompactText } from './CompactControls';
import {ReadingPicker,ReadingScreen} from './ReadingPicker';
import { OpaqueColorPicker, defaultColors, colorRows, type Settings, type ColorKey } from '../controller';
import type { BuilderStyleStore, BuilderAppearance } from './Builder';
import { styleSlotIds, styleMetricUpdatesFrom } from '../style-presets';

function GroupSelectionIcon(){
  return <FiFolder aria-hidden="true" data-group-icon="true"/>;
}
// Steam's DialogButton owns its focus/paint layers. Keep the button in a
// bounded header separate from the preview so even an opaque native button
// or focus pseudo-element can never cover the thumbnail. The header is the
// single semantic selection control for both pointer and controller input.
function SavedOverlayCard({name,templateId,disabled=false,onSelect,children}:{name:string;templateId?:string;disabled?:boolean;onSelect:()=>void;children:ReactNode}){
  return <div className="cm-saved-card" data-template-id={templateId}>
    <div className="cm-saved-card-header">
      <DialogButton className="cm-saved-card-select" aria-label={name} disabled={disabled} onClick={onSelect}><span>{name}</span></DialogButton>
    </div>
    {children}
  </div>;
}
type Size = { width: number; height: number };
export type StudioProps = {
  layout: Layout;
  gradientPanel?: ReactNode;
  active: Node;
  owner?: Node;
  settings: Settings;
  styleStore: BuilderStyleStore;
  inspect: boolean;
  Inspect: (v: boolean) => void;
  choose: (id: string) => void;
  commit: (l: Layout) => void;
  commitGeometry: (l: Layout, done?:()=>void) => void;
  patch: (change: Partial<Node>) => void;
  add: (kind: 'group' | 'metric', reading?: string, extra?:Partial<Node>) => void;
  patchAppearance: (a: Partial<BuilderAppearance>) => void;
  appearance: BuilderAppearance;
  elementFields: ReactNode;
  dataFields?: ReactNode;
  actionFields?: ReactNode;
  appearanceFields: ReactNode;
  positionFields: ReactNode;
  preview: (highlight?: string, view?: Layout) => ReactNode;
  dirty: boolean;
  currentSlot?: string | null;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  setZoom: (n: number) => void;
  setZoomView: (view:PreviewView) => void;
  previewViewport: Size;
  overlaySize: Size;
  screenSize: Size;
  saveForm: ReactNode;
  toggleSave: () => void;
  saveOpen: boolean;
  saving: boolean;
  replaceDraft: (doc: Layout, look?: Partial<BuilderAppearance>, slot?: string,newDesign?:boolean) => void;
  apply: () => void;
  close: () => void;
  error: string;
  topSafeInset: number;
  preferFree?: boolean;
  guardTextEnter: (event: any) => void;
};
type Panel = 'metrics' | 'colors' | 'background' | 'position' | 'new' | 'library' | 'add' | null;
const tabs = ['Elements', 'Edit', 'Overlay'] as const;
const editSections = ['Size & position', 'Style', 'Data'] as const;
const globalSections = ['Position', 'Appearance', 'Typography'] as const;
const globalPanels = ['position', 'background', 'colors'] as const;
const scenes = ['Cyberpunk', 'Fantasy', 'Racing', 'Dark', 'Light', 'Grid'] as const;
const icons: Record<string, typeof FaChartBar> = {
  fps: FaChartLine,
  cpu: FaMicrochip,
  gpu: FaDesktop,
  ram: FaMemory,
  vram: FaMemory,
  battery: FaBatteryThreeQuarters,
  time: FaClock,
  tdp: FaBolt,
  graph: FaChartLine,
  separator: FaMinus,
};
const alignLabels:Record<Alignment,string>={'left':'Left','center-x':'H. center','right':'Right','top':'Top','center-y':'V. center','bottom':'Bottom'};
function AlignIcon({direction}:{direction:Alignment}){
 const vertical=['top','center-y','bottom'].includes(direction);
 const end=direction==='right'||direction==='bottom',center=direction==='center-x'||direction==='center-y';
 const line=end?21:center?12:3;
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><g transform={vertical?'rotate(90 12 12)':undefined}><path d={`M${line} 2V22`}/><rect x={end?7:center?5:3} y="5" width="14" height="5" rx="1"/><rect x={end?13:center?8:3} y="15" width="8" height="5" rx="1"/></g></svg>;
}
export function compactLayout(): Layout {
  const row = (name: string, ...keys: string[]) =>
    group(
      name,
      keys.map((key) => metric(key, key.endsWith('.label') ? { minWidth: 58 } : {})),
      { gap: 12 },
    );
  const fps = group(
    'FPS',
    [
      group('Frame rate', [
        metric('fps.value', { scale: 195, color: '#a2f75c' }),
        metric('fps.label', { scale: 135 }),
      ]),
      metric('graph', { width: 170, height: 22, color: '#a2f75c' }),
    ],
    { axis: 'column', align: 'start', gap: 6 },
  );
  return {
    schema: 'claw-modular-layout',
    version: 1,
    anchor: 'top-left',
    x: 6,
    y: 6,
    paddingX: 13,
    paddingY: 12,
    root: group(
      'Overlay',
      [
        fps,
        row('CPU', 'cpu.label', 'cpu.load', 'cpu.temp'),
        row('GPU', 'gpu.label', 'gpu.load', 'gpu.temp'),
        row('RAM', 'ram.label', 'ram.value'),
        row('Battery', 'battery.value', 'battery.power'),
      ],
      { axis: 'column', align: 'start', gap: 10 },
    ),
  };
}
export function Studio(p: StudioProps) {
  const { layout, active, settings: s, patchAppearance: look, choose, Inspect, inspect } = p;
  const [panel, set] = useState<Panel>('metrics'),
    [reading, selectReading] = useState('fps.value');
  const [readingOpen,setReadingOpen]=useState(false);
  const restoreReadingFocus=useRef(false);
  const [indicatorReading,setIndicatorReading]=useState('indicator.cpu.load');
  const [editSection,setEditSection] = useState<typeof editSections[number]>('Size & position');
  const [overlaySection,setOverlaySection] = useState<typeof globalSections[number]>('Position');
  const [addSection,setAddSection] = useState<'Readings'|'Icons'|'Indicators'|'Groups'|'Custom'>('Readings');
  const [more,setMore] = useState(false);
  const [templateCategory,setTemplateCategory]=useState<TemplateOrientation>('horizontal');
  const [templateLibrary,setTemplateLibrary]=useState(emptyTemplateLibrary);
  const [templateLoading,setTemplateLoading]=useState(false);
  const [templateScanFailure,setTemplateScanFailure]=useState(false);
  const [templateRevision,refreshTemplateLibrary]=useState(0);
  useEffect(()=>{
    if(panel!=='new')return;
    let active=true;
    setTemplateLoading(true);setTemplateScanFailure(false);
    void scanTemplates().then(value=>{if(active)setTemplateLibrary(value)}).catch(()=>{if(active)setTemplateScanFailure(true)}).finally(()=>{if(active)setTemplateLoading(false)});
    return()=>{active=false};
  },[panel,templateRevision]);
  const [pathEditor,setPathEditor]=useState<{node:Node;creating:boolean}|null>(null);
  const [colorDetails,setColorDetails] = useState(false);
  useEffect(()=>setMore(false),[active.id]);
  const [reorder, grip] = useState(''),
    scroll = useRef<HTMLDivElement>(null);
  const [expanded, expand] = useState<Set<string>>(new Set());
  useEffect(()=>{
    if(!inspect)return;
    const parents:string[]=[];
    let current=parent(layout.root,active.id);
    while(current&&current.id!==layout.root.id){parents.push(current.id);current=parent(layout.root,current.id)}
    if(parents.length)expand(previous=>parents.every(id=>previous.has(id))?previous:new Set([...previous,...parents]));
  },[inspect,active.id,layout.root]);
  const [fit, fitMode] = useState(true);
  // Reordering is a draft within the draft. Confirming creates one undo step.
  const [previewOrder, setPreviewOrder] = useState<Layout | null>(null);
  const moveDraft = useRef<Layout|null>(null);
  const stageOrder=(value:Layout|null)=>{moveDraft.current=value;setPreviewOrder(value)};
  const [moveMode,setMoveMode]=useState<'position'|'layers'>('position');
  const moveModeRef=useRef<'position'|'layers'>('position');
  const switchMoveMode=()=>{const next=moveModeRef.current==='position'?'layers':'position';moveModeRef.current=next;setMoveMode(next)};

  const previewRef=useRef<HTMLDivElement>(null);
  const [dragDoc,setDragDoc]=useState<Layout|null>(null);
  const [guides,setGuides]=useState<{x?:number;y?:number}>({});
  const [snap,setSnap]=useState(true);
  const [grid,setGrid]=useState(false);
  const [gridOrigin,setGridOrigin]=useState({x:0,y:0});
  const suppressCanvasClick=useRef(false);
  type Drag={id:string;pointer:number;sx:number;sy:number;raw:Box;peers:Box[];originX:number;originY:number;zoom:number;next:Layout|null;target:string};
  const drag=useRef<Drag|null>(null);
  const [highlight, focusMetric] = useState('');
  const [checked,setChecked]=useState<string[]>([]);
  const [alignOpen,setAlignOpen]=useState(false);
  const [multiEdit,setMultiEdit]=useState(false);
  const [alignError,setAlignError]=useState('');
  const [groupError,setGroupError]=useState('');
  const [keyObject,setKeyObject]=useState('');
  const [spacingMode,setSpacingMode]=useState<'between'|'fixed'>('between');
  const [horizontalGap,setHorizontalGap]=useState(24);
  const [verticalGap,setVerticalGap]=useState(24);
  const [clipboard,setClipboard]=useState<ElementStyleClipboard|null>(null);
  const [pasteOpen,setPasteOpen]=useState(false);
  const [styleKeys,setStyleKeys]=useState<StyleKey[]>([]);
  const [outlineOptionsOpen,setOutlineOptionsOpen]=useState(false);
  const eligible=(n:Node)=>clipboard?canPasteElementStyle(layout,n.id,clipboard):selectableElement(layout,n);
  const selectedElements=checked.filter(id=>{const n=find(layout.root,id);return !!n&&eligible(n)});
  const multi=selectedElements.length>0;
  const frame=selectionFrame(layout,selectedElements);
  const editingSelection=multiEdit&&!!frame;
  const alignIds=multi?selectedElements:inspect&&selectableElement(layout,active)?[active.id]:[];
  const alignAvailable=!clipboard&&alignIds.length>0&&(multi?!!frame:true);
  const singleAlign=alignIds.length===1;
  const keyId=spacingMode==='fixed'&&alignAvailable&&selectedElements.includes(keyObject)?keyObject:'';
  const moveSelection=(axis:'x'|'y',value:number)=>{
    if(!frame)return;
    const delta=value-frame[axis].value;
    const next=translateSelection(layout,selectedElements,axis==='x'?delta:0,axis==='y'?delta:0);
    if(next!==layout)p.commit(next);
  };
  const editSelection=()=>{if(frame){setPasteOpen(false);setAlignOpen(false);setAlignError('');setMultiEdit(true);Inspect(false);set('metrics')}};
  const aligning=alignOpen&&alignAvailable;
  const pasteAvailable=!!clipboard&&selectedElements.length>0;
  const pasting=pasteOpen&&pasteAvailable;
  const fields=clipboard?elementStyleFields(layout,clipboard,selectedElements):[];
  const selectedStyleKeys=styleKeys.filter(k=>fields.some(f=>f.key===k));
  const clearSelection=()=>{setGroupError('');setChecked([]);setKeyObject('');setSpacingMode('between');setAlignOpen(false);setAlignError('');setPasteOpen(false);setMultiEdit(false)};
  const toggleElement=(id:string)=>{
    const n=find(layout.root,id);if(!n||!eligible(n))return;
    if(selectedElements.includes(id)){setChecked(selectedElements.filter(x=>x!==id));setAlignOpen(false);setPasteOpen(false)}
    else setChecked(clipboard?[...selectedElements,id]:toggleSelection(layout,selectedElements,id))
    setAlignError('');setGroupError('');
  };
  const clearClipboard=()=>{setClipboard(null);setStyleKeys([]);clearSelection()};
  const copyStyle=()=>{
    const result=copyElementStyle(layout,active.id,s);if(!result)return;
    clearSelection();setClipboard(result);setStyleKeys([]);setOutlineOptionsOpen(false);open('metrics');
  };
  const startPaste=()=>{if(pasteAvailable){setAlignOpen(false);setPasteOpen(true)}};
  const pasteDraft=pasting&&clipboard?pasteElementStyle(layout,clipboard,selectedElements,selectedStyleKeys):layout;
  const commitPaste=()=>{
    if(!pasting||!selectedStyleKeys.length)return;
    if(pasteDraft!==layout)p.commit(pasteDraft);
    setPasteOpen(false);
  };
  const toggleStyleKey=(key:StyleKey)=>setStyleKeys(old=>old.includes(key)?old.filter(k=>k!==key):[...old,key]);
  const outlineDetails=fields.filter(f=>['outlineColor','outlineWidth','outlineOpacity'].includes(f.key));
  const targetNoun=clipboard?.kind==='group'?(selectedElements.length===1?'group':'groups'):(selectedElements.length===1?'element':'elements');
  const arrange=(operation:Arrange)=>{
    const result=arrangeGroups(layout,alignIds,readFreeBoxes(previewRef.current,p.zoom),'gap' in operation&&keyId?{...operation,keyId}:operation);
    setAlignError(result.error||'');
    if(result.layout!==layout)p.commitGeometry(result.layout);
  };
  const groupingAvailable=!clipboard&&canGroupSelection(layout,selectedElements);
  const groupingTargets=groupingAvailable?groupSelectionTargets(layout,selectedElements):[];
  const regroup=(action:GroupSelectionAction)=>{
    const result=groupSelection(layout,selectedElements,readFreeBoxes(previewRef.current,p.zoom,true),action,s);
    setGroupError(result.error||'');
    if(result.layout===layout||!result.groupId)return;
    const id=result.groupId,next=result.layout;
    p.commitGeometry(next,()=>{
      clearSelection();
      const groups=new Set(expanded);
      for(let n=find(next.root,id);n;n=parent(next.root,n.id))groups.add(n.id);
      expand(groups);
      choose(id);Inspect(false);focusMetric(id);set('metrics');setMore(false);
    });
  };
  useEffect(()=>{
    if(checked.length!==selectedElements.length)setChecked(selectedElements);
    if(!alignAvailable)setAlignOpen(false);
    if(keyObject&&!keyId)setKeyObject('');
    if(!pasteAvailable)setPasteOpen(false);
    if(!frame)setMultiEdit(false);
  },[layout,checked,clipboard,keyObject,keyId,inspect,active.id]);
  useLayoutEffect(()=>{
    const el=previewRef.current;if(!el)return;
    const ids=new Set(selectedElements);
    for(const node of el.querySelectorAll<HTMLElement>('.hud-node[data-node-id]')){
      if(ids.has(node.dataset.nodeId!))node.dataset.multiSelected='true';
      else delete node.dataset.multiSelected;
      if(keyId&&node.dataset.nodeId===keyId)node.dataset.keyObject='true';
      else delete node.dataset.keyObject;
    }
  },[layout,checked,p.zoom,clipboard,pasteOpen,styleKeys,keyId]);
  const resize=useResizeEditor({layout,id:inspect?active.id:highlight,zoom:p.zoom,preview:previewRef,enabled:!multi&&!reorder&&!dragDoc&&!p.saveOpen,snap,commit:p.commit,freezeZoom:()=>fitMode(false)});
  const transform=useMultiTransformEditor({layout,ids:selectedElements,zoom:p.zoom,preview:previewRef,enabled:multi&&selectedElements.length>=2&&!clipboard&&!reorder&&!dragDoc&&!p.saveOpen&&!aligning&&!pasting&&!p.gradientPanel,snap,commit:p.commit,freezeZoom:()=>fitMode(false)});
  const draft = transform.draft || resize.draft || dragDoc || (reorder && previewOrder ? previewOrder : pasteDraft);
  useLayoutEffect(()=>{
    const el=previewRef.current;if(!el||!grid)return;
    const owner=parent(draft.root,inspect?active.id:highlight)||draft.root;
    const pad=owner.id===draft.root.id?draft:owner;
    const measure=()=>{const b=readFreeBoxes(el,p.zoom)[owner.id],host=el.getBoundingClientRect();if(!b)return;
     const origin={x:(b.x+(pad.paddingLeft??pad.paddingX??0))*p.zoom-host.left,y:(b.y+(pad.paddingTop??pad.paddingY??0))*p.zoom-host.top};
     setGridOrigin(old=>Math.abs(old.x-origin.x)<.25&&Math.abs(old.y-origin.y)<.25?old:origin);
    };
    measure();el.addEventListener('scroll',measure,true);
    const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);ro?.observe(el);
    return()=>{el.removeEventListener('scroll',measure,true);ro?.disconnect()};
  },[grid,p.zoom,draft,inspect,active.id,highlight]);
  const gridStep=8*p.zoom*(p.zoom<.5?Math.ceil(.5/p.zoom):1);


  const root = draft.root;
  const finishMove = (accept: boolean) => {
    if (accept && moveDraft.current) p.commit(moveDraft.current);
    stageOrder(null);
    grip('');
  };
  useEffect(() => {
    stageOrder(null);
    grip('');
  }, [layout, inspect, p.saveOpen]);
  const [backdrop, changeBackdrop] = useState(0);
  const design = p.currentSlot
    ? p.styleStore.names[p.currentSlot] || 'Style ' + p.currentSlot
    : designName(layout);
  const display = p.screenSize.width + ' × ' + p.screenSize.height;
  const toggleMove = (id: string) => {
    if (reorder) {
      finishMove(true);
      return;
    }
    if(multi||find(layout.root,id)?.positionLocked)return;
    focusMetric(id);
    moveModeRef.current='position';setMoveMode('position');
    stageOrder(null);
    grip(id);
  };
  useLayoutEffect(()=>{
    if(!reorder)return;
    const target=Array.from(scroll.current?.querySelectorAll<HTMLElement>('[data-layer-id]')||[]).find(el=>el.dataset.layerId===reorder);
    if(target&&(!target.closest('.cm-row')?.contains(target.ownerDocument.activeElement)||!target.ownerDocument.activeElement?.isConnected))target.focus({preventScroll:true});
  },[reorder,previewOrder]);
  const moveFocus = () => {
    const n =
      (highlight && find(root, highlight)) ||
      (inspect ? find(root, active.id)?.children[0] : root.children[0]);
    if (n && n.id !== root.id) toggleMove(n.id);
  };

  useEffect(()=>{if(inspect&&(panel==='add'||panel==='library'||panel==='new'))set('metrics')},[inspect,panel]);
  const screenTab = inspect || editingSelection ? 'Edit' : panel === 'position' || panel === 'colors' || panel === 'background' ? 'Overlay' : 'Elements';
  const transient = p.saveOpen || panel === 'add' || panel === 'library' || panel === 'new';
  const tabBlocked = !!reorder || resize.active || transform.active || p.saving;
  const open = (next: Panel) => {
    if(resize.active)resize.finish(false);
    if(transform.isActive())transform.finish(false);
    clearSelection();
    if (p.saveOpen) p.toggleSave();
    setMore(false);focusMetric('');
    set(next);
    stageOrder(null);
    grip('');
    Inspect(false);
  };
  const reveal = (id: string) => {
    clearSelection();
    focusMetric(id);
    choose(id);
    set('metrics');
    setMore(false);
    grip('');
  };
  // A group name is a canvas selection, not an expand or inspector action.
  // Edit remains available as a separate tab for the selected group.
  const selectGroupOnCanvas=(id:string)=>{
    clearSelection();
    choose(id);Inspect(false);focusMetric(id);set('metrics');setMore(false);grip('');
  };
  const switchTab=(tab:typeof tabs[number])=>{
    if(tabBlocked)return;
    setAlignOpen(false);setAlignError('');
    if(tab==='Elements'&&multi){setMultiEdit(false);setAlignOpen(false);setPasteOpen(false);Inspect(false);set('metrics');return}
    if(tab==='Elements'){open('metrics');return}
    if(tab==='Overlay'){open(globalPanels[globalSections.indexOf(overlaySection)]);return}
    if(multi&&frame){editSelection();return}
    if(multi)return;
    clearSelection();
    const id=highlight&&find(layout.root,highlight)?highlight:active.id;
    if(p.saveOpen)p.toggleSave();
    set('metrics');setMore(false);choose(id);
  };
  const cycleTab=(delta:number)=>{
    if(tabBlocked||transient)return;
    const index=tabs.indexOf(screenTab);
    switchTab(tabs[(index+delta+tabs.length)%tabs.length]);
  };
  const back = () => {
    if(transform.isActive())transform.finish(false);
    else if(resize.active)resize.finish(false);
    else if (p.saveOpen) open('metrics');
    else if (reorder) finishMove(false);
    else if (pasting)setPasteOpen(false);
    else if (aligning){setAlignOpen(false);setAlignError('')}
    else if (editingSelection)setMultiEdit(false);
    else if (multi)clearSelection();
    else if(more)setMore(false);
    else if (inspect) open('metrics');
    else if (panel === 'add' || panel === 'library' || panel === 'new'||screenTab==='Overlay') open('metrics');
    else p.close();
  };
  const add = () => {
    if (!inspect) {
      // The tree is the source of selection: add to a focused group or
      // the selected metric's parent; a blank overlay targets its root.
      const id=highlight&&find(layout.root,highlight)?highlight:active.id;
      choose(id);
    }
    setAddSection('Readings');setEditSection('Size & position');open('add');
  };
  const {width:virtualWidth,height:virtualHeight}=p.screenSize;
  const fitZoom = Math.min(1,Math.max(.01,Math.min((p.previewViewport.width-22)/virtualWidth,(p.previewViewport.height-22)/virtualHeight)));
  useEffect(() => {
    if (fit && p.overlaySize.width && Math.abs(fitZoom - p.zoom) > 0.001) p.setZoom(fitZoom);
  }, [fit, fitZoom, p.overlaySize.width, p.zoom]);
  const pageKey=pasting?'paste':aligning?'align':editingSelection?'selection-edit':transient ? (p.saveOpen?'save':panel==='add'?addSection:panel==='new'?'templates-'+templateCategory:panel) : screenTab==='Edit' ? (more?'actions':resize.mode?'scale':editSection) : screenTab==='Overlay' ? overlaySection : 'layers';
  useEffect(() => {
    const el=scroll.current;
    if(el)el.scrollTop=0;
  },[pageKey,active.id]);
  // Restore focus to the selected layer when going back from its inspector,
  // and to the new section when controller tabs remove the previous target.
  useEffect(()=>{
    const el=scroll.current;
    const doc=el?.ownerDocument;
    if(!el||!doc)return;
    const timer=setTimeout(()=>{
      if(doc.activeElement!==doc.body&&doc.activeElement?.isConnected)return;
      const candidates=Array.from(el.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)'));
      const selected=screenTab==='Elements'&&candidates.find(n=>n.dataset.layerId===active.id);
      (selected||candidates[0])?.focus();
    },0);
    return()=>clearTimeout(timer);
  },[pageKey,screenTab,active.id]);
  const load = (doc: Layout, look?: Partial<BuilderAppearance>, slot?: string, newDesign=false) => {
    clearClipboard();
    p.replaceDraft(doc, look, slot,newDesign);
    open('metrics');
    expand(new Set());
    fitMode(true);
  };
  const slots = styleSlotIds.filter((id) => p.styleStore.presets[id]);
  // Keep preview IDs stable while browsing. Selecting is the only operation
  // that replaces the current draft; both scanning and category changes are
  // read-only and never write settings or apply a layout.
  const templateCards=useMemo(()=>panel==='new'?builtInTemplates.filter(t=>t.orientation===templateCategory).map(template=>({id:template.id,name:template.name,preview:template.create(),create:template.create})):[],[panel,templateCategory]);
  const localTemplateCards=useMemo(()=>templateLibrary[templateCategory].map(template=>({id:template.id,name:template.name,preview:template,create:()=>({layout:structuredClone(template.layout),appearance:structuredClone(template.appearance)})})),[templateLibrary,templateCategory]);
  const renderTemplateCards=(cards:{id:string;name:string;preview:{layout:Layout;appearance:Partial<BuilderAppearance>};create:()=>{layout:Layout;appearance:Partial<BuilderAppearance>}}[])=>{
    const columns=templateCategory==='vertical'?2:1;
    return <Focusable flow-children="column" className="cm-template-gallery" data-orientation={templateCategory}>
      {Array.from({length:Math.ceil(cards.length/columns)},(_,index)=><Focusable flow-children="row" className="cm-template-row" key={cards[index*columns].id}>
        {cards.slice(index*columns,(index+1)*columns).map(card=><SavedOverlayCard name={card.name} templateId={card.id} key={card.id} onSelect={()=>{const design=card.create();load(design.layout,design.appearance,undefined,true)}}>
          <SavedOverlayPreview layout={card.preview.layout} settings={{...s,...card.preview.appearance}} maxHeight={templateCategory==='vertical'?164:128} minHeight={templateCategory==='vertical'?164:64}/>
        </SavedOverlayCard>)}
      </Focusable>)}
    </Focusable>;
  };
  const savedOverlay = (id: string) => {
    const saved = p.styleStore.presets[id] as Partial<Settings>;
    const data = { ...s, ...saved, ...styleMetricUpdatesFrom(saved, s) };
    const doc = saved.modular_layout ?? preset(data.hud_orientation, data);
    const {
      colors,
      fontsize,
      sans,
      font_weight,
      token_weights,
      token_colors,
      custom_labels,
      background,
      rounding,
      opacity,
      graph_style,
      unit_superscript,
    } = data;
    const look = {
        colors: { ...defaultColors, ...colors },
        fontsize,
        sans,
        font_weight,
        font_family:fontFamily(saved.font_family),
        font_italic:fontFamily(saved.font_family)!=="barlow"&&!!saved.font_italic,
        token_weights,
        token_colors,
        custom_labels,
        background,
        rounding,
        opacity,
        graph_style,
        unit_superscript,
      };
    return {doc:validate(splitLegacyTdp(doc)),look,data:{...data,...look}};
  };
  const loadStyle=(id:string)=>{try{const {doc,look}=savedOverlay(id);load(doc,look,id)}catch{ /* Invalid slot cannot replace the active draft. */ }};
  const stamp = (n: Node, values: Partial<Node>) => {
    const doc = structuredClone(layout);
    Object.assign(find(doc.root, n.id)!, values);
    p.commit(doc);
  };
  const beginDrag=(event:React.PointerEvent<HTMLDivElement>)=>{
    if(drag.current||resize.isActive()||transform.isActive()){event.preventDefault();event.stopPropagation();return}
    suppressCanvasClick.current=false;
    if(transform.down(event)||resize.down(event)){suppressCanvasClick.current=true;return}
    if(multi||reorder||p.saveOpen||event.button!==0)return;
    const target=(event.target as Element).closest<HTMLElement>('[data-move-handle]');
    if(!target)return; // body tap only selects; a drag here can pan the preview
    const targetId=target.dataset.moveHandle!;
    const n=find(layout.root,targetId),owner=n&&parent(layout.root,n.id);
    if(!n||n.positionLocked||!owner?.free)return;
    suppressCanvasClick.current=true;
    const boxes=readFreeBoxes(previewRef.current,p.zoom), box=boxes[n.id],host=boxes[owner.id];
    if(!box||!host)return;
    const pad=owner.id===layout.root.id?layout:owner;
    const ox=host.x+(pad.paddingLeft??pad.paddingX??0),oy=host.y+(pad.paddingTop??pad.paddingY??0);
    const win=event.currentTarget.getBoundingClientRect();
    drag.current={id:n.id,pointer:event.pointerId,sx:event.clientX,sy:event.clientY,raw:{x:n.freeX??0,y:n.freeY??0,width:box.width,height:box.height},
      peers:owner.children.filter(c=>c.id!==n!.id&&boxes[c.id]).map(c=>({...boxes[c.id],x:boxes[c.id].x-ox,y:boxes[c.id].y-oy})),
      originX:ox*p.zoom-win.left,originY:oy*p.zoom-win.top,zoom:p.zoom,next:null,target:targetId};
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();event.stopPropagation();
  };
  const dragMove=(event:React.PointerEvent<HTMLDivElement>)=>{
    if(transform.move(event)||resize.move(event))return;
    const d=drag.current;if(!d||event.pointerId!==d.pointer)return;
    const dx=event.clientX-d.sx,dy=event.clientY-d.sy;
    if(!d.next&&Math.hypot(dx,dy)<3)return;
    fitMode(false);
    const raw={...d.raw,x:d.raw.x+dx/d.zoom,y:d.raw.y+dy/d.zoom};
    const placed=snap?snapFree(raw,d.peers):{x:raw.x,y:raw.y,guideX:undefined,guideY:undefined};
    d.next=placeFree(layout,d.id,placed.x,placed.y);setDragDoc(d.next);focusMetric(d.id);
    setGuides({x:placed.guideX===undefined?undefined:d.originX+placed.guideX*d.zoom,y:placed.guideY===undefined?undefined:d.originY+placed.guideY*d.zoom});
    event.preventDefault();
  };
  const endDrag=(event:React.PointerEvent<HTMLDivElement>,accept:boolean)=>{
    if(transform.up(event,accept)||resize.up(event,accept))return;
    const d=drag.current;if(!d||event.pointerId!==d.pointer)return;
    drag.current=null;setDragDoc(null);setGuides({});
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
    if(accept&&d.next)p.commit(d.next)
    event.preventDefault();event.stopPropagation();
  };
  const previewTouch=usePreviewTouch({
    zoom:p.zoom,setView:p.setZoomView,freezeFit:()=>fitMode(false),
    suppressClick:()=>{suppressCanvasClick.current=true},
    elementActive:()=>!!drag.current||resize.isActive()||transform.isActive(),
    cancelEdits:()=>{
      if(drag.current){drag.current=null;setDragDoc(null);setGuides({})}
      if(resize.isActive())resize.finish(false);
      if(transform.isActive())transform.finish(false);
    },
    previewHidden:!!p.gradientPanel,
  });
  const previewDown=(e:React.PointerEvent<HTMLDivElement>)=>{if(!previewTouch.down(e))beginDrag(e)};
  const previewMove=(e:React.PointerEvent<HTMLDivElement>)=>{if(!previewTouch.move(e))dragMove(e)};
  const previewEnd=(e:React.PointerEvent<HTMLDivElement>,accept:boolean,lost=false)=>{
    if(!previewTouch.end(e,accept,lost))endDrag(e,accept);
  };
  const shift = (id: string, delta: number) => {
    const current=moveDraft.current||layout;
    const container=parent(current.root,id),n=find(current.root,id);
    if(!container||!n||n.positionLocked)return;
    const index=container.children.indexOf(n)+delta;
    if(index>=0&&index<container.children.length)stageOrder(move(current,id,container.id,index));
  };
  const applyMoveDirection=(dx:number,dy:number)=>{
    if(!reorder||(!dx&&!dy))return false;
    if(moveModeRef.current==='layers'){
      // Layers are displayed front-to-back, opposite to their paint order.
      if(dy)shift(reorder,-dy);
    }else stageOrder(nudgeFree(moveDraft.current||layout,reorder,dx,dy));
    return true;
  };
  // Steam sends native GamepadButton events, not browser keydown, and
  // onGamepadDirection is only the navigation phase. Handle the actual press
  // before navigation, including repeats, even if focus is outside the row.
  const moveButtonDown=(event:{detail:{button:GamepadButton};preventDefault:()=>void;stopPropagation:()=>void})=>{
    if(!reorder)return false;
    const key=event.detail.button;
    const dx=key===GamepadButton.DIR_LEFT?-1:key===GamepadButton.DIR_RIGHT?1:0;
    const dy=key===GamepadButton.DIR_UP?-1:key===GamepadButton.DIR_DOWN?1:0;
    if(!applyMoveDirection(dx,dy))return false;
    event.preventDefault();event.stopPropagation();return true;
  };
  const row = (n: Node, depth = 0, tree = false): ReactNode => {
    const category =
      flatten(n)
        .find((v) => v.kind === 'metric')
        ?.token.split('.')[0] || '';
    const Icon = isCustomShape(n.token)?FiSquare:isCustomText(n.token)?FiType:n.kind==='metric'&&n.token.startsWith('indicator.')?FaChartBar:icons[category] || FaLayerGroup;
    const spread = tree && expanded.has(n.id);
    return (
      <div key={n.id} className="cm-layer-branch" data-layer-kind={n.kind}>
        <Focusable
          flow-children="row"
          className="cm-row"
          style={{ paddingLeft: Math.min(depth, 4) * 8 }}
          data-kind={n.kind}
          data-selected={multi?selectedElements.includes(n.id):active.id===n.id || highlight===n.id}
          data-muted={!n.visible}
          data-moving={reorder === n.id}
          data-key-object={keyId===n.id}
          onFocusCapture={event=>{if(n.kind!=='group'||(event.target as Element).closest?.('[data-layer-id]'))focusMetric(n.id)}}
          onGamepadFocus={event=>{if(n.kind!=='group'||(event.target as Element|null)?.closest?.('[data-layer-id]'))focusMetric(n.id)}}
          onOptionsButton={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if(!multi)toggleMove(n.id);
          }}
          onOptionsActionDescription="Move"
          onButtonDown={event=>{moveButtonDown(event)}}

        >
          {(clipboard?n.kind===clipboard.kind:parent(root,n.id)?.free)&&<DialogButton
            className="cm-group-check" {...{role:"checkbox"}} aria-label={'Select '+(n.kind==='group'?'group ':'element ')+n.name}
            aria-checked={selectedElements.includes(n.id)}
            disabled={!eligible(n)||!!reorder||resize.active||transform.active}
            onClick={()=>toggleElement(n.id)}
          ><span className="cm-compact-check" data-checked={selectedElements.includes(n.id)}>{selectedElements.includes(n.id)&&<FiCheck/>}</span></DialogButton>}
          <DialogButton
            disabled={!!n.positionLocked||multi}
            aria-label={'Reorder ' + n.name}
            aria-pressed={reorder === n.id}
            onClick={() => toggleMove(n.id)}
          >
            <FaGripVertical />
          </DialogButton>
          <DialogButton className="cm-name" data-layer-id={n.id} onClick={() => (reorder ? finishMove(true) : tree&&n.kind==='group' ? selectGroupOnCanvas(n.id) : multi ? toggleElement(n.id) : reveal(n.id))}>
            {n.kind==='group'?<GroupSelectionIcon/>:isIcon(n.token)?<MetricIcon token={n.token} width="1.2em" height="1.2em" color="currentColor"/>:<Icon />}
            <span>{n.name}</span>{n.positionLocked&&<FiLock aria-label="Locked"/>}{keyId===n.id&&<FiKey className="cm-key-icon" aria-label="Key object"/>}{clipboard?.sourceId===n.id&&<small className="cm-style-source">Source</small>}
          </DialogButton>
          {n.kind==='group'&&<small className="cm-child-count" aria-label={n.children.length+' children'}>{n.children.length} {n.children.length===1?'item':'items'}</small>}
          <DialogButton
            disabled={multi}
            aria-label={(n.visible ? 'Hide ' : 'Show ') + n.name}
            onClick={() => (reorder ? finishMove(true) : stamp(n, { visible: !n.visible }))}
          >
            {n.visible ? <FiEye /> : <FiEyeOff />}
          </DialogButton>
          <DialogButton
            aria-label={(tree && n.kind === 'group' ? (spread?'Collapse ':'Expand ') : 'Edit ') + n.name}
            aria-expanded={tree&&n.kind==='group'?spread:undefined}
            onClick={() => {
              if (reorder) {
                finishMove(true);
                return;
              }
              if (!tree || n.kind !== 'group') {
                if(multi)toggleElement(n.id);else reveal(n.id);
                return;
              }
              const next = new Set(expanded);
              spread ? next.delete(n.id) : next.add(n.id);
              expand(next);
            }}
          >
            {spread ? <FiChevronDown /> : <FiChevronRight />}
          </DialogButton>
        </Focusable>
        {reorder === n.id && (
          <Focusable flow-children="column" className="cm-layer-move">
            <Focusable flow-children="row" className="cm-layer-move-head">
              <small className="cm-free-coords">{moveMode==='position'? 'X '+(n.freeX??0)+' · Y '+(n.freeY??0)+' px · D-pad 1 px':'D-pad ↑ Front / ↓ Back'}</small>
              <DialogButton onClick={switchMoveMode} aria-label="Toggle position or layer movement">X · {moveMode==='position'?'Layers':'Position'}</DialogButton>
            </Focusable>
            <Focusable flow-children="row" className="claw-builder-tools">
            <DialogButton disabled={parent(root, n.id)?.children[0] === n} onClick={() => shift(n.id, -1)}>
              Backward
            </DialogButton>
            <DialogButton
              disabled={parent(root, n.id)?.children.slice(-1)[0] === n}
              onClick={() => shift(n.id, 1)}
            >
              Forward
            </DialogButton>
            <DialogButton onClick={() => finishMove(true)}>Done</DialogButton>
            </Focusable>
          </Focusable>
        )}
        {spread && <div className="cm-layer-children">{[...n.children].reverse().map((child) => row(child, depth + 1, true))}</div>}
      </div>
    );
  };
  const pick = (key: ColorKey, label: string) => {
    const dialog = showModal(
      <OpaqueColorPicker
        title={label}
        hex={s.colors[key]}
        closeModal={() => dialog.Close()}
        onConfirm={(hex) => look({ colors: { ...s.colors, [key]: hex } })}
      />,
      undefined,
      { bNeverPopOut: true },
    );
  };
  const zoom = (delta: number) => {
    fitMode(false);
    p.setZoom(Math.max(0.1, Math.min(5, Math.round((p.zoom + delta) * 10) / 10)));
  };
  const controls = (id: Panel) => {
    switch (id) {
      case 'metrics':
        return (
          <>
            <small>Front → back · top layer is drawn above lower layers</small>{[...root.children].reverse().map((n) => row(n, 0, true))}
            {!root.children.length && <DialogButton onClick={add}>Add metric</DialogButton>}
          </>
        );
      case 'position':
        return (
          <>
            <CompactToggle label="Auto scale to resolution" checked={layout.autoScale!==false} onChange={autoScale=>{p.commit({...layout,autoScale});fitMode(true)}}/>
            <small>{layout.autoScale!==false?'Design resolution · '+p.screenSize.width+' × '+p.screenSize.height:'Fixed pixel size · no automatic scaling'}</small>
            <small className="cm-label">Anchor</small>
            <Focusable flow-children="column" className="cm-anchor-layout">
              <Focusable flow-children="column" className="cm-anchor-grid" aria-label="Overlay anchor">
                {[
                  ['top-left','top-center','top-right'],
                  ['center-left',null,'center-right'],
                  ['bottom-left','bottom-center','bottom-right']
                ].map((line,i)=><Focusable key={i} flow-children="row" className="cm-anchor-row">
                  {line.map((anchor,j)=>anchor?<DialogButton key={anchor} aria-label={'Anchor '+anchor.replace('-', ' ')} aria-pressed={layout.anchor===anchor} onClick={()=>p.commit({...layout,anchor,y:anchor.startsWith('center-')?(layout.anchor.startsWith('center-')?layout.y:0):Math.max(0,layout.y)})}><span className="cm-anchor-dot"/></DialogButton>:<span key={j} className="cm-anchor-empty" aria-hidden="true"/>)}
                </Focusable>)}
              </Focusable>
              <Focusable flow-children="column" className="cm-position-tools">
                <CompactToggle label="Snap / smart guides" checked={snap} onChange={setSnap}/>
              </Focusable>
            </Focusable>
            <CompactNumber label="Horizontal offset" min={0} max={2000} step={1} value={layout.x} onChange={x=>p.commit({...layout,x})}/>
            <CompactNumber label={layout.anchor.startsWith('center-')?'Vertical offset from center':'Vertical offset'} min={layout.anchor.startsWith('center-')?-2000:0} max={2000} step={1} value={layout.y} onChange={y=>p.commit({...layout,y})}/>
            <Focusable flow-children="row" className="claw-builder-tools">
              <DialogButton onClick={()=>p.commit({...layout,x:0,y:0})}>Reset X / Y offsets</DialogButton>
              <DialogButton onClick={()=>reveal(root.id)}>Edit overlay group</DialogButton>
            </Focusable>
          </>
        );
      case 'colors':
        return (
          <>
            <CompactToggle label="Use bundled font" checked={s.sans} onChange={(sans) => look({ sans })} />
            <CompactSelect label="Font family" value={fontFamily(s.font_family)} disabled={!s.sans}
              options={fontPreviewChoices(false,!!s.font_italic)} onChange={(value)=>look({font_family:fontFamily(value),font_italic:value==='barlow'?false:s.font_italic})}/>
            <CompactToggle label={fontItalicLabel(fontFamily(s.font_family))} checked={!!s.font_italic}
              disabled={!s.sans||fontFamily(s.font_family)==='barlow'} onChange={(font_italic)=>look({font_italic})}/>
            {s.font_family==='quantico'&&<small>Quantico has Regular and Bold. Light and SemiBold use the available cuts.</small>}
            <CompactNumber
              label="Text size (px)"
              min={12}
              max={28}
              step={1}
              value={s.fontsize}
              onChange={(fontsize) => look({ fontsize })}
            />
            <CompactSelect
              label="Font weight"
              value={s.font_weight}
              disabled={!s.sans}
              options={['light', 'regular', 'semibold', 'bold'].map((data,index) => ({data,label:fontWeightNames(fontFamily(s.font_family))[index]+(s.font_family==='quantico'&&[0,2].includes(index)?' (fallback)':'')}))}
              onChange={(value) => look({ font_weight: value as Settings['font_weight'] })}
            />
            <CompactToggle
              label="Superscript units"
              checked={s.unit_superscript}
              onChange={(unit_superscript) => look({ unit_superscript })}
            />
            <DialogButton aria-expanded={colorDetails} onClick={()=>setColorDetails(!colorDetails)}>Metric colors {colorDetails?<FiChevronUp/>:<FiChevronDown/>}</DialogButton>
            {colorDetails&&<>
            {[...colorRows, ['fps_value', 'FPS value'] as [ColorKey, string]].map(([key, label]) => (
              <DialogButton key={key} className="cm-compact-row" onClick={()=>pick(key,label)}><span className="cm-compact-label">{key==='fps_label'?'FPS label':label}</span><span className="cm-compact-value"><span className="cm-color-chip" style={{background:'#'+s.colors[key]}}/>#{s.colors[key]}</span></DialogButton>
            ))}
            <DialogButton onClick={() => look({ colors: { ...defaultColors } })}>
              Restore default colors
            </DialogButton>
            <DialogButton onClick={() => look({ token_colors: {}, token_weights: {} })}>
              Clear inherited token overrides
            </DialogButton>
            </>}
          </>
        );
      case 'background':
        return (
          <>
            <small>Add a background to the overlay or an individual group in its Style tab.</small>
            <DialogButton onClick={()=>{reveal(root.id);setEditSection('Style')}}>Edit overlay background</DialogButton>
            {(root.background||root.backgroundGradient||layout.legacyRootBackground)&&<DialogButton onClick={()=>{
              const doc=structuredClone(layout);doc.root.background='';delete doc.root.backgroundGradient;delete doc.legacyRootBackground;p.commit(doc);
            }}>Remove canvas fill</DialogButton>}
          </>
        );
    }
  };
  const detail = transient || inspect;
  const info = p.saveOpen
    ? 'Save style'
    : inspect
      ? active.name
      : panel === 'library'
        ? 'My overlays'
        : panel === 'new'
          ? 'Templates'
          : 'Add metric';
  useLayoutEffect(()=>{
    if(readingOpen||!restoreReadingFocus.current)return;
    restoreReadingFocus.current=false;
    const target=scroll.current?.querySelector<HTMLElement>('[aria-label="Reading"]');
    target?.focus({preventScroll:true});
  },[readingOpen]);
  if(readingOpen)return <ReadingScreen value={reading} topSafeInset={p.topSafeInset} close={()=>setReadingOpen(false)} choose={token=>{selectReading(token);setReadingOpen(false)}}/>;
  if(p.gradientPanel)return p.gradientPanel;
  if(pathEditor)return <ShapePathEditor node={pathEditor.node} creating={pathEditor.creating} snap={snap} grid={grid} topSafeInset={p.topSafeInset} onCancel={()=>setPathEditor(null)} onSave={shape=>{
   if(pathEditor.creating)p.add('metric','custom.shape',{name:'Custom path',shape,width:pathEditor.node.width,height:pathEditor.node.height});
   else p.patch({shape});
   setPathEditor(null);
  }}/>;
  return (
    <Focusable
      className="cm-studio"
      flow-children="column"
      style={{ paddingTop: p.topSafeInset }}
      onKeyDownCapture={e=>{
        if(reorder){
          const dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;
          if(applyMoveDirection(dx,dy)){e.preventDefault();e.stopPropagation();return}
        }
        if(resize.key(e))return;
        if(e.altKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')&&!tabBlocked&&!transient){e.preventDefault();e.stopPropagation();cycleTab(e.key==='ArrowLeft'?-1:1);return}
        p.guardTextEnter(e)
      }}
      onGamepadDirection={event=>{
        if(reorder){event.preventDefault();event.stopPropagation();return}
        resize.direction(event);
      }}
      onButtonDown={event=>{
        if(moveButtonDown(event))return;
        if(tabBlocked||transient||event.detail.is_repeat)return;
        if(event.detail.button===GamepadButton.BUMPER_LEFT||event.detail.button===GamepadButton.BUMPER_RIGHT){
          event.preventDefault();event.stopPropagation();
          cycleTab(event.detail.button===GamepadButton.BUMPER_LEFT?-1:1);
        }
      }}
      onKeyUpCapture={p.guardTextEnter}
      onCancelButton={(e) => {
        e.preventDefault();
        e.stopPropagation();
        back();
      }}
      onSecondaryButton={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if(reorder)switchMoveMode();
        else if(resize.mode)resize.togglePad();
        else if(multi){if(editingSelection)return;if(pasteAvailable&&!pasting)startPaste();else if(alignAvailable&&!pasting)setAlignOpen(true)}
        else if (!p.saving && !reorder && !resize.active) add();
      }}
      onSecondaryActionDescription={reorder?'Position / layers':resize.mode?'Toggle resize / navigation':multi?(pasting||editingSelection?undefined:pasteAvailable?'Paste style':alignAvailable&&!aligning?'Align':undefined):'Add element'}
      onOKButton={event=>{if(reorder){event.preventDefault();event.stopPropagation();finishMove(true)}}}
      onOptionsButton={(event) => {
        if(multi){event.preventDefault();event.stopPropagation();return}
        if(resize.mode){event.preventDefault();event.stopPropagation();resize.finish(true);return}
        if(reorder){event.preventDefault();event.stopPropagation();finishMove(true);return}
        if(inspect&&!p.saveOpen){event.preventDefault();event.stopPropagation();resize.open(active.id);return}
        if (
          !p.saveOpen &&
          (inspect ? active.children.length > 0 : panel === 'metrics')
        ) {
          event.preventDefault();
          event.stopPropagation();
          moveFocus();
        }
      }}
    >
      <style>{themeCSS}</style>
      <style>{previewFontCSS}</style>
      <style>{studioCSS}</style>
      <Focusable className="cm-top" flow-children="row">
        <DialogButton disabled={resize.active||transform.active} onClick={p.close} aria-label="Close editor">
          <FiArrowLeft />
        </DialogButton>
        <strong>Overlay editor</strong>
        <span className="cm-title" title={design}>
          {design}
        </span>
        {p.dirty && (
          <span className="cm-dirty" role="status" aria-label="Unapplied changes" title="Unapplied changes" />
        )}
        <span className="cm-fill" />
        <DialogButton
          disabled={p.saving || !!reorder || resize.active || transform.active}
          onClick={() => open(panel === 'library' && !inspect ? 'metrics' : 'library')}
        >
          <FiFolder /> My overlays <FiChevronDown />
        </DialogButton>
        <DialogButton
          disabled={p.saving || !!reorder || resize.active || transform.active}
          onClick={() => open(panel === 'new' && !inspect ? 'metrics' : 'new')}
        >
          <FiPlus /> New
        </DialogButton>
      </Focusable>
      <Focusable flow-children="row" className="cm-main">
        <Focusable flow-children="column" className="cm-sidebar">
          <Focusable flow-children="row" className="cm-tabs" aria-label="Editor sections">
            {tabs.map((tab,i)=>{
              const Icon=[FiLayers,FiEdit2,FiSliders][i];
              return <DialogButton key={tab} className="cm-tab" aria-pressed={screenTab===tab&&!transient} disabled={tabBlocked||(tab==='Edit'&&multi&&!frame)} onClick={()=>switchTab(tab)}><Icon/>{tab}</DialogButton>
            })}
          </Focusable>
          <Focusable flow-children="column" className="cm-fixed-head">
            {pasting?<div className="cm-section-head"><DialogButton className="cm-back" aria-label="Back to selected elements" onClick={()=>setPasteOpen(false)}><FiArrowLeft/></DialogButton><div><strong>Paste style</strong><small>{clipboard!.sourceName} → {selectedElements.length} selected {targetNoun}</small></div></div>:aligning?<div className="cm-section-head"><DialogButton className="cm-back" aria-label="Back to selected elements" onClick={()=>{setAlignOpen(false);setAlignError('')}}><FiArrowLeft/></DialogButton><div><strong>Align</strong><small>{singleAlign?'Align to parent':alignIds.length+' elements selected'}</small></div></div>:editingSelection?<div className="cm-section-head"><DialogButton className="cm-back" aria-label="Back to selected elements" onClick={()=>setMultiEdit(false)}><FiArrowLeft/></DialogButton><div><strong>Size &amp; position</strong><small>{selectedElements.length} selected</small></div></div>:detail ? <>
              {transient?<DialogButton className="cm-heading" onClick={back}><FiArrowLeft/>{info}</DialogButton>:
                <div className="cm-section-head"><DialogButton className="cm-back" aria-label="Back to elements" onClick={back}><FiArrowLeft/></DialogButton><div><strong>{active.name}</strong><small>{(p.owner?.name||'Overlay')+' · '+(active.kind==='group'?'Group':isIcon(active.token)?'Icon':active.token.startsWith('indicator.')?'Indicator':isCustomShape(active.token)?'Custom shape':isCustomText(active.token)?'Custom text':'Reading')}</small></div></div>}
              {inspect&&!transient&&!resize.mode&&!transform.active&&<Focusable flow-children="row" className="cm-segment" aria-label="Element settings">
                {editSections.map(section=><DialogButton key={section} aria-pressed={editSection===section&&!more} onClick={()=>{setEditSection(section);setMore(false)}}>{section}</DialogButton>)}
              </Focusable>}
              {panel==='new'&&!p.saveOpen&&!inspect&&<>
                <Focusable flow-children="row" className="cm-segment cm-template-tabs" aria-label="Template orientation">
                  {(['horizontal','vertical'] as const).map(category=><DialogButton key={category} aria-pressed={templateCategory===category} onClick={()=>setTemplateCategory(category)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><rect x={category==='horizontal'?2:7} y={category==='horizontal'?7:2} width={category==='horizontal'?20:10} height={category==='horizontal'?10:20} rx={1.5}/></svg>{category==='horizontal'?'Horizontal':'Vertical'}</DialogButton>)}
                </Focusable>
                <Focusable flow-children="row" className="cm-template-actions">
                  <small role="status">{templateLoading?'Scanning templates…':localTemplateCards.length+' local '+(localTemplateCards.length===1?'template':'templates')}</small>
                  <DialogButton disabled={templateLoading} onClick={()=>refreshTemplateLibrary(v=>v+1)}><FiRotateCw/>Refresh</DialogButton>
                </Focusable>
              </>}
              {panel==='add'&&!p.saveOpen&&!inspect&&<>
                <small>Adding to {active.kind==='group'?active.name:p.owner?.name}</small>
                <Focusable flow-children="row" className="cm-segment cm-add-tabs" aria-label="Element type">
                  {(['Readings','Icons','Indicators','Groups','Custom'] as const).map(section=><DialogButton key={section} aria-pressed={addSection===section} onClick={()=>setAddSection(section)}>{section}</DialogButton>)}
                </Focusable>
              </>}
            </>:screenTab==='Overlay'?<>
              <div className="cm-section-head"><strong>Overlay settings</strong><small>Global</small></div>
              <Focusable flow-children="row" className="cm-segment" aria-label="Overlay settings">
                {globalSections.map((section,i)=><DialogButton key={section} aria-pressed={overlaySection===section} onClick={()=>{setOverlaySection(section);set(globalPanels[i])}}>{section}</DialogButton>)}
              </Focusable>
            </>:<div className="cm-section-head"><strong>Layers</strong><small>{multi?selectedElements.length+' selected':flatten(root).length+' elements'}</small></div>}
          </Focusable>
          <div ref={scroll} className="cm-scroll">
            <Focusable flow-children="column" className="cm-side">
              {pasting ? <Focusable flow-children="column" className="cm-fields cm-style-paste-fields">
                <Focusable flow-children="row" className="cm-style-paste-head"><strong>Choose what to paste</strong><DialogButton onClick={()=>setStyleKeys(selectedStyleKeys.length===fields.length?[]:fields.map(f=>f.key))}>{selectedStyleKeys.length===fields.length?'Clear all':'Select all'}</DialogButton></Focusable>
                {fields.filter(field=>outlineOptionsOpen||!outlineDetails.some(f=>f.key===field.key)).map(field=><div key={field.key}>
                  <DialogButton className="cm-compact-row" aria-label={'Paste '+field.label} {...{role:'checkbox'}} aria-checked={styleKeys.includes(field.key)} onClick={()=>toggleStyleKey(field.key)}><span className="cm-compact-label"><span className="cm-compact-check" data-checked={styleKeys.includes(field.key)}>{styleKeys.includes(field.key)&&<FiCheck/>}</span>{field.label}</span><span className="cm-compact-value">{elementStyleValue(clipboard!,field.key)}</span></DialogButton>
                  {field.key==='outline'&&outlineDetails.length>0&&<DialogButton className="cm-compact-row cm-style-detail-toggle" aria-expanded={outlineOptionsOpen} onClick={()=>setOutlineOptionsOpen(!outlineOptionsOpen)}><span className="cm-compact-label">Outline details</span><span className="cm-compact-value">{outlineDetails.filter(f=>styleKeys.includes(f.key)).length}/{outlineDetails.length} {outlineOptionsOpen?<FiChevronUp/>:<FiChevronDown/>}</span></DialogButton>}
                </div>)}
                <small className="cm-style-paste-note">Only checked properties change. Positions, sizes and readings stay unchanged.</small>
                {clipboard?.kind==='group'&&clipboard.children.length>0&&<small>Child text styles match the same readings or labels; unmatched mixed styles stay unchanged.</small>}
                {clipboard?.kind==='group'&&styleKeys.includes('opacity')&&!styleKeys.includes('background')&&selectedElements.some(id=>!find(layout.root,id)?.background)&&<small>Opacity is visible only on groups with a background fill.</small>}
              </Focusable>:aligning ? <Focusable flow-children="column" className="cm-fields cm-align-fields">
                <strong>{singleAlign?'Align to '+(parent(layout.root,alignIds[0])?.name||'parent'):'Align objects'}</strong>
                {[['left','center-x','right'],['top','center-y','bottom']].map((line,i)=><Focusable key={i} flow-children="row" className="cm-align-row">
                  {line.map(direction=><DialogButton key={direction} aria-label={'Align '+alignLabels[direction as Alignment]} onClick={()=>arrange({align:direction as Alignment})}><AlignIcon direction={direction as Alignment}/><span>{alignLabels[direction as Alignment]}</span></DialogButton>)}
                </Focusable>)}
                {!singleAlign&&<><strong className="cm-align-spacing-title">Distribute spacing</strong>
                <CompactSelect label="Spacing mode" value={spacingMode} options={[{data:'between',label:'Between outer objects'},{data:'fixed',label:'Fixed gap'}]} onChange={value=>{setSpacingMode(value as 'between'|'fixed');setKeyObject('');setAlignError('')}}/>
                {spacingMode==='between'?<small>Objects forming the outer edges stay fixed. Equal gaps are calculated automatically. Select at least three.</small>:<>
                  <CompactSelect label="Key object" value={keyId} options={[{data:'',label:'No key object'},...selectedElements.map(id=>({data:id,label:find(layout.root,id)!.name}))]} onChange={id=>{setKeyObject(id);setAlignError('')}}/>
                  <small className="cm-key-note">{keyId?'Key object stays fixed. Selected elements are spaced around it.':'Spacing starts at the leftmost or topmost selection.'}</small>
                  <CompactNumber label="Horizontal gap (px)" min={0} max={2000} step={1} value={horizontalGap} onChange={setHorizontalGap}/>
                </>}
                <DialogButton disabled={spacingMode==='between'&&selectedElements.length<3} onClick={()=>arrange(spacingMode==='between'?{axis:'x',between:true}:{axis:'x',gap:horizontalGap})}>Distribute horizontally</DialogButton>
                {spacingMode==='fixed'&&<CompactNumber label="Vertical gap (px)" min={0} max={2000} step={1} value={verticalGap} onChange={setVerticalGap}/>}
                <DialogButton disabled={spacingMode==='between'&&selectedElements.length<3} onClick={()=>arrange(spacingMode==='between'?{axis:'y',between:true}:{axis:'y',gap:verticalGap})}>Distribute vertically</DialogButton></>}
                {alignError&&<small role="alert">{alignError}</small>}
              </Focusable>:editingSelection&&frame?<Focusable flow-children="column" className="cm-fields cm-selection-fields">
                <strong>Transform selection</strong>
                <CompactNumber label="Selection X (px)" {...frame.x} onChange={value=>moveSelection('x',value)}/>
                <CompactNumber label="Selection Y (px)" {...frame.y} onChange={value=>moveSelection('y',value)}/>
                {selectedElements.length>=2&&transform.proportionControl}
                <small>{frame.sharedParent?'Position in '+frame.reference:'Position of '+frame.reference}. All selected objects move together, preserving their spacing.</small>
              </Focusable>:detail ? (
                <>
                  <Focusable flow-children="column" className="cm-fields">
                  {p.saveOpen ? (
                    p.saveForm
                  ) : inspect && !transient ? (
                    resize.mode ? resize.fields : more ? p.actionFields||p.elementFields : editSection==='Style'?<>{isCustomShape(active.token)&&<DialogButton onClick={()=>setPathEditor({node:active,creating:false})}><FiEdit2/>Edit nodes</DialogButton>}{p.appearanceFields}</>:editSection==='Data'?<>
                      {p.dataFields}
                      {active.token.endsWith('.label')&&active.kind==='metric'&&<CompactText label="Display label" value={s.custom_labels[active.token.split('.')[0]]||''} maxLength={24} onChange={value=>look({custom_labels:{...s.custom_labels,[active.token.split('.')[0]]:value.replace(/[=,]/g,'')}})}/>}
                    </>:<>
                      {p.owner&&<CompactToggle label="Lock position & size" checked={!!active.positionLocked} onChange={positionLocked=>stamp(active,{positionLocked})}/>}
                      {active.positionLocked?<small>Locked. This element still moves with its parent group.</small>:<>
                       {p.elementFields}
                       {isCustomShape(active.token)&&<DialogButton onClick={()=>setPathEditor({node:active,creating:false})}><FiEdit2/>Edit nodes</DialogButton>}
                       {resize.preciseFields}

                      </>}
                      {p.owner&&<DialogButton onClick={()=>reveal(p.owner!.id)}>Parent · {p.owner.name}</DialogButton>}
                    </>
                  ) : panel === 'new' ? (
                    <>
                      <DialogButton className="cm-template-blank" onClick={() => load({ ...layout, anchor:'top-left',x:0,y:0, legacyRootBackground:undefined,root: group('Overlay', [],{free:true}) },undefined,undefined,true)}>
                        Blank overlay
                      </DialogButton>
                      <small>Previews use sample readings.</small>
                      {templateScanFailure&&<small role="alert">Could not scan local templates. Refresh to try again.</small>}
                      {!!templateLibrary.errors.length&&<small role="status" className="cm-template-errors">{templateLibrary.errors.length} {templateLibrary.errors.length===1?'file skipped':'files skipped'}. {templateLibrary.errors.slice(0,2).join(' · ')}</small>}
                      {!localTemplateCards.length&&!templateLoading&&!templateScanFailure&&<small className="cm-template-path">Copy JSON designs to ~/.config/ClawMetrics/templates/{templateCategory}/</small>}
                      {renderTemplateCards(localTemplateCards)}
                      <small className="cm-template-source">Built-in templates</small>
                      {renderTemplateCards(templateCards)}

                    </>
                  ) : panel === 'library' ? (
                    <>
                      {!slots.length && <small>Use Save style to keep your first overlay here.</small>}
                      {!!slots.length&&<small>Previews use sample readings.</small>}
                      {slots.map(id=>{
                        const name=p.styleStore.names[id] || 'Style '+id;
                        let saved:ReturnType<typeof savedOverlay>|undefined;
                        try{saved=savedOverlay(id)}catch{/* Keep the slot visible even if its layout is invalid. */}
                        return <SavedOverlayCard name={name} key={id} disabled={!saved} onSelect={()=>loadStyle(id)}>
                          {saved?<SavedOverlayPreview layout={saved.doc} settings={saved.data}/>:<div className="cm-saved-preview"><small>Preview unavailable</small></div>}
                        </SavedOverlayCard>;
                      })}
                    </>
                  ) : (
                    <>
                      {addSection==='Readings'&&<>
                      <ReadingPicker value={reading} onOpen={()=>{restoreReadingFocus.current=true;setReadingOpen(true)}}/>
                      <DialogButton onClick={()=>p.add('metric',reading)}>Add reading</DialogButton>
                      </>}
                      {addSection==='Groups'&&<DialogButton onClick={()=>p.add('group')}>Add group</DialogButton>}
                      {addSection==='Custom'&&<>
                       <strong>Custom shapes</strong>
                       <div className="cm-custom-grid">{creatableShapes.map(kind=><DialogButton key={kind} aria-label={'Add '+shapeNames[kind]} onClick={()=>p.add('metric','custom.shape',{name:shapeNames[kind],shape:shapeDefault(kind),...(kind==='line'?{height:8,outline:true,outlineWidth:2}:{})})}><ShapePaint shape={shapeDefault(kind)} width={36} height={24} color="currentColor"/><span>{shapeNames[kind]}</span></DialogButton>)}</div>
                       <DialogButton onClick={()=>setPathEditor({node:metric('custom.shape',{name:'Custom path',shape:shapeDefault('path')}),creating:true})}><FiEdit2/>Pen Tool</DialogButton>
                       <DialogButton onClick={()=>p.add('metric','custom.text',{name:'Custom text'})}><FiType/>Custom text</DialogButton>
                      </>}
                      {addSection==='Icons'&&<>
                      <strong className="cm-icon-heading">Metric icons</strong>
                      <Focusable flow-children="column" className="cm-icon-grid">
                        {Array.from({length:Math.ceil(Object.keys(metricIcons).length/3)},(_,row)=><Focusable key={row} flow-children="row" className="cm-icon-grid-row">
                          {Object.entries(metricIcons).slice(row*3,row*3+3).map(([token,icon])=>isIcon(token)&&<DialogButton key={token} aria-label={'Add '+icon.label+' icon'} onClick={()=>p.add('metric',token)}><MetricIcon token={token} width="1.7em" height="1.7em" color="currentColor"/><span>{icon.label}</span></DialogButton>)}
                        </Focusable>)}
                      </Focusable></>}
                      {addSection==='Indicators'&&<>
                        <small>Choose the live reading. Change the bar or gauge shape in Edit.</small>
                        <CompactSelect label="Metric" value={indicatorReading} options={Object.entries(catalog).filter(([token])=>token.startsWith('indicator.')).map(([data,label])=>({data,label}))} onChange={setIndicatorReading}/>
                        <Focusable flow-children="row" className="cm-indicator-samples" aria-hidden="true">
                          {['horizontal','vertical','ring','arc'].map(shape=><span key={shape} className={'cm-sample-'+shape}/>)}
                        </Focusable>
                        <DialogButton className="cm-primary" onClick={()=>p.add('metric',indicatorReading)}><FiPlus/>Add indicator</DialogButton>
                      </>}
                    </>
                  )}
                </Focusable>
                </>
              ) : screenTab==='Overlay' ? (
                <>
                  <Focusable flow-children="column" className="cm-fields">
                    {controls(globalPanels[globalSections.indexOf(overlaySection)])}

                  </Focusable>
                </>
              ) : (
                <>
                  {clipboard&&<Focusable flow-children="row" className="cm-style-clipboard"><FiClipboard/><span>Style copied from {clipboard.sourceName}</span><DialogButton aria-label="Clear copied style" onClick={clearClipboard}><FiX/></DialogButton></Focusable>}
                  {groupingAvailable&&<Focusable flow-children="column" className="cm-fields cm-selection-fields">
                      <CompactSelect label="Add to group" value="" options={[{data:'',label:'Choose group'},...groupingTargets]} disabled={!groupingTargets.length||transform.active} onChange={targetId=>{if(targetId)regroup({kind:'existing',targetId})}}/>
                      <DialogButton className="cm-compact-row" disabled={transform.active} onClick={()=>regroup({kind:'new'})}><span className="cm-compact-label">Create new group</span></DialogButton>
                      {groupError&&<small role="alert">{groupError}</small>}
                  </Focusable>}
                  <Focusable flow-children="row" className="cm-root-row">
                    <DialogButton disabled={multi} className="cm-name" data-layer-id={root.id} onClick={()=>reveal(root.id)}><GroupSelectionIcon/><span>{root.name}</span></DialogButton>
                    <small>Group</small>
                  </Focusable>
                  <Focusable flow-children="column" className="cm-list">{controls('metrics')}</Focusable>
                </>
              )}
            </Focusable>
          </div>
          {!transient&&!resize.mode&&!transform.active&&<Focusable flow-children="row" className="cm-panel-actions">
            {pasting?<><DialogButton onClick={()=>setPasteOpen(false)}>Cancel</DialogButton><DialogButton className="cm-primary cm-style-paste-action" disabled={!selectedStyleKeys.length} onClick={commitPaste}>Apply to {selectedElements.length} {targetNoun}</DialogButton></>:aligning?<DialogButton className="cm-primary" onClick={()=>{setAlignOpen(false);setAlignError('')}}>Done</DialogButton>:editingSelection?<DialogButton className="cm-primary" onClick={()=>setMultiEdit(false)}>Done</DialogButton>:screenTab==='Elements'&&multi?<><DialogButton onClick={clearSelection}>Clear</DialogButton>{frame&&!clipboard&&<DialogButton className={!alignAvailable?"cm-primary":undefined} onClick={editSelection}>Move selection</DialogButton>}{alignAvailable&&<DialogButton className={pasteAvailable?undefined:"cm-primary"} onClick={()=>setAlignOpen(true)}>Align</DialogButton>}{pasteAvailable&&<DialogButton className="cm-primary cm-style-paste-action" onClick={startPaste}>Paste style</DialogButton>}</>:screenTab==='Elements'?<><DialogButton className="cm-primary" disabled={tabBlocked} onClick={add}><FiPlus/>Add element</DialogButton></>:
             screenTab==='Edit'?<>{editSection==='Size & position'&&!more&&alignAvailable&&<DialogButton onClick={()=>{setAlignError('');setAlignOpen(true)}}>Align</DialogButton>}{editSection==='Style'&&active.id!==layout.root.id&&!more?<DialogButton className="cm-primary" disabled={tabBlocked} onClick={copyStyle}><FiCopy/>Copy style</DialogButton>:null}{p.actionFields&&<DialogButton aria-pressed={more} onClick={()=>setMore(!more)}><FiMoreHorizontal/>{more?'Done':'More'}</DialogButton>}</>:
             <DialogButton onClick={()=>{fitMode(true);p.setZoom(fitZoom)}}><FiMaximize/>Fit to screen</DialogButton>}
          </Focusable>}
        </Focusable>
        <Focusable flow-children="column" className="cm-right">
          <Focusable flow-children="row" className="cm-preview-head">
            <strong>Preview</strong>
            <small>{display}</small>
            <span className="cm-fill" />
            <DialogButton
              className="cm-scene"
              aria-label={'Preview background: ' + (scenes[backdrop]==='Grid'?'Checkerboard':scenes[backdrop])}
              onClick={() => changeBackdrop((backdrop + 1) % scenes.length)}
            >
              {scenes[backdrop]==='Grid'?'Checkerboard':scenes[backdrop]} <FiRotateCw />
            </DialogButton>
            <DialogButton aria-label="Zoom out" disabled={resize.active || transform.active || p.zoom <= 0.1} onClick={() => zoom(-0.1)}>
              <FiMinus />
            </DialogButton>
            <output>{Math.round(p.zoom * 100)}%</output>
            <DialogButton aria-label="Zoom in" disabled={resize.active || transform.active || p.zoom >= 5} onClick={() => zoom(0.1)}>
              <FiPlus />
            </DialogButton>
          </Focusable>
          <div
            className="cm-preview"
            ref={previewRef}
            onClickCapture={e=>{if(suppressCanvasClick.current&&e.detail>0){suppressCanvasClick.current=false;e.preventDefault();e.stopPropagation();return}if(multi&&(e.target as Element).closest('.hud-node')){e.preventDefault();e.stopPropagation();if(!editingSelection&&!pasting&&!aligning){const node=(e.target as Element).closest<HTMLElement>('.hud-node[data-node-id]');if(node?.dataset.nodeId)toggleElement(node.dataset.nodeId)}return}}}
            onPointerDownCapture={previewDown}
            onPointerMoveCapture={previewMove}
            onPointerUpCapture={e=>previewEnd(e,true)}
            onPointerCancelCapture={e=>previewEnd(e,false)}
            onLostPointerCapture={e=>previewEnd(e,false,true)}
            data-scene={scenes[backdrop]}
            data-free-root={!!draft.root.free}
            style={{ '--cm-game-bg': backdrop<3?'url('+gameScenes[scenes[backdrop] as keyof typeof gameScenes]+')':undefined } as React.CSSProperties}
          >
            {p.preview(multi?'':resize.active?resize.id:drag.current?.id || reorder || (inspect || p.saveOpen ? '' : highlight), draft)}
            {grid&&draft.root.free&&<span className="cm-editor-grid" aria-hidden="true" style={{backgroundSize:[gridStep,gridStep,gridStep*4,gridStep*4].map(v=>v+'px '+v+'px').join(','),backgroundPosition:Array.from({length:4},()=>gridOrigin.x+'px '+gridOrigin.y+'px').join(',')}}/>}
            {resize.chrome}
            {transform.chrome}
            {transform.guides.x!==undefined&&<span className="cm-guide cm-guide-x" style={{left:transform.guides.x}}/>}
            {transform.guides.y!==undefined&&<span className="cm-guide cm-guide-y" style={{top:transform.guides.y}}/>}
            {pasting&&styleKeys.length>0&&<span className="cm-style-preview-note">Preview · selected style properties</span>}
            {resize.guides.x!==undefined&&<span className="cm-guide cm-guide-x" style={{left:resize.guides.x}}/>}
            {resize.guides.y!==undefined&&<span className="cm-guide cm-guide-y" style={{top:resize.guides.y}}/>}
            {guides.x!==undefined&&<span className="cm-guide cm-guide-x" style={{left:guides.x}}/>}
            {guides.y!==undefined&&<span className="cm-guide cm-guide-y" style={{top:guides.y}}/>}
          </div>
          <Focusable flow-children="row" className="cm-preview-foot">
            <DialogButton disabled={!p.canUndo || !!reorder || resize.active || transform.active || pasting} onClick={p.undo}>
              <FiRotateCcw /> Undo
            </DialogButton>
            <DialogButton disabled={!p.canRedo || !!reorder || resize.active || transform.active || pasting} onClick={p.redo}>
              <FiRotateCw /> Redo
            </DialogButton>
            {draft.root.free&&<><DialogButton className="cm-grid-toggle" aria-label="Show grid" aria-pressed={grid} onClick={()=>setGrid(v=>!v)}><FiGrid/> Grid</DialogButton>
            <DialogButton className="cm-grid-toggle" aria-label="Toggle snap" aria-pressed={snap} onClick={()=>setSnap(v=>!v)}><FiCrosshair/> Snap</DialogButton></>}
            <DialogButton
              disabled={resize.active||transform.active}
              onClick={() => {
                fitMode(true);
                p.setZoom(fitZoom);
              }}
            >
              <FiMaximize /> Fit to view
            </DialogButton>
          </Focusable>
        </Focusable>
      </Focusable>
      {p.error && <div role="alert">{p.error}</div>}
      <Focusable flow-children="row" className="cm-footer">
        <span className="cm-bumpers"><kbd>LB</kbd><kbd>RB</kbd> Tabs</span>
        <span>
          <b>A</b> {multi?'Select':reorder?'Confirm':resize.mode?'Select':'Edit'}
        </span>
        <DialogButton onClick={back}>
          <b>B</b> {reorder || resize.mode ? 'Cancel' : 'Back'}
        </DialogButton>
        {(!multi||!pasting&&!editingSelection&&(pasteAvailable||alignAvailable&&!aligning))&&<DialogButton onClick={reorder?switchMoveMode:resize.mode?resize.togglePad:multi?(pasteAvailable?startPaste:()=>setAlignOpen(true)):add} disabled={p.saving || (multi&&!alignAvailable&&!pasteAvailable)}>
          <b>X</b> {reorder?(moveMode==='position'?'Layers':'Position'):resize.mode?(resize.padMode?'Navigate':'Resize'):multi?(pasteAvailable?'Paste style':'Align'):'Add element'}
        </DialogButton>}
        {!multi&&(inspect || panel === 'metrics') &&
          !p.saveOpen &&
          root.children.length > 0 && (
            <DialogButton onClick={()=>resize.mode?resize.finish(true):reorder?finishMove(true):inspect?resize.open(active.id):moveFocus()}>
              <b>Y</b> {resize.mode||reorder?'Done':inspect?'Scale':'Move'}
            </DialogButton>
          )}
        <DialogButton
          className="cm-save"
          disabled={p.saving || !!reorder || resize.active || transform.active || pasting}
          onClick={() => {
            clearSelection();
            Inspect(false);
            set('metrics');
            p.toggleSave();
          }}
        >
          Save style
        </DialogButton>
        <DialogButton className="cm-apply" disabled={p.saving || !!reorder || resize.active || transform.active || pasting} onClick={p.apply}>
          <FiCheck /> Apply layout
        </DialogButton>
      </Focusable>
    </Focusable>
  );
}
