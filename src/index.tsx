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

// Approved BetterOverlay 03C vector logo: preserve the supplied path geometry and mint brand accent.
function BetterOverlayIcon(){return <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 400 300" aria-hidden="true"><path d="M0 218 88 0H368L351 42H117L46 218Z" fill="#59F6DF"/><path d="M47 300 140 69H352L400 117 333 183 378 228 306 300ZM173 160H290L325 117H190ZM138 252H265L303 207H156Z" fill="#FFFFFF" fillRule="evenodd"/></svg>;}
function BetterOverlayWordmark(){return <svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 2000 300" role="img" aria-label="BetterOverlay" style={{display:"block",maxWidth:210,height:"auto"}}><path d="M0 218 88 0H368L351 42H117L46 218Z" fill="#59F6DF"/><path d="M47 300 140 69H352L400 117 333 183 378 228 306 300ZM173 160H290L325 117H190ZM138 252H265L303 207H156Z" fill="#FFFFFF" fillRule="evenodd"/><path d="M 498.008,215 V 52.6 h 66.584 q 16.936,0 28.536,5.336 11.6,5.336 17.4,14.848 6.032,9.28 6.032,21.576 0,12.296 -5.336,20.648 -5.336,8.352 -14.152,12.992 -8.584,4.408 -19.024,5.104 l 3.712,-2.552 q 11.136,0.464 19.72,6.032 8.816,5.336 13.688,14.384 5.104,9.048 5.104,19.72 0,12.992 -6.264,22.968 -6.264,9.976 -18.096,15.776 -11.832,5.568 -29,5.568 z m 31.32,-25.52 h 32.48 q 12.76,0 19.72,-5.8 6.96,-5.8 6.96,-16.704 0,-10.904 -7.192,-16.936 -7.192,-6.264 -19.952,-6.264 h -32.016 z m 0,-69.136 h 30.16 q 12.296,0 18.56,-5.568 6.496,-5.568 6.496,-15.776 0,-9.976 -6.496,-15.544 -6.264,-5.8 -18.792,-5.8 h -29.928 z m 166.14411,97.44 q -17.632,0 -31.32,-7.424 -13.456,-7.656 -21.112,-21.112 -7.424,-13.688 -7.424,-31.552 0,-18.328 7.424,-32.248 7.656,-14.152 21.112,-22.04 13.456,-8.12 31.32,-8.12 17.4,0 30.392,7.656 12.992,7.656 20.184,20.648 7.192,12.992 7.192,29.464 0,2.32 0,5.336 0,2.784 -0.464,5.8 h -94.888 v -19.024 h 63.8 q -0.696,-11.368 -8.12,-17.864 -7.192,-6.496 -18.096,-6.496 -7.888,0 -14.616,3.712 -6.728,3.48 -10.672,10.904 -3.712,7.424 -3.712,18.792 v 6.728 q 0,9.512 3.48,16.704 3.712,6.96 10.208,10.904 6.496,3.712 15.08,3.712 8.584,0 14.152,-3.712 5.8,-3.712 8.584,-9.512 h 32.016 q -3.248,10.904 -10.904,19.72 -7.656,8.816 -18.792,13.92 -11.136,5.104 -24.824,5.104 z M 824.03197,215 q -12.296,0 -21.576,-3.712 -9.048,-3.944 -14.152,-12.76 -5.104,-9.048 -5.104,-24.592 v -49.648 h -19.952 V 98.072 h 19.952 l 3.48,-31.784 h 27.84 v 31.784 h 30.856 v 26.216 h -30.856 V 174.4 q 0,7.888 3.48,10.904 3.48,3.016 11.832,3.016 h 15.312 V 215 Z m 94.45611,0 q -12.296,0 -21.576,-3.712 -9.048,-3.944 -14.152,-12.76 -5.104,-9.048 -5.104,-24.592 v -49.648 h -19.952 V 98.072 h 19.952 l 3.48,-31.784 h 27.84 v 31.784 h 30.856 v 26.216 h -30.856 V 174.4 q 0,7.888 3.48,10.904 3.48,3.016 11.832,3.016 h 15.312 V 215 Z m 94.92002,2.784 q -17.63201,0 -31.32001,-7.424 -13.456,-7.656 -21.112,-21.112 -7.424,-13.688 -7.424,-31.552 0,-18.328 7.424,-32.248 7.656,-14.152 21.112,-22.04 13.456,-8.12 31.32001,-8.12 17.4,0 30.392,7.656 12.992,7.656 20.184,20.648 7.192,12.992 7.192,29.464 0,2.32 0,5.336 0,2.784 -0.464,5.8 h -94.88801 v -19.024 h 63.80001 q -0.696,-11.368 -8.12,-17.864 -7.192,-6.496 -18.096,-6.496 -7.888,0 -14.61601,3.712 -6.728,3.48 -10.672,10.904 -3.712,7.424 -3.712,18.792 v 6.728 q 0,9.512 3.48,16.704 3.712,6.96 10.208,10.904 6.49601,3.712 15.08001,3.712 8.584,0 14.152,-3.712 5.8,-3.712 8.584,-9.512 h 32.016 q -3.248,10.904 -10.904,19.72 -7.656,8.816 -18.792,13.92 -11.136,5.104 -24.824,5.104 z M 1090.928,215 V 98.072 h 27.84 l 3.016,21.576 v 0 q 4.176,-7.656 10.44,-12.992 6.496,-5.336 14.616,-8.352 8.352,-3.016 18.328,-3.016 v 33.176 h -10.672 q -6.96,0 -12.992,1.624 -5.8,1.624 -10.208,5.336 -4.408,3.48 -6.728,9.744 -2.32,6.264 -2.32,15.776 V 215 Z m 164.52,2.784 q -23.664,0 -41.76,-10.672 -18.096,-10.672 -28.304,-29.464 -10.208,-19.024 -10.208,-43.848 0,-24.824 10.208,-43.616 10.208,-19.024 28.304,-29.696 18.096,-10.672 41.76,-10.672 23.896,0 41.992,10.672 18.096,10.672 28.072,29.696 10.208,18.792 10.208,43.616 0,24.824 -10.208,43.848 -9.976,18.792 -28.072,29.464 -18.096,10.672 -41.992,10.672 z m 0,-28.072 q 14.848,0 25.52,-6.728 10.904,-6.96 16.936,-19.488 6.032,-12.528 6.032,-29.696 0,-17.4 -6.032,-29.696 -6.032,-12.528 -16.936,-19.256 -10.672,-6.728 -25.52,-6.728 -14.616,0 -25.52,6.728 -10.904,6.728 -16.936,19.256 -6.032,12.296 -6.032,29.696 0,17.168 6.032,29.696 6.032,12.528 16.936,19.488 10.904,6.728 25.52,6.728 z M 1387.0241,215 1344.1041,98.072 h 32.944 l 29,87.464 v 0 l 29,-87.464 h 32.712 L 1425.0721,215 Z m 144.568,2.784 q -17.632,0 -31.32,-7.424 -13.456,-7.656 -21.112,-21.112 -7.424,-13.688 -7.424,-31.552 0,-18.328 7.424,-32.248 7.656,-14.152 21.112,-22.04 13.456,-8.12 31.32,-8.12 17.4,0 30.392,7.656 12.992,7.656 20.184,20.648 7.192,12.992 7.192,29.464 0,2.32 0,5.336 0,2.784 -0.464,5.8 h -94.888 v -19.024 h 63.8 q -0.696,-11.368 -8.12,-17.864 -7.192,-6.496 -18.096,-6.496 -7.888,0 -14.616,3.712 -6.728,3.48 -10.672,10.904 -3.712,7.424 -3.712,18.792 v 6.728 q 0,9.512 3.48,16.704 3.712,6.96 10.208,10.904 6.496,3.712 15.08,3.712 8.584,0 14.152,-3.712 5.8,-3.712 8.584,-9.512 h 32.016 q -3.248,10.904 -10.904,19.72 -7.656,8.816 -18.792,13.92 -11.136,5.104 -24.824,5.104 z M 1609.1119,215 V 98.072 h 27.84 l 3.016,21.576 v 0 q 4.176,-7.656 10.44,-12.992 6.496,-5.336 14.616,-8.352 8.352,-3.016 18.328,-3.016 v 33.176 h -10.672 q -6.96,0 -12.992,1.624 -5.8,1.624 -10.208,5.336 -4.408,3.48 -6.728,9.744 -2.32,6.264 -2.32,15.776 V 215 Z M 1698,215 V 47.96 h 31.32 V 215 Z m 95.3841,2.784 q -14.616,0 -24.128,-4.64 -9.512,-4.872 -14.152,-12.76 -4.408,-8.12 -4.408,-17.864 0,-10.672 5.336,-18.792 5.568,-8.12 16.472,-12.76 11.136,-4.64 27.84,-4.64 h 29 q 0,-8.584 -2.32,-14.152 -2.32,-5.8 -7.192,-8.584 -4.872,-2.784 -12.992,-2.784 -8.816,0 -15.08,3.944 -6.032,3.712 -7.424,11.6 h -30.392 q 1.16,-12.528 8.12,-21.576 7.192,-9.28 18.792,-14.384 11.832,-5.104 26.216,-5.104 16.472,0 28.536,5.568 12.064,5.568 18.56,16.008 6.496,10.44 6.496,25.752 V 215 h -26.448 l -3.48,-17.864 v 0 q -2.552,4.64 -6.032,8.352 -3.48,3.712 -8.12,6.496 -4.64,2.784 -10.44,4.176 -5.8,1.624 -12.76,1.624 z m 7.424,-24.128 q 6.032,0 10.672,-2.088 4.872,-2.32 8.352,-6.032 3.48,-3.944 5.336,-8.816 2.088,-5.104 2.784,-10.904 v -0.232 h -23.896 q -7.192,0 -11.832,1.856 -4.408,1.624 -6.496,4.872 -2.088,3.248 -2.088,7.424 0,4.64 2.088,7.656 2.088,3.016 6.032,4.64 3.944,1.624 9.048,1.624 z m 93.7601,72.384 28.304,-64.032 h -6.96 l -46.864,-103.936 h 34.104 l 33.408,75.4 v 0 l 30.16,-75.4 h 33.176 l -72.152,167.968 z" fill="#ffffff"/></svg>;}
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
  <span style={{flex:1,minWidth:0,display:"flex",alignItems:"center"}}><BetterOverlayWordmark/></span>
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
    name: "BetterOverlay",
    titleView: <BetterOverlayTitle/>,
    content: <UiBoundary><Content /></UiBoundary>,
    icon: <BetterOverlayIcon/>,
    onDismount() { disposeRestartConfirmation(); if(advancedRegistered)routerHook.removeGlobalComponent("ClawMetricsAdvanced"); stopped = true; clearInterval(timer); disposeEditorPage(); setEditorRouteAvailable(false); if(editorRouteRegistered)routerHook.removeRoute(EDITOR_PATH); },
  };
});


