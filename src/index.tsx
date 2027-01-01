import {themeCSS} from "./ui-theme";
import { definePlugin, routerHook } from "@decky/api";
import {
  ButtonItem,
  Field,
  PanelSection,
  PanelSectionRow,
  DialogButton,
  Focusable,
} from "@decky/ui";
import {useEffect,useState} from "react";

import {useClawController,readActivePdcProfileKey,setTdpGameContext} from "./controller";
import {EditorPage} from "./pages/EditorPage";
import {UiBoundary} from "./components/UiBoundary";
import {EDITOR_PATH,disposeEditorPage,setEditorRouteAvailable,traceEditor} from "./modular/editor-page";
import {OverlayCard,RendererCard} from "./pages/OverlayCard";
import {PositionCard} from "./pages/LayoutCard";
import {ModularEditor} from "./pages/ModularEditor";
import {MyOverlays,RecentOverlays,useRecentOverlays} from "./pages/ColorsAndFontCard";
import {ActivationCard} from "./pages/ActivationCard";
import {AdvancedOverlay} from "./modular/AdvancedOverlay";
import {AdvancedCard} from "./pages/AdvancedCard";
import {reportCurrentFramegenGame} from "./pages/GeneratedFrames";
import {installRestartConfirmation} from "./restart-confirmation";

