// SPDX-License-Identifier: GPL-3.0-only
import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import {DialogButton,Focusable,TextField} from '@decky/ui';
import {FiActivity,FiBattery,FiClock,FiChevronDown,FiCpu,FiHardDrive,FiLayers,FiMonitor,FiSearch,FiZap} from 'react-icons/fi';
import {themeCSS} from '../ui-theme';
import {catalog} from './model';
import {initialData} from './Hud';
import {readingCategory,readingGroups,type ReadingCategory} from './reading-catalog';

const categoryIcons={fps:FiActivity,framegen:FiLayers,cpu:FiCpu,gpu:FiMonitor,memory:FiHardDrive,battery:FiBattery,tdp:FiZap,other:FiClock};
const d=initialData;
// Explicitly illustrative editor values; never read game state here.
const samples:Record<string,string>={
 'fps.label':'FPS','fps.value':String(d.fps),'fps.ms':d.ms+' ms','fps.average':'AVG '+d.average,'fps.low1':'1% LOW '+d.low1,
 'fps.game':String(Math.round(d.fps/2)),'fps.generated':String(d.fps-Math.round(d.fps/2)),'fps.output':String(d.fps),'graph.framegen':'Graph','graph':'Graph',
 'cpu.label':'CPU','cpu.load':d.cpu+'%','cpu.temp':d.cpuTemp+'°C','cpu.clock':d.cpuClock+' MHz','cpu.power':d.cpuPower+' W',
 'gpu.label':'GPU','gpu.load':d.gpu+'%','gpu.temp':d.gpuTemp+'°C','gpu.clock':d.gpuClock+' MHz','gpu.power':d.gpuPower+' W','gpu.junction':'68°C','gpu.fan':'2800 RPM','gpu.voltage':'850 mV',
 'ram.label':'RAM','ram.value':d.ram+' GiB','ram.game':d.gameRam+' GiB','ram.swap':d.swap+' GiB','vram.label':'VRAM','vram.value':d.vram+' GiB','vram.temp':'58°C','vram.clock':'900 MHz',
 'battery.label':'BATT','battery.value':d.battery+'%','battery.time':'2h 15m','battery.power':d.draw+' W','tdp.label':'TDP','tdp.reading':d.tdp+' W','tdp.value':'TDP '+d.tdp+' W','time.value':'22:15','separator':'Line',
};
const readingPickerCSS=`
.cm-reading-screen{position:fixed;inset:0 0 40px;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);place-items:center;box-sizing:border-box;padding:8px;overflow:hidden;z-index:10}
.cm-reading-panel{width:min(1280px,88vw);max-width:100%;min-width:0;min-height:0;max-height:100%;display:flex;flex-direction:column}
.cm-reading-dialog{width:100%;max-width:100%;max-height:100%;display:flex;flex-direction:column;gap:12px;padding:20px;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;font-size:16px;line-height:1.35;overflow:hidden;text-align:left;background:var(--surface)}
.cm-reading-dialog *{box-sizing:border-box;min-width:0}
.cm-reading-head{display:flex;flex-direction:column;gap:4px;padding-bottom:12px;border-bottom:1px solid var(--line)}
.cm-reading-head strong{font-size:22px;font-weight:700}
.cm-reading-head small,.cm-reading-dialog small{font-size:13px;color:var(--muted)}
.cm-reading-search{display:flex;align-items:center;gap:8px;min-height:44px;background:var(--control);border:1px solid var(--line);border-radius:4px;padding:0 12px;flex:none}
.cm-reading-search>svg{width:18px;height:18px;flex:none;color:var(--muted)}
.cm-reading-search>div,.cm-reading-search>label{flex:1;padding:0!important;min-width:0}
.cm-reading-search input{font:inherit!important;color:var(--ink)!important;background:transparent!important;border:0!important;width:100%!important;min-height:40px!important;padding:4px!important;outline-offset:-2px}
.cm-reading-search input:focus-visible{outline:2px solid var(--focus)}
.cm-reading-search kbd{font:inherit;font-size:12px;border:1px solid var(--line);padding:4px 8px;border-radius:4px;color:var(--muted)}
.cm-reading-body{display:flex;gap:20px;min-height:0;flex:1;overflow:hidden}
.cm-reading-categories,.cm-reading-results{display:flex;flex-direction:column;min-height:0;gap:4px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--muted) transparent}
.cm-reading-categories{flex:0 0 min(296px,36%);background:var(--raised);border-radius:4px;padding:8px}
.cm-reading-results{flex:1;padding-right:4px}
.cm-reading-column-title{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px;color:var(--muted)}
.cm-reading-column-title strong{color:var(--ink);font-size:18px;line-height:1.3}
.cm-reading-table-head{display:flex;justify-content:space-between;color:var(--muted);font-size:11px;font-weight:600;letter-spacing:.04em;padding:0 8px 4px}
.cm-reading-dialog .cm-reading-choice,.cm-reading-dialog .cm-reading-category,.cm-reading-dialog .cm-reading-back{display:flex!important;align-items:center;justify-content:flex-start!important;gap:8px;min-height:44px!important;width:100%!important;flex-shrink:0;margin:0!important;padding:8px 12px!important;font:inherit!important;color:var(--ink)!important;line-height:1.3!important;text-align:left!important;white-space:normal!important;border:1px solid transparent!important;box-shadow:none!important;background:transparent!important;border-radius:4px!important}
.cm-reading-dialog .cm-reading-choice{background:var(--raised)!important;border-color:var(--line)!important}
.cm-reading-dialog .cm-reading-choice[aria-pressed=true],.cm-reading-dialog .cm-reading-category[aria-pressed=true]{background:color-mix(in srgb,var(--accent) 25%,var(--surface))!important;border-color:var(--focus)!important;font-weight:600!important}
.cm-reading-dialog .cm-reading-category[aria-pressed=true]{border-color:transparent!important;border-left:3px solid var(--focus)!important;padding-left:10px!important}
.cm-reading-choice span:nth-child(2),.cm-reading-category span:nth-child(2){flex:1}
.cm-reading-category svg{width:18px;height:18px;flex:none;color:var(--muted)}
.cm-reading-category[aria-pressed=true] svg,.cm-reading-choice[aria-pressed=true] .cm-reading-sample{color:var(--focus)}
.cm-reading-dialog .cm-reading-sample{flex-shrink:0;color:var(--muted);font-variant-numeric:tabular-nums;text-align:right;font-size:14px}
.cm-reading-radio{width:14px;height:14px;flex:none;border:1px solid var(--muted);border-radius:50%}
.cm-reading-choice[aria-pressed=true] .cm-reading-radio{border:3px solid var(--focus)}
.cm-reading-dialog :is(button,.DialogButton):is(:focus-visible,.gpfocus,[class*="gpfocus"]){outline:2px solid var(--focus)!important;outline-offset:-2px!important}
.cm-reading-dialog .cm-reading-category:disabled{opacity:.42}
.cm-reading-empty{padding:16px 8px;color:var(--muted)}
.cm-reading-footer{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid var(--line);padding-top:8px}
.cm-reading-footer .cm-reading-back{width:auto!important}
.cm-reading-footer>span{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:13px}
.cm-reading-footer kbd{font:inherit;border:1px solid var(--line);border-radius:50%;display:grid;place-items:center;width:22px;height:22px;color:var(--ink)}
.cm-reading-dialog .cm-reading-choice::before,.cm-reading-dialog .cm-reading-choice::after,.cm-reading-dialog .cm-reading-category::before,.cm-reading-dialog .cm-reading-category::after{display:none!important}
@media(max-height:600px){.cm-reading-dialog{padding:12px;gap:8px;font-size:15px}.cm-reading-head{padding-bottom:8px}.cm-reading-head strong{font-size:18px}.cm-reading-head small{display:none}}
@media(max-width:600px){.cm-reading-panel{width:100%}.cm-reading-dialog{padding:8px;gap:8px;font-size:15px}.cm-reading-body{gap:8px;flex-direction:column}.cm-reading-categories{flex:none;flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:4px}.cm-reading-dialog .cm-reading-category{width:auto!important;flex:none;white-space:nowrap!important;padding:8px!important}.cm-reading-category small,.cm-reading-categories>small{display:none}.cm-reading-column-title{padding:4px}.cm-reading-dialog .cm-reading-choice{padding:8px!important}.cm-reading-footer>span:first-child{display:none}}
`;

