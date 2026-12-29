import { anchorName, designName } from './design-name';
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
} from 'react-icons/fi';
import { useEffect, useRef, useState, type ReactNode } from 'react';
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
import { catalog, find, flatten, group, metric, move, parent, preset, type Layout, type Node } from './model';
import { enableFree, readFreeBoxes, placeFree, nudgeFree, snapFree, type Box } from './free-layout';
import { useResizeEditor } from './ResizeEditor';
import { previewFontCSS } from './preview-fonts';
import { scene } from './scene';
import { studioCSS } from './studio-css';
import { BackgroundEditor } from '../pages/BackgroundEditor';
import { LayoutSliderField } from '../components/LayoutSliderField';
import { OpaqueColorPicker, defaultColors, colorRows, type Settings, type ColorKey } from '../controller';
import type { BuilderStyleStore, BuilderAppearance } from './Builder';
import { styleSlotIds, styleMetricUpdatesFrom } from '../style-presets';

type Size = { width: number; height: number };
export type StudioProps = {
  layout: Layout;
  active: Node;
  owner?: Node;
  settings: Settings;
  styleStore: BuilderStyleStore;
  inspect: boolean;
  Inspect: (v: boolean) => void;
  choose: (id: string) => void;
  commit: (l: Layout) => void;
  patch: (change: Partial<Node>) => void;
  add: (kind: 'group' | 'metric', reading?: string) => void;
  patchAppearance: (a: Partial<BuilderAppearance>) => void;
  appearance: BuilderAppearance;
  elementFields: ReactNode;
  spacingFields: ReactNode;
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
  previewViewport: Size;
  overlaySize: Size;
  screenSize: Size;
  saveForm: ReactNode;
  toggleSave: () => void;
  saveOpen: boolean;
  saving: boolean;
  replaceDraft: (doc: Layout, look?: Partial<BuilderAppearance>, slot?: string) => void;
  apply: () => void;
  close: () => void;
  error: string;
  topSafeInset: number;
  guardTextEnter: (event: any) => void;
};
type Panel = 'layout' | 'metrics' | 'colors' | 'background' | 'position' | 'new' | 'library' | 'add' | null;
const panels = [
  ['layout', 'Layout'],
  ['metrics', 'Metrics'],
  ['colors', 'Colors & font'],
  ['background', 'Background'],
  ['position', 'Position'],
] as const;
const scenes = ['Landscape', 'Dark', 'Light', 'Grid'] as const;
const icons: Record<string, [typeof FaChartBar, string]> = {
  fps: [FaChartLine, '#a4f64f'],
  cpu: [FaMicrochip, '#2ae4ff'],
  gpu: [FaDesktop, '#9ceb46'],
  ram: [FaMemory, '#d596fc'],
  vram: [FaMemory, '#e781c0'],
  battery: [FaBatteryThreeQuarters, '#75edbb'],
  time: [FaClock, '#fff'],
  tdp: [FaBolt, '#ffd472'],
  graph: [FaChartLine, '#60efad'],
  separator: [FaMinus, '#bed1e3'],
};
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
  const [reorder, grip] = useState(''),
    scroll = useRef<HTMLDivElement>(null);
  const [expanded, expand] = useState<Set<string>>(new Set());
  const [fit, fitMode] = useState(true);
  // Reordering is a draft within the draft. Confirming creates one undo step.
  const [previewOrder, stageOrder] = useState<Layout | null>(null);
  const previewRef=useRef<HTMLDivElement>(null);
  const [dragDoc,setDragDoc]=useState<Layout|null>(null);
  const [guides,setGuides]=useState<{x?:number;y?:number}>({});
  const [snap,setSnap]=useState(true);
  type Drag={id:string;pointer:number;sx:number;sy:number;raw:Box;peers:Box[];originX:number;originY:number;zoom:number;next:Layout|null;target:string};
  const drag=useRef<Drag|null>(null);
  const [highlight, focusMetric] = useState('');
  const resize=useResizeEditor({layout,id:inspect?active.id:highlight,zoom:p.zoom,preview:previewRef,enabled:!reorder&&!dragDoc&&!p.saveOpen,snap,commit:p.commit,freezeZoom:()=>fitMode(false)});
  const draft = resize.draft || dragDoc || (reorder && previewOrder ? previewOrder : layout);
  const movePrecise=(id:string,dx:number,dy:number)=>stageOrder(nudgeFree(draft,id,dx,dy));
  const root = draft.root;
  const finishMove = (accept: boolean) => {
    if (accept && previewOrder) p.commit(previewOrder);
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
  const summaries = {
    layout: root.free ? 'Free Layout' : root.axis === 'column' ? 'Vertical' : 'Horizontal',
    metrics: root.children.filter((n) => n.visible).length + ' visible',
    colors: (s.sans ? 'Barlow' : 'Claw Sans') + ' · ' + s.fontsize + ' px',
    background: s.opacity + '%',
    position: anchorName(layout.anchor),
  };
  const display = p.screenSize.width + ' × ' + p.screenSize.height;
  const toggleMove = (id: string) => {
    if (reorder) {
      finishMove(true);
      return;
    }
    focusMetric(id);
    stageOrder(null);
    grip(id);
  };
  const moveFocus = () => {
    const n =
      (highlight && find(root, highlight)) ||
      (inspect ? find(root, active.id)?.children[0] : root.children[0]);
    if (n && n.id !== root.id) toggleMove(n.id);
  };

  const open = (next: Panel) => {
    if(resize.active)resize.finish(false);
    if (p.saveOpen) p.toggleSave();
    focusMetric('');
    set(next);
    stageOrder(null);
    grip('');
    Inspect(false);
  };
  const rootSelect = () => {
    choose(root.id);
    Inspect(false);
  };
  const reveal = (id: string) => {
    focusMetric('');
    choose(id);
    set('metrics');
    grip('');
  };
  const back = () => {
    if(resize.active)resize.finish(false);
    else if (p.saveOpen) p.toggleSave();
    else if (reorder) finishMove(false);
    else if (inspect) {
      focusMetric('');
      rootSelect();
      if (panel === 'add') set('metrics');
    } else if (panel === 'add' || panel === 'library' || panel === 'new') open('metrics');
    else p.close();
  };
  const add = () => {
    if (!inspect) rootSelect();
    open('add');
  };
  const {width:virtualWidth,height:virtualHeight}=p.screenSize;
  const fitZoom = layout.root.free ? Math.min(1,Math.max(.01,Math.min((p.previewViewport.width-22)/virtualWidth,(p.previewViewport.height-22)/virtualHeight))) : Math.min(
    1,
    Math.max(
      0.01,
      Math.min(
        (p.previewViewport.width - 22) /
          (p.overlaySize.width + layout.x * (layout.anchor.endsWith('center') ? 2 : 1) || 1),
        (p.previewViewport.height - 22) /
          (p.overlaySize.height + Math.abs(layout.y) * (layout.anchor.startsWith('center-') ? 2 : 1) || 1),
      ),
    ),
  );
  useEffect(() => {
    if (fit && p.overlaySize.width && Math.abs(fitZoom - p.zoom) > 0.001) p.setZoom(fitZoom);
  }, [fit, fitZoom, p.overlaySize.width, p.zoom]);
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const current = el.querySelector<HTMLElement>('[data-expanded="true"]');
    el.scrollTop =
      inspect || p.saveOpen || panel === 'metrics' || !current ? 0 : Math.max(0, current.offsetTop - 4);
  }, [panel, inspect, p.saveOpen, active.id]);
  const load = (doc: Layout, look?: Partial<BuilderAppearance>, slot?: string) => {
    p.replaceDraft(doc, look, slot);
    open('metrics');
    expand(new Set());
    fitMode(true);
  };
  const slots = styleSlotIds.filter((id) => p.styleStore.presets[id]);
  const loadStyle = (id: string) => {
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
    load(
      doc,
      {
        colors: { ...defaultColors, ...colors },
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
      },
      id,
    );
  };
  const stamp = (n: Node, values: Partial<Node>) => {
    const doc = structuredClone(layout);
    Object.assign(find(doc.root, n.id)!, values);
    p.commit(doc);
  };
  const beginDrag=(event:React.PointerEvent<HTMLDivElement>)=>{
    if(resize.down(event)||resize.active||reorder||p.saveOpen||event.button!==0||drag.current)return;
    const target=(event.target as Element).closest<HTMLElement>('.hud-node[data-node-id]');
    if(!target)return;
    const targetId=target.dataset.nodeId!;
    let n=find(layout.root,targetId),owner=n&&parent(layout.root,n.id);
    while(n&&owner&&!owner.free){n=owner;owner=parent(layout.root,n.id)}
    if(!n||!owner?.free)return;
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
    if(resize.move(event))return;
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
    if(resize.up(event,accept))return;
    const d=drag.current;if(!d||event.pointerId!==d.pointer)return;
    drag.current=null;setDragDoc(null);setGuides({});
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
    if(accept){if(d.next)p.commit(d.next);else reveal(d.target)}
    event.preventDefault();event.stopPropagation();
  };
  const shift = (n: Node, delta: number) => {
    const container = parent(root, n.id);
    if (!container) return;
    const index = container.children.indexOf(n) + delta;
    if (index >= 0 && index < container.children.length) stageOrder(move(draft, n.id, container.id, index));
  };
  const row = (n: Node, depth = 0, tree = false): ReactNode => {
    const category =
      flatten(n)
        .find((v) => v.kind === 'metric')
        ?.token.split('.')[0] || '';
    const [Icon, color] = icons[category] || [FaLayerGroup, '#bfd8ec'];
    const spread = tree && expanded.has(n.id);
    return (
      <div key={n.id}>
        <Focusable
          flow-children="row"
          className="cm-row"
          style={{ paddingLeft: Math.min(depth, 5) * 11 }}
          data-muted={!n.visible}
          data-moving={reorder === n.id}
          onFocusCapture={() => focusMetric(n.id)}
          onGamepadFocus={() => focusMetric(n.id)}
          onOptionsButton={(event) => {
            event.preventDefault();
            event.stopPropagation();
            toggleMove(n.id);
          }}
          onOptionsActionDescription="Move"
          onGamepadDirection={(event) => {
            if (reorder !== n.id) return;
            const key = event.detail.button;
            const isFree=parent(root,n.id)?.free;
            const dx=key===GamepadButton.DIR_LEFT?-1:key===GamepadButton.DIR_RIGHT?1:0;
            const dy=key===GamepadButton.DIR_UP?-1:key===GamepadButton.DIR_DOWN?1:0;
            if(!dy&&(!isFree||!dx))return;
            event.preventDefault();event.stopPropagation();
            if(isFree)movePrecise(n.id,dx,dy);else shift(n,dy);
          }}
          onKeyDown={(event) => {
            if (reorder !== n.id) return;
            const dx=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0,dy=event.key==='ArrowUp'?-1:event.key==='ArrowDown'?1:0;
            if(dy||(dx&&parent(root,n.id)?.free)){event.preventDefault();event.stopPropagation();if(parent(root,n.id)?.free)movePrecise(n.id,dx,dy);else shift(n,dy);}
          }}
        >
          <DialogButton
            aria-label={'Reorder ' + n.name}
            aria-pressed={reorder === n.id}
            onClick={() => toggleMove(n.id)}
          >
            <FaGripVertical />
          </DialogButton>
          <DialogButton className="cm-name" onClick={() => (reorder ? finishMove(true) : reveal(n.id))}>
            {n.kind==='metric'&&isIcon(n.token)?<MetricIcon token={n.token} width="1.2em" height="1.2em" color={n.color||'#c5c9d5'}/>:<Icon style={{ color }} />}
            <span>{n.name}</span>
          </DialogButton>
          <DialogButton
            aria-label={(n.visible ? 'Hide ' : 'Show ') + n.name}
            onClick={() => (reorder ? finishMove(true) : stamp(n, { visible: !n.visible }))}
          >
            {n.visible ? <FiEye /> : <FiEyeOff />}
          </DialogButton>
          <DialogButton
            aria-label={(tree && n.kind === 'group' ? 'Expand ' : 'Edit ') + n.name}
            onClick={() => {
              if (reorder) {
                finishMove(true);
                return;
              }
              if (!tree || n.kind !== 'group') {
                reveal(n.id);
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
          <Focusable flow-children="row" className="claw-builder-tools">
            {parent(root,n.id)?.free&&<span className="cm-free-coords">{n.freeX??0}, {n.freeY??0} px · D-pad 1 px</span>}
            <DialogButton disabled={parent(root, n.id)?.children[0] === n} onClick={() => shift(n, -1)}>
              {parent(root,n.id)?.free?'Backward':'Move up'}
            </DialogButton>
            <DialogButton
              disabled={parent(root, n.id)?.children.slice(-1)[0] === n}
              onClick={() => shift(n, 1)}
            >
              {parent(root,n.id)?.free?'Forward':'Move down'}
            </DialogButton>
            <DialogButton onClick={() => finishMove(true)}>Done</DialogButton>
          </Focusable>
        )}
        {spread && n.children.map((child) => row(child, depth + 1, true))}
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
    p.setZoom(Math.max(0.1, Math.min(3, Math.round((p.zoom + delta) * 10) / 10)));
  };
  const controls = (id: Panel) => {
    switch (id) {
      case 'metrics':
        return (
          <>
            {root.children.map((n) => row(n))}
            {!root.children.length && <DialogButton onClick={add}>Add metric</DialogButton>}
          </>
        );
      case 'layout':
        return (
          <>
            <DialogButton disabled={!!reorder} onClick={()=>{p.commit(enableFree(layout,root.id,readFreeBoxes(previewRef.current,p.zoom)));fitMode(true)}}>{root.free?'Switch to Structured Layout':'Switch to Free Layout'}</DialogButton>
            {root.free&&<><ToggleField label="Snap / smart guides" checked={snap} onChange={setSnap}/><small>Drag a reading or group. Y + D-pad moves 1 px. Layers: Backward / Forward.</small></>}
            <DialogButton onClick={() => reveal(root.id)}>Edit overlay group</DialogButton>
            {root.children.map((n) => row(n, 0, true))}
            <DialogButton
              onClick={() => {
                rootSelect();
                open('add');
              }}
            >
              Add to overlay
            </DialogButton>
          </>
        );
      case 'position':
        return (
          <>
            {p.positionFields}
            <DialogButton onClick={() => p.commit({ ...layout, x: 0, y: 0 })}>
              Reset X / Y offsets
            </DialogButton>
          </>
        );
      case 'colors':
        return (
          <>
            <ToggleField label="Use bundled font" checked={s.sans} onChange={(sans) => look({ sans })} />
            <LayoutSliderField
              label="Text size (px)"
              min={12}
              max={28}
              step={1}
              value={s.fontsize}
              onChange={(fontsize) => look({ fontsize })}
            />
            <DropdownItem
              label="Font weight"
              selectedOption={s.font_weight}
              disabled={!s.sans}
              rgOptions={['light', 'regular', 'semibold', 'bold'].map((data) => ({ data, label: data }))}
              onChange={(o) => look({ font_weight: o.data as Settings['font_weight'] })}
            />
            <ToggleField
              label="Superscript units"
              checked={s.unit_superscript}
              onChange={(unit_superscript) => look({ unit_superscript })}
            />
            {[...colorRows, ['fps_value', 'FPS value'] as [ColorKey, string]].map(([key, label]) => (
              <DialogButton key={key} onClick={() => pick(key, label)}>
                <span className="cm-dot" style={{ background: '#' + s.colors[key] }} />
                {key === 'fps_label' ? 'FPS label' : label}
              </DialogButton>
            ))}
            <DialogButton onClick={() => look({ colors: { ...defaultColors } })}>
              Restore default colors
            </DialogButton>
            <DialogButton onClick={() => look({ token_colors: {}, token_weights: {} })}>
              Clear inherited token overrides
            </DialogButton>
          </>
        );
      case 'background':
        return (
          <>
            {root.free&&<small>Free Layout uses a transparent canvas. Set individual group backgrounds in Metrics; global background applies in Structured Layout.</small>}
            {root.background && (
              <DialogButton onClick={() => stamp(root, { background: '' })}>
                {root.free?'Remove canvas fill':'Remove group fill to use global background'}
              </DialogButton>
            )}
            <LayoutSliderField
              label="Corner radius"
              min={0}
              max={1000}
              step={1}
              value={s.rounding}
              onChange={(rounding) => look({ rounding })}
            />
            <BackgroundEditor
              inline
              vm={{
                settings: s,
                current: { current: s },
                info: { layout_spacing_supported: true },
                ready: true,
                update: look,
                updateSlider: look,
              }}
            />
          </>
        );
    }
  };
  const detail = inspect || p.saveOpen || panel === 'add' || panel === 'library' || panel === 'new';
  const info = p.saveOpen
    ? 'Save style'
    : inspect
      ? active.name
      : panel === 'library'
        ? 'My overlays'
        : panel === 'new'
          ? 'New overlay'
          : 'Add metric';
  return (
    <Focusable
      className="cm-studio"
      flow-children="column"
      style={{ paddingTop: p.topSafeInset }}
      onKeyDownCapture={e=>{if(!resize.key(e))p.guardTextEnter(e)}}
      onGamepadDirection={resize.direction}
      onKeyUpCapture={p.guardTextEnter}
      onCancelButton={(e) => {
        e.preventDefault();
        e.stopPropagation();
        back();
      }}
      onSecondaryButton={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if(resize.mode)resize.togglePad();
        else if (!p.saving && !reorder && !resize.active) add();
      }}
      onSecondaryActionDescription={resize.mode?'Toggle resize / navigation':'Add metric'}
      onOptionsButton={(event) => {
        if(resize.mode){event.preventDefault();event.stopPropagation();resize.finish(true);return}
        if(reorder){event.preventDefault();event.stopPropagation();finishMove(true);return}
        if(inspect&&!p.saveOpen){event.preventDefault();event.stopPropagation();resize.open(active.id);return}
        if (
          !p.saveOpen &&
          (inspect ? active.children.length > 0 : panel === 'metrics' || panel === 'layout')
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
        <DialogButton disabled={resize.active} onClick={p.close} aria-label="Close editor">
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
          disabled={p.saving || !!reorder || resize.active}
          onClick={() => open(panel === 'library' && !inspect ? 'metrics' : 'library')}
        >
          <FiFolder /> My overlays <FiChevronDown />
        </DialogButton>
        <DialogButton
          disabled={p.saving || !!reorder || resize.active}
          onClick={() => open(panel === 'new' && !inspect ? 'metrics' : 'new')}
        >
          <FiPlus /> New
        </DialogButton>
      </Focusable>
      <Focusable flow-children="row" className="cm-main">
        <div ref={scroll} className="cm-scroll">
          <Focusable flow-children="column" className="cm-side">
            {detail ? (
              <div className="cm-card" data-expanded="true">
                <DialogButton className="cm-heading" onClick={back}>
                  <FiArrowLeft />
                  {info}
                </DialogButton>
                <Focusable flow-children="column" className="cm-fields">
                  {p.saveOpen ? (
                    p.saveForm
                  ) : inspect ? (
                    resize.mode ? resize.fields : <>
                      {active.kind === 'group' && (
                        <>
                          {(find(root, active.id) ?? active).children.map((n) => row(n))}
                          <DialogButton onClick={add}>Add to group</DialogButton>
                        </>
                      )}
                      {p.owner && (
                        <DialogButton onClick={() => reveal(p.owner!.id)}>
                          Parent · {p.owner.name}
                        </DialogButton>
                      )}
                      <DialogButton disabled={!active.visible} onClick={()=>resize.open(active.id)}><FiMaximize/> Scale element · Y</DialogButton>
                      <small>Drag corners for proportional scale or sides for box resizing.</small>
                      {p.elementFields}
                      {active.token.endsWith('.label') && active.kind === 'metric' && (
                        <TextField
                          label="Display label"
                          value={s.custom_labels[active.token.split('.')[0]] || ''}
                          onChange={(e) =>
                            look({
                              custom_labels: {
                                ...s.custom_labels,
                                [active.token.split('.')[0]]: e.target.value
                                  .replace(/[=,]/g, '')
                                  .slice(0, 24),
                              },
                            })
                          }
                        />
                      )}
                      {p.spacingFields}
                      {p.appearanceFields}
                    </>
                  ) : panel === 'new' ? (
                    <>
                      <DialogButton
                        onClick={() =>
                          load(compactLayout(), {
                            fontsize: 24,
                            font_weight: 'bold',
                            opacity: 87,
                            rounding: 14,
                          })
                        }
                      >
                        Compact vertical
                      </DialogButton>
                      {['horizontal', 'vertical', 'two-rows', 'graph-focus'].map((key, i) => (
                        <DialogButton key={key} onClick={() => load(preset(key, s))}>
                          {['Horizontal', 'Vertical', 'Two rows', 'Graph focus'][i]}
                        </DialogButton>
                      ))}
                      <DialogButton onClick={() => load({ ...layout, root: group('Overlay', []) })}>
                        Blank overlay
                      </DialogButton>
                    </>
                  ) : panel === 'library' ? (
                    <>
                      {!slots.length && <small>Use Save style to keep your first overlay here.</small>}
                      {slots.map((id) => (
                        <DialogButton key={id} onClick={() => loadStyle(id)}>
                          {p.styleStore.names[id] || 'Style ' + id}
                        </DialogButton>
                      ))}
                    </>
                  ) : (
                    <>
                      <small>Adding to {active.kind === 'group' ? active.name : p.owner?.name}</small>
                      <DropdownItem
                        label="Reading"
                        selectedOption={reading}
                        rgOptions={Object.entries(catalog).filter(([token])=>!isIcon(token)).map(([data, label]) => ({ data, label }))}
                        onChange={(o) => selectReading(String(o.data))}
                      />
                      <DialogButton onClick={() => p.add('metric', reading)}>Add reading</DialogButton>
                      <DialogButton onClick={() => p.add('group')}>Add group</DialogButton>
                      <strong className="cm-icon-heading">Metric icons</strong>
                      <small>Separate vector elements · choose an icon to add it.</small>
                      <Focusable flow-children="column" className="cm-icon-grid">
                        {Array.from({length:Math.ceil(Object.keys(metricIcons).length/3)},(_,row)=><Focusable key={row} flow-children="row" className="cm-icon-grid-row">
                          {Object.entries(metricIcons).slice(row*3,row*3+3).map(([token,icon])=>isIcon(token)&&<DialogButton key={token} aria-label={'Add '+icon.label+' icon'} onClick={()=>p.add('metric',token)}><MetricIcon token={token} width="1.7em" height="1.7em" color="#e2e4ee"/><span>{icon.label}</span></DialogButton>)}
                        </Focusable>)}
                      </Focusable>
                    </>
                  )}
                </Focusable>
              </div>
            ) : (
              panels.map(([key, title]) => (
                <div key={key} className="cm-card" data-expanded={panel === key}>
                  <DialogButton
                    className="cm-heading"
                    aria-expanded={panel === key}
                    onClick={() => open(key === panel ? null : key)}
                  >
                    <strong>{title}</strong>
                    <small>{summaries[key]}</small>
                    {panel === key ? <FiChevronUp /> : <FiChevronDown />}
                  </DialogButton>
                  {panel === key && (
                    <Focusable flow-children="column" className={key === 'metrics' ? 'cm-list' : 'cm-fields'}>
                      {controls(key)}
                    </Focusable>
                  )}
                </div>
              ))
            )}
          </Focusable>
        </div>
        <Focusable flow-children="column" className="cm-right">
          <Focusable flow-children="row" className="cm-preview-head">
            <strong>Preview</strong>
            <small>{display}</small>
            <span className="cm-fill" />
            <DialogButton
              className="cm-scene"
              aria-label={'Preview background: ' + scenes[backdrop]}
              onClick={() => changeBackdrop((backdrop + 1) % scenes.length)}
            >
              {scenes[backdrop]} <FiRotateCw />
            </DialogButton>
            <DialogButton aria-label="Zoom out" disabled={resize.active || p.zoom <= 0.1} onClick={() => zoom(-0.1)}>
              <FiMinus />
            </DialogButton>
            <output>{Math.round(p.zoom * 100)}%</output>
            <DialogButton aria-label="Zoom in" disabled={resize.active || p.zoom >= 3} onClick={() => zoom(0.1)}>
              <FiPlus />
            </DialogButton>
          </Focusable>
          <div
            className="cm-preview"
            ref={previewRef}
            onPointerDownCapture={beginDrag}
            onPointerMoveCapture={dragMove}
            onPointerUpCapture={e=>endDrag(e,true)}
            onPointerCancelCapture={e=>endDrag(e,false)}
            onLostPointerCapture={e=>endDrag(e,false)}
            data-scene={scenes[backdrop]}
            data-free-root={!!draft.root.free}
            style={{ backgroundImage: backdrop === 0 && !draft.root.free ? 'url(' + scene + ')' : undefined, '--cm-game-bg': backdrop===0?'url('+scene+')':undefined } as React.CSSProperties}
          >
            {p.preview(resize.active?resize.id:drag.current?.id || reorder || (inspect || p.saveOpen ? '' : highlight), draft)}
            {resize.chrome}
            {resize.guides.x!==undefined&&<span className="cm-guide cm-guide-x" style={{left:resize.guides.x}}/>}
            {resize.guides.y!==undefined&&<span className="cm-guide cm-guide-y" style={{top:resize.guides.y}}/>}
            {guides.x!==undefined&&<span className="cm-guide cm-guide-x" style={{left:guides.x}}/>}
            {guides.y!==undefined&&<span className="cm-guide cm-guide-y" style={{top:guides.y}}/>}
          </div>
          <Focusable flow-children="row" className="cm-preview-foot">
            <DialogButton disabled={!p.canUndo || !!reorder || resize.active} onClick={p.undo}>
              <FiRotateCcw /> Undo
            </DialogButton>
            <DialogButton disabled={!p.canRedo || !!reorder || resize.active} onClick={p.redo}>
              <FiRotateCw /> Redo
            </DialogButton>
            <DialogButton
              disabled={resize.active}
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
        <span>
          <b>A</b> {reorder?'Confirm':resize.mode?'Select':'Edit'}
        </span>
        <DialogButton onClick={back}>
          <b>B</b> {reorder || resize.mode ? 'Cancel' : 'Back'}
        </DialogButton>
        <DialogButton onClick={resize.mode?resize.togglePad:add} disabled={p.saving || !!reorder}>
          <b>X</b> {resize.mode?(resize.padMode?'Navigate':'Resize'):'Add metric'}
        </DialogButton>
        {(inspect || panel === 'metrics' || panel === 'layout') &&
          !p.saveOpen &&
          root.children.length > 0 && (
            <DialogButton onClick={()=>resize.mode?resize.finish(true):reorder?finishMove(true):inspect?resize.open(active.id):moveFocus()}>
              <b>Y</b> {resize.mode||reorder?'Done':inspect?'Scale':'Move'}
            </DialogButton>
          )}
        <DialogButton
          className="cm-save"
          disabled={p.saving || !!reorder || resize.active}
          onClick={() => {
            Inspect(false);
            set('metrics');
            p.toggleSave();
          }}
        >
          Save style
        </DialogButton>
        <DialogButton className="cm-apply" disabled={p.saving || !!reorder || resize.active} onClick={p.apply}>
          <FiCheck /> Apply layout
        </DialogButton>
      </Focusable>
    </Focusable>
  );
}