// Approved BetterOverlay 21A-v2 vector; used by both Decky title and plugin rail.
function BetterOverlayIcon(){return <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 64 64" color="#f7f8f8" aria-hidden="true"><path d="M15 42H7V9H41V16" fill="none" stroke="#5e6ad2" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M17.00 22.20Q17.00 19.00 20.20 19.00L34.80 19.00Q38.00 19.00 40.46 21.05L47.93 27.27Q50.00 29.00 50.00 31.70L50.00 32.38Q50.00 35.00 47.75 36.35L47.25 36.65Q45.00 38.00 47.25 39.35L47.75 39.65Q50.00 41.00 50.00 43.62L50.00 44.30Q50.00 47.00 47.93 48.73L40.46 54.95Q38.00 57.00 34.80 57.00L20.20 57.00Q17.00 57.00 17.00 53.80ZM25.54 26.00Q24.00 26.00 24.00 27.54L24.00 33.46Q24.00 35.00 25.54 35.00L34.46 35.00Q36.00 35.00 37.33 34.24L41.67 31.76Q43.00 31.00 41.75 30.11L37.25 26.89Q36.00 26.00 34.46 26.00ZM25.54 50.00Q24.00 50.00 24.00 48.46L24.00 42.54Q24.00 41.00 25.54 41.00L34.46 41.00Q36.00 41.00 37.33 41.76L41.67 44.24Q43.00 45.00 41.75 45.89L37.25 49.11Q36.00 50.00 34.46 50.00Z" fill="currentColor" fillRule="evenodd"/></svg>;}
// Decky renders titleView outside the content React tree. Reuse the
// controller's verified installed version rather than issuing a second RPC.
let titleVersion:string|null=null;
const titleListeners=new Set<(version:string|null)=>void>();
function publishTitleVersion(version:string|null){
 if(titleVersion===version)return;
 titleVersion=version;
 for(const listener of titleListeners)listener(version);
}
function BetterOverlayTitle(){
 const [version,setVersion]=useState(titleVersion);
 useEffect(()=>{titleListeners.add(setVersion);setVersion(titleVersion);return()=>{titleListeners.delete(setVersion)}},[]);
 return <div style={{display:"flex",alignItems:"center",gap:8,fontSize:18,fontWeight:600,letterSpacing:"-.035em",fontFamily:"ClawInter,system-ui,sans-serif",width:"100%",minWidth:0,boxSizing:"border-box"}}>
  <span style={{fontSize:28,display:"flex",flexShrink:0}}><BetterOverlayIcon/></span>
  <span style={{flex:1,minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>BetterOverlay</span>
  {version&&<small style={{fontSize:11,fontWeight:400,color:"inherit",opacity:.72,letterSpacing:0,fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap"}}>v{version}</small>}
 </div>;
}
type QamTab="overlay"|"library"|"setup";
const tabs:readonly [QamTab,string][]=[["overlay","Overlay"],["library","My overlays"],["setup","Setup"]];
// Keep navigation when Decky unmounts and restores the QAM around the fullscreen editor.
let lastQamTab:QamTab="overlay";

/** Thin Decky shell: shared CSS, connection recovery and quick access controls. */
function Content(){
  const vm=useClawController();
  const {connecting, connectionError, ready, refresh}=vm;
  const recent=useRecentOverlays(vm);
  useEffect(()=>{publishTitleVersion(vm.installedVersion)},[vm.installedVersion]);
  const [tab,setTab]=useState<QamTab>(()=>lastQamTab);
  const selectTab=(next:QamTab)=>{lastQamTab=next;setTab(next);};

  return (
    <Focusable flow-children="column" className="claw-theme" style={{minHeight:"100%"}}>
      <style>{themeCSS}</style>
      <style>{`
        [data-section="metrics"] .metric-card:focus-within {
          border-color: #ffffff !important; box-shadow: 0 0 0 1px #ffffff;
        }
        [data-section="metrics"] button:focus-visible {
          outline: 2px solid #ffffff !important; outline-offset: -3px;
          box-shadow: inset 0 0 0 1px #ffffff;
        }
        /* Match actual SteamOS D-pad focus flow to visible grid rows. */
        .claw-tiles {
          display: flex; flex-direction: column;
          gap: 6px; width: 100%; min-width: 0; padding: 4px 0 10px;
          box-sizing: border-box;
        }
        .claw-grid-row {
          display: grid; gap: 6px; width: 100%;
          max-width: 100%; min-width: 0; box-sizing: border-box;
        }
        .claw-grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .claw-grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .claw-tiles > *, .claw-tiles button, .claw-grid-row > * {
          min-width: 0 !important; max-width: 100%; box-sizing: border-box;
        }
        .claw-tiles button { white-space: normal !important; overflow-wrap: anywhere; }
         /* Each Layout slider uses exactly the available inset card width.
            A safe inset keeps headings, values and both thumb endpoints away
            from Decky's card edges. No clipping or fixed pixel track width. */
         .claw-theme .claw-control-group,
         .claw-theme .claw-control-group > div:last-child {
           width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box;
         }
         .claw-theme .claw-layout-slider {
           display: block; width: 100% !important; max-width: 100% !important;
           min-width: 0 !important; box-sizing: border-box !important;
           margin: 2px 0 8px !important; padding: 0 14px 0 10px !important;
         }
         .claw-theme .claw-slider-control,
         .claw-theme .claw-slider-native {
           display: block; width: 100%; max-width: 100%;
           min-width: 0; box-sizing: border-box;
         }
         .claw-theme .claw-slider-heading {
           display: grid; width: 100%; max-width: 100%; min-width: 0;
           grid-template-columns: minmax(0, 1fr) minmax(48px, max-content);
           column-gap: 10px; align-items: baseline; box-sizing: border-box;
           padding: 0 0 4px 0;
         }
         .claw-theme .claw-slider-label {
           min-width: 0; overflow-wrap: anywhere;
           white-space: normal; line-height: 1.25;
         }
         .claw-theme .claw-slider-number {
           min-width: 48px; text-align: right; white-space: nowrap;
           overflow: visible; text-overflow: clip;
           font-variant-numeric: tabular-nums;
         }
         .claw-theme .claw-slider-native > *,
         .claw-theme .claw-slider-native :is(
           [class*="DialogSlider"], [class*="SliderControl"],
           [class*="SliderRoot"], [class*="SliderTrack"],
           [class*="sliderTrack"], [class*="SliderField"], input[type="range"]
         ) {
           min-width: 0 !important; max-width: 100% !important;
           box-sizing: border-box !important; flex-shrink: 1 !important;
         }
         .claw-theme .claw-slider-native > * {
           width: 100% !important;
         }

         .claw-style-tiles .style-group-icon {
          display: inline-flex; align-items: center; justify-content: center;
          margin: 0 !important; color: #d5dce6; font-size: 13px; line-height: 1;
        }
        .claw-metric-row { margin-bottom: 7px; width: 100%; min-width: 0; }
         .claw-style-row { margin-bottom: 7px; width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; }
         .claw-style-tiles { padding-bottom: 2px; }
         .claw-style-detail {
           margin: 8px 0 10px; padding: 9px 7px; width: 100%;
           min-width: 0; max-width: 100%; box-sizing: border-box;
           background: #111820; border: 1px solid #303b48;
           border-left: 3px solid #3186f5; border-radius: 8px;
         }
        /* One accessible controller row per style token. */
         [data-section="colors"] .claw-style-detail {
           margin: 5px 0 7px; padding: 6px 5px;
         }
         [data-section="colors"] .claw-token-card {
           width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box;
           padding: 6px 6px 7px; margin: 0 0 5px;
           background: #18222e; border: 1px solid #303b48; border-radius: 7px;
         }
         [data-section="colors"] .claw-token-title {
           font-size: 12px; line-height: 1.2; font-weight: 700;
           color: #e7f5ff; margin: 0 0 5px; overflow-wrap: anywhere;
         }
         [data-section="colors"] .claw-token-controls {
           width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box;
           display: flex; gap: 5px;
         }
         [data-section="colors"] .claw-token-controls > button {
           min-width: 0 !important; box-sizing: border-box;
         }
         .claw-metric-tiles { padding-bottom: 2px; }
        .claw-metric-tiles .metric-card:focus-within {
          outline: 2px solid #ffffff; outline-offset: -2px; border-radius: 8px;
        }
        .claw-metric-tiles button[aria-pressed="true"] {
          box-shadow: 0 0 0 1px #3186f5 inset;
        }
        .claw-weight-tiles .claw-grid-row { min-height: 39px; }
        [data-section="colors"] .loaded-style-status {
          padding: 8px 9px; margin: 0 0 10px; background: #172738;
          border: 1px solid #354b68; border-radius: 7px;
          font-size: 12px; color: #e0e7ef;
          width: 100%; min-width: 0; max-width: 100%; box-sizing: border-box;
          overflow-wrap: anywhere;
        }
        /* Saved styles are compact accordions in the narrow QAM. */
        .claw-preset-list {
          display: grid; grid-template-columns: minmax(0, 1fr);
          gap: 8px; width: 100%; min-width: 0; max-width: 100%;
          padding: 0; margin: 0 0 8px; box-sizing: border-box;
        }
        .claw-preset-card {
          min-width: 0; max-width: 100%; box-sizing: border-box;
          border-radius: 9px; padding: 4px;
          background: #141e29; border: 1px solid #354252;
        }
        .claw-preset-card[data-loaded="true"] {
          background: #19375c; border-color: #3186f5;
        }
        .claw-preset-actions {
          display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 5px; width: 100%; min-width: 0; margin-top: 5px;
          box-sizing: border-box;
        }
        .claw-preset-heading {
          display: flex !important; align-items: center; gap: 6px;
          width: 100% !important; min-width: 0 !important; min-height: 44px !important;
          margin: 0 !important; padding: 5px 8px !important;
          text-align: left; background: transparent !important; border: 0 !important;
        }
        /* Sample-only thumbnails stay visible on every slot, even collapsed.
           The heading remains the only focus target until its actions open. */
        .claw-preset-preview{width:100%;min-width:0;box-sizing:border-box;padding:0 4px 4px;pointer-events:none}
        .claw-preset-preview-note{display:block;color:var(--muted);font-size:11px;line-height:1.35;padding:0 4px}
        .claw-preset-preview .cm-saved-preview{height:64px;width:100%;box-sizing:border-box;background:var(--bg,#111319);border:1px solid var(--line,#354252);border-radius:4px;overflow:hidden;position:relative;display:grid;place-items:center;pointer-events:none}
        .claw-preset-preview .cm-saved-preview-stage{width:1280px;height:800px;position:absolute;left:0;top:0;transform-origin:top left;pointer-events:none}
        .claw-preset-preview .modular-hud{width:max-content;white-space:nowrap}
        .claw-preset-preview .cm-saved-preview small{color:var(--muted);font-size:11px}
        .claw-preset-heading-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 700; }
        .claw-preset-heading-status { flex: none; color: #aab4c1; font-size: 10px; }
        .claw-preset-add { width: 100% !important; min-width: 0 !important; min-height: 35px !important; margin: 0 !important; padding: 5px 8px !important; font-size: 12px !important; }
        .claw-preset-empty { padding: 6px 8px; color: #aab4c1; font-size: 11px; }
        .claw-modular-templates button { min-height: 38px !important; padding: 5px 4px !important; font-size: 12px !important; white-space: nowrap !important; }
        .claw-modular-actions { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; width: 100%; min-width: 0; }
        .claw-modular-actions button { width: 100% !important; min-width: 0 !important; min-height: 36px !important; margin: 0 !important; padding: 5px 4px !important; font-size: 12px !important; white-space: nowrap !important; }
        .claw-preset-actions > button {
          width: 100% !important; max-width: 100% !important;
          min-width: 0 !important; margin: 0 !important;
          padding: 5px 3px !important; box-sizing: border-box;
          font-size: 11px !important; min-height: 44px !important;
          white-space: normal !important; overflow-wrap: anywhere;
        }
        .claw-preset-actions .claw-preset-label {
          display: inline-flex; align-items: center; justify-content: center;
          gap: 5px; width: 100%; min-width: 0;
          white-space: nowrap; font-size: 12px; line-height: 1.2;
        }
        .claw-preset-actions .claw-preset-label svg {
          display: block; flex: 0 0 auto;
          width: 12px; height: 12px;
        }
        .claw-theme .cm-section{border-bottom:1px solid var(--line);min-width:0}
        .claw-theme .cm-drawer{background:var(--surface);padding:8px;overflow-wrap:anywhere}
        .claw-theme .cm-drawer .claw-control-group,.claw-theme .claw-preset-card{background:var(--raised)!important;border-color:var(--line)!important;border-radius:6px}
        .claw-theme .claw-preset-card[data-loaded=true]{border-color:var(--focus)!important}
        .claw-theme .cm-drawer button,.claw-theme .cm-actions button{background:var(--control)!important;color:var(--ink)!important;border-radius:6px!important}
        .claw-theme .cm-drawer button[aria-pressed=true]{background:#343964!important;color:white!important;border-color:var(--accent)!important}
        .claw-theme .claw-accordion-header > button,.claw-theme button.cm-power,.claw-theme .cm-current button,.claw-theme button.cm-open{
          appearance:none;display:flex!important;align-items:center;gap:8px;min-width:0!important;
          width:100%!important;padding:4px!important;min-height:48px!important;margin:0!important;
          font:500 14px/1.3 ClawInter,sans-serif!important;color:var(--ink)!important;
          border:0!important;border-radius:6px!important;background:transparent!important;
          text-align:left!important;box-shadow:none!important;white-space:normal!important
        }
        .claw-theme .claw-accordion-header strong{font-weight:600;flex-shrink:0}
        .claw-theme .claw-accordion-header small{margin-left:auto;font-size:12px;color:var(--muted);text-align:right;font-variant-numeric:tabular-nums}
        .claw-theme .claw-accordion-header > button>svg{width:12px;color:var(--muted);flex:none}
        .claw-theme .claw-accordion-icon{display:flex;font-size:18px;color:var(--muted);margin-right:4px}
        .claw-theme .claw-accordion-header:focus-within .claw-accordion-icon,
        .claw-theme .claw-accordion-header:has(.gpfocus) .claw-accordion-icon{color:var(--ink)}
        .claw-theme .claw-accordion-header:focus-within > button,
        .claw-theme .claw-accordion-header:has(.gpfocus) > button,
        .claw-theme [data-section][data-focused="true"] .claw-accordion-header > button{background:var(--control)!important}
        .claw-theme button.cm-power{min-height:72px!important;font-size:16px!important;justify-content:space-between;font-weight:600!important}
        .cm-power small{display:block;font-size:12px;margin-top:3px;font-weight:500}
        .cm-switch{border-radius:16px;width:40px;height:24px;flex:none;background:#44464e;padding:3px;box-sizing:border-box}
        .cm-switch:after{display:block;content:"";background:white;border-radius:50%;width:18px;height:18px}
        .cm-power[aria-pressed=true] .cm-switch{background:var(--accent)}
        .cm-power[aria-pressed=true] .cm-switch:after{margin-left:auto}
        .cm-current{display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--line);padding:12px 0 8px 4px;gap:4px}
        .cm-current>div{min-width:0}
        .cm-current small{font-weight:600;letter-spacing:.08em;text-transform:uppercase;font-size:11px;color:var(--muted)}
        .cm-current strong{display:block;font-weight:600;font-size:17px;margin-top:4px;overflow-wrap:anywhere}
        .claw-theme .cm-current button{width:44px!important;flex:none;justify-content:center;font-size:20px!important}
        .cm-thumb{position:relative;overflow:hidden;aspect-ratio:2/1;background:center/cover;border-radius:6px;margin-bottom:8px;pointer-events:none}
        .cm-thumb .modular-hud{width:max-content;white-space:nowrap}
        .claw-theme button.cm-open{justify-content:center;background:var(--accent)!important;min-height:44px!important;font-weight:600!important;margin-bottom:8px!important;color:white!important}
        .claw-theme button:disabled{opacity:.55}
        .claw-theme button:is(:focus,:focus-visible,.gpfocus,[class*="gpfocus"]),
        .claw-hud-anchor:focus,.claw-hud-anchor:focus-visible,.claw-hud-anchor.gpfocus,
        .claw-hud-anchor[class*="gpfocus"],.claw-hud-anchor:focus-within,
        .claw-control-button.gpfocus,.claw-control-button:focus-visible{
           outline: 2px solid var(--focus) !important;outline-offset:-2px!important;box-shadow:none!important
        }
        .claw-theme button.cm-open:focus,.claw-theme button.cm-open.gpfocus{outline-color:white!important}
        .claw-theme [role=alert]{color:#ff9797;overflow-wrap:anywhere}
        .claw-rename-modal { max-width: 100%; overflow-wrap: anywhere; }
        .claw-rename-modal input { max-width: 100%; box-sizing: border-box; }
        /* BetterOverlay QAM: Obsidian/Linear Precision. Decky still owns the
           focus tree, panel scrolling, and native footer. */
        .claw-theme{--bo-success:#4cb782;--bo-warning:#d7a642;--bo-preview-scrim:rgba(8,9,10,.78);background:var(--surface)}
        .claw-theme .bo-tabs{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.2fr) minmax(0,.9fr);gap:4px;padding:0 12px;border-bottom:1px solid var(--line);width:100%;box-sizing:border-box}
        .claw-theme .bo-tabs .bo-tab{display:flex!important;align-items:center;justify-content:center;min-height:44px!important;width:100%!important;min-width:0!important;margin:0!important;padding:4px!important;white-space:normal!important;text-align:center!important;line-height:1.2!important;overflow-wrap:anywhere;font-size:13px!important;font-weight:600!important;color:var(--muted)!important;background:transparent!important;box-shadow:none!important;border:0!important;border-bottom:2px solid transparent!important;border-radius:0!important}
        .claw-theme .bo-tabs .bo-tab[aria-pressed=true]{color:var(--ink)!important;border-bottom-color:var(--accent)!important}
        .claw-theme .bo-content{padding:12px 12px 16px;box-sizing:border-box;min-width:0;width:100%;display:flex;flex-direction:column;gap:12px}
        .claw-theme .bo-content>*{max-width:100%;box-sizing:border-box}
        .claw-theme .bo-section{border-top:1px solid var(--line)}
        .claw-theme button.cm-power{min-height:48px!important;padding:0 4px!important;margin:0!important}
        .claw-theme .cm-power small{display:flex;align-items:center;gap:6px;color:var(--muted)!important;line-height:1.3}
        .claw-theme .bo-dot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--bo-success)}
        .claw-theme .bo-dot[data-connected=false]{background:var(--bo-warning)}
        .claw-theme .cm-current{border-top:0;padding:0 4px;gap:8px;min-height:44px}
        .claw-theme .cm-current small{letter-spacing:.055em;font-weight:600}
        .claw-theme .cm-current strong{font-size:18px;line-height:1.3;font-weight:600;margin-top:2px;letter-spacing:-.035em}
        .claw-theme .cm-current button{height:44px!important;min-height:44px!important;background:var(--control)!important;border:1px solid var(--line)!important}
        .claw-theme .bo-active{display:flex;align-items:center;gap:4px;color:var(--bo-success);font-size:11px;white-space:nowrap;flex-shrink:0}
        .claw-theme .cm-thumb{aspect-ratio:auto;height:112px;margin:0;border:1px solid var(--line);box-sizing:border-box}
        .claw-theme .cm-thumb .bo-preview-label{position:absolute;bottom:4px;right:4px;font-size:10px;color:white;background:var(--bo-preview-scrim);padding:2px 4px;border-radius:4px}
        .claw-theme button.cm-open{margin:0!important;width:100%!important}
        .claw-theme button.cm-open:focus,.claw-theme button.cm-open.gpfocus{outline:2px solid var(--focus)!important;outline-offset:1px!important}
        .claw-theme .bo-recent{border-top:1px solid var(--line);padding-top:12px;min-width:0}
        .claw-theme .bo-recent-title{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 0 8px}
        .claw-theme .bo-recent-title strong{font-size:14px;font-weight:600}
        .claw-theme .bo-recent-title small{font-size:12px;color:var(--muted)}
        .claw-theme .bo-recent-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%;min-width:0}
        .claw-theme .bo-recent-card{position:relative;border:1px solid var(--line);border-radius:6px;background:var(--raised);min-width:0;max-width:100%;overflow:hidden}
        .claw-theme .bo-recent-art{pointer-events:none;min-width:0;width:100%;position:relative}
        .claw-theme .bo-recent-art .claw-preset-preview{padding:0}
        .claw-theme .bo-recent-art .cm-saved-preview{background:transparent!important;border:0;border-radius:0;height:72px}
        .claw-theme .bo-recent-card .bo-recent-load{position:static!important;appearance:none;display:flex!important;align-items:center;justify-content:space-between;gap:4px;width:100%!important;min-width:0!important;min-height:44px!important;text-align:left!important;padding:8px!important;margin:0!important;box-shadow:none!important;border:0!important;border-top:1px solid var(--line)!important;border-radius:0!important;font-size:12px!important;font-weight:600!important;color:var(--ink)!important;background:var(--raised)!important}
        /* Stretch the single native button across the decorative preview
           without painting a native button background over the artwork. */
        .claw-theme .bo-recent-load::before{content:"";position:absolute;inset:0;background:transparent!important;border:0!important;box-shadow:none!important;pointer-events:auto}
        .claw-theme .bo-recent-load span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .claw-theme .bo-recent-load svg{color:var(--muted);flex:none}
        .claw-theme .bo-recent-card:focus-within{border-color:var(--focus)}
        .claw-theme .bo-recent-card .bo-recent-load.gpfocus{outline:2px solid var(--focus)!important;outline-offset:-2px!important}
        .claw-theme .bo-empty{color:var(--muted);font-size:12px;padding:4px 0}
        .claw-theme .bo-library-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
        .claw-theme .bo-library-heading strong{font-size:18px;letter-spacing:-.035em;font-weight:600}
        .claw-theme .bo-library-heading small{font-size:12px;color:var(--muted)}
        .claw-theme .bo-library .loaded-style-status{margin:8px 0;padding:8px;background:var(--raised);border:1px solid var(--line);border-radius:6px;color:var(--muted)}
        .claw-theme .bo-library .claw-preset-heading-name{font-weight:600}
        .claw-theme .bo-library .claw-preset-heading-status{color:var(--muted)}
        .claw-theme .bo-library .claw-preset-actions button{background:var(--control)!important;border:1px solid var(--line)!important;border-radius:6px!important;color:var(--ink)!important}
        .claw-theme .bo-library .claw-preset-actions:not(.claw-preset-secondary) button{background:var(--accent)!important;border-color:transparent!important;color:white!important}
        .claw-theme .bo-library .claw-preset-actions button[aria-pressed=true]{border:1px solid var(--focus)!important}

        .claw-theme .bo-renderer-header>button{padding:4px!important}
        .claw-theme .bo-renderer-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:8px}
        .claw-theme .bo-renderer-options button{min-height:44px!important;margin:0!important;min-width:0!important;white-space:normal!important;font-size:13px!important;border:1px solid var(--line)!important}
        .claw-theme .bo-runtime{display:block;color:var(--muted);font-size:12px;line-height:1.45}
        .claw-theme .bo-content .claw-accordion-header button{min-height:48px!important}
        .claw-theme .bo-content .claw-accordion-header strong{flex-shrink:0;white-space:nowrap}
        .claw-theme .bo-content .claw-accordion-header small{min-width:0;overflow-wrap:anywhere;line-height:1.3}
        .claw-theme .bo-content .cm-actions button{min-height:44px!important}
        @media(prefers-reduced-motion:reduce){.claw-theme .bo-content *, .claw-theme .bo-tabs *{transition:none!important}}

      `}</style>
      <Focusable flow-children="row" className="bo-tabs" aria-label="Plugin pages">
        {tabs.map(([id,label])=><DialogButton key={id} className="bo-tab" aria-pressed={tab===id}
          onClick={()=>selectTab(id)}>{label}</DialogButton>)}
      </Focusable>
      {!ready && <PanelSection title="Connection recovery">
        <PanelSectionRow>
          <Field label={connecting?"Connecting to Python backend…":"Backend not connected"}
            description={connectionError||"Checking the Decky backend after installation."}/>
        </PanelSectionRow>
        <PanelSectionRow><ButtonItem layout="below" disabled={connecting}
          onClick={()=>{void refresh();}}>
          {connecting?"Connecting…":"Retry backend connection"}
        </ButtonItem></PanelSectionRow>
        <PanelSectionRow><Field label="If retry fails"
          description="Restart Decky Loader from Decky Settings. Do not delete saved BetterOverlay settings (legacy Claw Metrics folder)."/>
        </PanelSectionRow>
      </PanelSection>}
      {vm.status.startsWith("Save failed")&&<div role="alert" style={{padding:"8px 12px"}}>{vm.status}</div>}
      <Focusable flow-children="column" className="bo-content" data-qam-tab={tab}>
        {tab==="overlay"&&<>
          <OverlayCard vm={vm}/>
          <ModularEditor vm={vm}/>
          <RecentOverlays vm={vm} recent={recent}/>
          <div className="bo-section">
            <PositionCard vm={vm}/>
            <RendererCard vm={vm}/>
          </div>
        </>}
        {tab==="library"&&<MyOverlays vm={vm}/>}
        {tab==="setup"&&<>
          <div className="bo-library-heading"><strong>Setup</strong></div>
          <ActivationCard vm={vm}/>
          <AdvancedCard vm={vm}/>
        </>}
      </Focusable>
    </Focusable>
  );
}

export default definePlugin(() => {
  const disposeRestartConfirmation=installRestartConfirmation();
  let advancedRegistered=false;
  try{routerHook.addGlobalComponent('ClawMetricsAdvanced',AdvancedOverlay);advancedRegistered=true}catch{}
  let editorRouteRegistered=false;
  try{routerHook.addRoute(EDITOR_PATH,EditorPage,{exact:true});editorRouteRegistered=true;setEditorRouteAvailable(true)}
  catch(error){setEditorRouteAvailable(false);traceEditor('ui_error','Route registration: '+String(error))}
  let stopped = false;
  let pending = false;
  const report = async () => {
    if (stopped || pending) return;
    const key = readActivePdcProfileKey();
    if (key === undefined) return;
    pending = true;
    try {
      await Promise.allSettled([setTdpGameContext(key), reportCurrentFramegenGame()]);
    }
    catch { /* Hardware probing continues even if Decky RPC is unavailable. */ }
    finally { pending = false; }
  };
  void report();
  const timer = setInterval(() => { void report(); }, 3000);
  return {
    name: "Claw Metrics",
    titleView: <BetterOverlayTitle/>,
    content: <UiBoundary><Content /></UiBoundary>,
    icon: <BetterOverlayIcon/>,
    onDismount() { disposeRestartConfirmation(); if(advancedRegistered)routerHook.removeGlobalComponent("ClawMetricsAdvanced"); stopped = true; clearInterval(timer); disposeEditorPage(); setEditorRouteAvailable(false); if(editorRouteRegistered)routerHook.removeRoute(EDITOR_PATH); },
  };
});