export function ReadingScreen({value,choose,close,topSafeInset=0}:{value:string;choose:(token:string)=>void;close:()=>void;topSafeInset?:number}){
 const initial=readingCategory(value);
 const [category,setCategory]=useState<ReadingCategory>(initial),[query,setQuery]=useState('');
 const root=useRef<HTMLDivElement>(null);
 const [horizontal,setHorizontal]=useState(false);
 useEffect(()=>{
  const win=root.current?.ownerDocument.defaultView;if(!win)return;
  const update=()=>setHorizontal(win.innerWidth<=600);
  update();win.addEventListener('resize',update);
  return()=>win.removeEventListener('resize',update);
 },[]);
 const reveal=(el:HTMLElement)=>el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
 const groups=readingGroups(query),active=groups.find(g=>g.id===category&&g.readings.length)||groups.find(g=>g.readings.length);
 useEffect(()=>{
  const list=root.current?.querySelector<HTMLElement>('.cm-reading-results');
  if(list)list.scrollTop=0;
  // At short heights and narrow widths, the category rail deliberately
  // scrolls. A visible selected/focused button always follows navigation.
  const current=root.current?.querySelector<HTMLElement>('[data-reading-category][aria-pressed=true]');
  if(current)reveal(current);
 },[active?.id,query]);
 const focusSearch=()=>root.current?.querySelector<HTMLInputElement>('input')?.focus();
 const updateQuery=(q:string)=>{setQuery(q.slice(0,100));if(!q.trim())setCategory(initial)};
 useEffect(()=>{
  const el=root.current;if(!el)return;
  // Restore focus to the current reading when opening, not to the search box.
  const button=el.querySelector<HTMLElement>('[data-reading-token="'+value+'"]')||el.querySelector<HTMLElement>('[data-reading-category]');
  button?.focus();
 },[]);
 const key=(e:KeyboardEvent<HTMLDivElement>)=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
  if((e.target as HTMLElement).tagName==='INPUT'){if(e.key==='Enter'){e.preventDefault();e.stopPropagation()}return}
  const el=root.current;if(!el)return;
  const current=(e.target as HTMLElement).closest<HTMLElement>('[data-reading-category],[data-reading-token]');if(!current)return;
  const inCategory=current.hasAttribute('data-reading-category');
  const siblings=Array.from(el.querySelectorAll<HTMLElement>(inCategory?'[data-reading-category]:not([disabled])':'[data-reading-token]'));
  const index=siblings.indexOf(current);
  let next:HTMLElement|undefined;
  const firstReading=()=>el.querySelector<HTMLElement>('[data-reading-token][aria-pressed=true]')||el.querySelector<HTMLElement>('[data-reading-token]')||undefined;
  const activeCategory=()=>el.querySelector<HTMLElement>('[data-reading-category][aria-pressed=true]')||undefined;
  if(inCategory){
   if(e.key===(horizontal?'ArrowRight':'ArrowDown'))next=siblings[index+1];
   else if(e.key===(horizontal?'ArrowLeft':'ArrowUp'))next=siblings[index-1];
   else if(e.key===(horizontal?'ArrowDown':'ArrowRight'))next=firstReading();
  }else{
   if(e.key==='ArrowDown')next=siblings[index+1];
   else if(e.key==='ArrowUp')next=siblings[index-1]||(horizontal?activeCategory():undefined);
   else if(e.key==='ArrowLeft'&&!horizontal)next=activeCategory();
  }
  if(!next)return;
  e.preventDefault();e.stopPropagation();next.focus({preventScroll:true});reveal(next);if(next.dataset.readingCategory)setCategory(next.dataset.readingCategory as ReadingCategory);
 };
 // Native Steam dialogs impose a separate, narrow width even on
 // bAllowFullSize content. Use the existing full-screen editor route instead,
 // with the same safe top and bottom areas as the Studio.
 return <div className="claw-theme cm-reading-screen" style={{paddingTop:Math.max(0,topSafeInset)+8}}>
  <style>{themeCSS}</style><style>{readingPickerCSS}</style>
  <div ref={root} className="cm-reading-panel"><Focusable flow-children="column" className="cm-reading-dialog" role="dialog" aria-modal="true" aria-label="Reading" onKeyDown={key}
   onOptionsActionDescription="Search" onOptionsButton={e=>{e.preventDefault();e.stopPropagation();focusSearch()}}
   onCancelActionDescription="Back" onCancelButton={e=>{e.preventDefault();e.stopPropagation();close()}}>
   <div className="cm-reading-head"><strong>Reading</strong><small>Choose a metric for your overlay</small></div>
   <div className="cm-reading-search"><FiSearch aria-hidden="true"/><TextField aria-label="Search readings" placeholder="Search readings…" value={query} onChange={e=>updateQuery(e.target.value)}/><kbd>Y</kbd></div>
   <Focusable className="cm-reading-body" flow-children={horizontal?"column":"row"}>
    <Focusable className="cm-reading-categories" flow-children={horizontal?"row":"column"} aria-label="Reading categories" onGamepadFocus={event=>{const target=(event.target as HTMLElement|null)?.closest?.<HTMLElement>('[data-reading-category]');if(target?.dataset.readingCategory&&!target.hasAttribute('disabled')){setCategory(target.dataset.readingCategory as ReadingCategory);reveal(target)}}}>
     <small className="cm-reading-column-title">CATEGORIES</small>
     {groups.map(g=>{const Icon=categoryIcons[g.id];return <DialogButton key={g.id} data-reading-category={g.id} aria-label={g.label} aria-pressed={active?.id===g.id} disabled={!g.readings.length} className="cm-reading-category" onClick={()=>setCategory(g.id)}><Icon aria-hidden="true"/><span>{g.label}</span><small>{g.readings.length}</small></DialogButton>})}
    </Focusable>
    <Focusable className="cm-reading-results" flow-children="column" aria-label="Readings">
     {active?<><div className="cm-reading-column-title"><strong>{active.label}</strong><small>{active.readings.length} readings</small></div><div className="cm-reading-table-head"><span>READING</span><span>SAMPLE</span></div>
      {active.readings.map(r=><DialogButton key={r.token} data-reading-token={r.token} aria-label={r.label} aria-pressed={value===r.token} preferredFocus={value===r.token} className="cm-reading-choice" onClick={()=>choose(r.token)}><span className="cm-reading-radio" aria-hidden="true"/><span>{r.label}</span><span className="cm-reading-sample">{samples[r.token]??'—'}</span></DialogButton>)}</>:<div role="status" className="cm-reading-empty">No readings match your search.</div>}
    </Focusable>
   </Focusable>
   <Focusable className="cm-reading-footer" flow-children="row"><span>Selected: {catalog[value]??value}</span><span><kbd>A</kbd> Select</span><DialogButton className="cm-reading-back" onClick={close}><kbd>B</kbd> Back</DialogButton></Focusable>
  </Focusable></div>
 </div>
}
export function ReadingPicker({value,onOpen}:{value:string;onOpen:()=>void}){
 return <div className="cm-compact-wrap"><DialogButton className="cm-compact-row cm-compact-select" aria-label="Reading" onClick={onOpen}>
  <span className="cm-compact-label">Reading</span><span className="cm-compact-value">{catalog[value]??value}<FiChevronDown aria-hidden="true"/></span>
 </DialogButton></div>;
}
