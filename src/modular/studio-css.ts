export const studioCSS=`
.cm-studio{
 --unit:clamp(14px,min(1.38vw,2.2dvh),26px);
 width:100%;height:calc(100dvh - 80px);box-sizing:border-box;overflow:hidden;
 display:flex;flex-direction:column;text-align:left;font-size:var(--unit);font-weight:500;line-height:1.3
}
.cm-studio *{box-sizing:border-box;min-width:0}
.cm-studio button{
 font:inherit!important;color:var(--ink)!important;display:flex!important;align-items:center;
 justify-content:center;gap:.55em;padding:.35em .8em!important;margin:0!important;
 min-height:2.2em!important;min-width:0!important;width:auto!important;
 line-height:1.2!important;white-space:normal!important;background:var(--raised)!important;
 border:1px solid #34353a!important;border-radius:6px!important;box-shadow:none!important;
}
.cm-studio button:after,.cm-studio button:before{display:none!important}
.cm-studio button svg{flex-shrink:0;stroke-width:2.2}
.cm-studio button:disabled{opacity:.5}
.cm-studio button:is(:focus-visible,.gpfocus,[class*="gpfocus"]){outline:2px solid var(--focus)!important;outline-offset:-2px!important}
.cm-studio .cm-fill{flex:1}
.cm-top,.cm-footer,.cm-preview-head,.cm-preview-foot,.cm-main{display:flex;align-items:center;gap:.75em}
.cm-top,.cm-footer{padding:.52em 1em;border-bottom:1px solid var(--line);flex:none}
.cm-top>strong{font-size:1.32em;letter-spacing:-.03em;flex:none}
.cm-studio .cm-top button:first-child{background:transparent!important;border:0!important;padding:.3em!important;font-size:1.14em!important;min-height:1.8em!important}
.cm-title{font-size:1.16em;font-weight:500;color:#c2c3ca;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
.cm-title:before{content:'/';margin-right:.6em;color:var(--muted)}
.cm-dirty{display:block;width:.55em;height:.55em;border-radius:50%;background:#e8ac3f;flex:none}
.cm-main{container-type:size;min-height:0;flex:1;align-items:stretch;gap:0}
.cm-scroll{position:relative;flex:0 0 32%;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#45464c transparent;border-right:1px solid var(--line);background:var(--surface);padding:0 .6em}
.cm-side,.cm-right,.cm-fields,.cm-studio .claw-builder-save-style{display:flex;flex-direction:column}
.cm-right{flex:1;padding:0 .76em}
.cm-card{border-bottom:1px solid var(--line);flex:none;padding:2px 0}
.cm-studio .cm-heading{
 justify-content:flex-start!important;width:100%!important;text-align:left!important;
 border:0!important;background:transparent!important;
 min-height:clamp(44px,10.4cqh,99px)!important;padding:.3em .44em!important;gap:.5em
}
.cm-heading strong{font-size:1.05em;letter-spacing:-.02em;font-weight:600;flex:none}
.cm-studio small{color:var(--muted);font-size:.87em;line-height:1.3;font-weight:500}
.cm-heading small{margin-left:auto;text-align:right;font-variant-numeric:tabular-nums}
.cm-list{padding-bottom:.35em}
.cm-row{display:flex;align-items:center;border-radius:6px;max-width:100%;font-size:.96em}
.cm-row:is(:focus-within,:has(.gpfocus),[data-moving=true]){background:var(--control);box-shadow:inset 0 0 0 2px var(--focus)}
.cm-studio .cm-row button,.cm-studio .cm-preview-foot button,.cm-studio .cm-footer button:not(.cm-save,.cm-apply){background:transparent!important;border:none!important;padding:.15em .5em!important}
.cm-studio .cm-row button{min-height:clamp(36px,7.9cqh,84px)!important;min-width:2.3em!important}
.cm-studio .cm-row button:first-child{color:var(--muted)!important}
.cm-studio .cm-row button svg{font-size:1.2em}
.cm-studio .cm-row .cm-name{flex:1;justify-content:flex-start!important;gap:.9em;font-weight:600!important;padding-left:.3em!important;outline:none!important}
.cm-name span,.cm-heading{overflow:hidden;text-overflow:ellipsis;overflow-wrap:anywhere}
.cm-name span{white-space:nowrap}
.cm-row[data-muted="true"] .cm-name{opacity:.5}
.cm-studio .cm-row button[aria-pressed=true]{background:var(--accent)!important}
.cm-studio .cm-row button:last-child:is(:focus-visible,.gpfocus){outline:none!important}
.cm-studio .cm-row button:is(:hover,:focus-visible,.gpfocus):not(.cm-name){background:#373945!important}
.cm-preview-head,.cm-preview-foot{padding:.45em 0;gap:.65em;flex:none}
.cm-preview-head strong{font-size:1.15em;font-weight:600}
.cm-preview-head output{width:3.3em;text-align:center;font-variant-numeric:tabular-nums}
.cm-studio .cm-preview-head button{padding:.25em .52em!important}
.cm-studio .cm-scene{margin-right:.8em!important;min-width:8em!important;justify-content:space-between}
.cm-preview{position:relative;border-radius:5px;overflow:hidden;flex:1;min-height:0;background-size:cover;background-position:center;background-color:#131416}
.cm-preview[data-scene="Light"]{background:#e6e7ea}
.cm-preview[data-scene="Grid"]{background:repeating-conic-gradient(#28292c 0 25%,#3a3b3e 0 50%) 0 0/24px 24px}
.cm-studio .claw-builder-stage{height:100%;width:100%;overflow:auto;overscroll-behavior:contain;touch-action:pan-x pan-y;scrollbar-width:thin;scrollbar-color:#74767c transparent}
.cm-studio .claw-builder-screen{position:relative}
.cm-preview[data-free-root="true"]{background:#101113}
.cm-preview[data-free-root="true"] .claw-builder-screen{margin-inline:auto}
.cm-preview[data-free-root="true"] .claw-builder-game-screen{background-image:var(--cm-game-bg);background-color:#16171a;background-position:center;background-size:cover;outline:1px solid #6d7988}
.cm-preview[data-free-root="true"][data-scene="Light"] .claw-builder-game-screen{background:#e6e7ea}
.cm-preview[data-free-root="true"][data-scene="Grid"] .claw-builder-game-screen{background:repeating-conic-gradient(#28292c 0 25%,#3a3b3e 0 50%) 0 0/24px 24px}
.cm-studio .modular-hud{width:max-content}.cm-studio .hud-node{white-space:nowrap;cursor:pointer}
.cm-studio .hud-group-node[data-free="true"] > .hud-node{touch-action:none;cursor:grab}
.cm-guide{position:absolute;pointer-events:none;background:#80d2ff;z-index:5}
.cm-guide-x{top:0;bottom:0;width:1px}.cm-guide-y{left:0;right:0;height:1px}
.cm-free-coords{font-size:.8em;color:#a6c8dc}
.cm-preview-foot{font-size:.94em}
.cm-preview-foot button:last-child{margin-left:auto!important}
.cm-footer{border-top:1px solid var(--line);border-bottom:0;padding:.6em 1em;gap:1em}
.cm-footer>span,.cm-footer button{display:flex;align-items:center;gap:.52em}
.cm-footer b{border-radius:50%;display:grid;place-items:center;background:var(--ink);color:var(--bg);font-weight:700;width:1.42em;height:1.42em}
.cm-studio .cm-save{margin-left:auto!important}
.cm-studio .cm-save,.cm-studio .cm-apply{padding:.62em 1.12em!important;font-weight:600!important}
.cm-studio .cm-apply{background:var(--accent)!important;color:white!important;border-color:transparent!important}
.cm-studio .cm-apply:is(:focus-visible,.gpfocus){outline-color:white!important}
.cm-fields{padding:.6em .35em;font-size:clamp(14px,1.22vw,22px);gap:.6em}
.cm-studio .cm-fields button{width:100%!important;min-height:38px!important;overflow-wrap:anywhere}
.cm-studio .cm-fields .cm-row button{width:auto!important}
.cm-studio .claw-builder-tools{display:flex;gap:.4em;margin:.2em 0}
.cm-studio .claw-builder-tools>*{flex:1}
.cm-studio .claw-builder-fields,.cm-studio .claw-builder-save-style{display:flex;flex-direction:column;gap:.5em}
.cm-studio .claw-slider-heading,.cm-studio .web-field{display:flex;justify-content:space-between;align-items:center;gap:.5em}
.cm-studio input:not([type=checkbox],[type=range]),.cm-studio select{background:var(--control);color:var(--ink);border:1px solid var(--line);border-radius:4px;padding:.35em;font:inherit}
.cm-studio input,.cm-studio select{max-width:100%;accent-color:var(--accent)}
.cm-studio input[type=range]{width:100%}
.cm-studio .claw-slider-number{color:#bac1ff;font-variant-numeric:tabular-nums}
.cm-studio [role=alert]{padding:.4em;color:#ff9797}
.cm-dot{width:1em;height:1em;border-radius:4px;border:1px solid #ffffff70}
@media(hover:hover){.cm-studio button:enabled:hover:not(.cm-apply){background:var(--control)!important}}
@media(max-height:740px){.cm-top,.cm-footer,.cm-preview-head,.cm-preview-foot{padding-block:.32em}}
@media(max-width:980px){.cm-studio{--unit:14px}.cm-scroll{flex-basis:37%}.cm-top,.cm-footer{gap:6px}.cm-preview-head small{display:none}.cm-title{font-size:1em}.cm-studio .cm-footer button{padding-inline:.35em!important}}

/* Transform chrome lives in editor pixels, not in the saved HUD or zoom. */
.cm-resize-selection{position:absolute;z-index:6;pointer-events:none;outline:1px solid #aeb8ff;outline-offset:0}
.cm-resize-handle{position:absolute;width:32px;height:32px;pointer-events:auto;touch-action:none;transform:translate(-50%,-50%);display:grid;place-items:center}
.cm-resize-handle:after{content:'';display:block;width:9px;height:9px;background:#d6dcff;border:1px solid #111424;border-radius:2px;box-shadow:0 0 0 1px #929dff}
.cm-resize-nw{left:min(0px,calc(50% - 34px));top:min(0px,calc(50% - 34px));cursor:nwse-resize}
.cm-resize-ne{left:max(100%,calc(50% + 34px));top:min(0px,calc(50% - 34px));cursor:nesw-resize}
.cm-resize-sw{left:min(0px,calc(50% - 34px));top:max(100%,calc(50% + 34px));cursor:nesw-resize}
.cm-resize-se{left:max(100%,calc(50% + 34px));top:max(100%,calc(50% + 34px));cursor:nwse-resize}
.cm-resize-n{left:50%;top:min(0px,calc(50% - 34px));cursor:ns-resize}
.cm-resize-s{left:50%;top:max(100%,calc(50% + 34px));cursor:ns-resize}
.cm-resize-w{left:min(0px,calc(50% - 34px));top:50%;cursor:ew-resize}
.cm-resize-e{left:max(100%,calc(50% + 34px));top:50%;cursor:ew-resize}
.cm-resize-size{position:absolute;top:calc(100% + 24px);left:0;padding:2px 6px;border-radius:3px;background:#171c31;color:#f0f3ff;font:600 11px/1.4 sans-serif;white-space:nowrap;pointer-events:none}
.cm-transform{display:flex;flex-direction:column;gap:.55em}
.cm-transform input{width:7em}

.cm-icon-heading{margin-top:.65em;font-size:1.04em;font-weight:650}
.cm-icon-grid{display:flex;flex-direction:column;gap:.35em}
.cm-icon-grid-row{display:flex;gap:.35em}
.cm-studio .cm-icon-grid-row button{flex:1;min-width:0!important;min-height:4.7em!important;flex-direction:column;gap:.26em;padding:.35em .15em!important;font-size:.81em!important;line-height:1.16!important}
.cm-icon-grid-row span{text-align:center}
.cm-studio .cm-icon-grid-row button [data-metric-icon],.cm-studio .cm-row [data-metric-icon]{stroke-width:1.7}
`;
