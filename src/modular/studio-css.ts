export const studioCSS=`
.cm-studio{
 --studio-inset:clamp(8px,1.3vw,20px);--studio-gap:12px;--studio-hit:clamp(36px,calc(24px + 1.4vw),44px);--studio-primary-hit:44px;
 --studio-border:rgba(255,255,255,.09);--studio-duration:140ms;
 --studio-warning:#d7a642;--studio-danger:#eb5757;--studio-canvas-light:#e6e7ea;--studio-grid-dark:#28292c;--studio-grid-light:#3a3b3e;
 width:100%;height:calc(100dvh - 40px);box-sizing:border-box;overflow:hidden;
 display:flex;flex-direction:column;text-align:left;font-size:clamp(13px,calc(10px + .35vw),15px);font-weight:400;line-height:1.35;
 font-variant-numeric:tabular-nums;letter-spacing:-.011em
}
.cm-studio *{box-sizing:border-box;min-width:0}
.cm-studio button{
 font:inherit!important;color:var(--ink)!important;display:flex!important;align-items:center;
 justify-content:center;gap:8px;padding:4px 8px!important;margin:0!important;
 min-height:var(--studio-hit)!important;min-width:0!important;width:auto!important;
 line-height:1.25!important;white-space:normal!important;background:var(--control)!important;
 border:1px solid var(--studio-border)!important;border-radius:6px!important;box-shadow:none!important;
 transition:background-color var(--studio-duration),border-color var(--studio-duration),opacity var(--studio-duration)
}
.cm-studio button:after,.cm-studio button:before{display:none!important}
.cm-studio button svg{flex-shrink:0;stroke-width:1.7;width:18px;height:18px}
.cm-studio button:disabled{opacity:.5}
.cm-studio button:is(:focus-visible,.gpfocus,[class*="gpfocus"]){outline:2px solid var(--focus)!important;outline-offset:-2px!important}
.cm-studio .cm-fill{flex:1}
.cm-top,.cm-footer,.cm-preview-head,.cm-preview-foot,.cm-main{display:flex;align-items:center;gap:8px}
.cm-top,.cm-footer{padding:4px var(--studio-inset);border-bottom:1px solid var(--studio-border);background:var(--surface);flex:none}
.cm-top>strong{font-size:18px;letter-spacing:-.045em;flex:none;font-weight:700}
.cm-studio .cm-top button:first-child{width:var(--studio-hit)!important;padding:8px!important;background:transparent!important}
.cm-title{font-size:14px;color:var(--muted);text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
.cm-title:before{content:'/';margin:0 12px 0 4px;color:var(--muted)}
.cm-dirty{display:block;width:8px;height:8px;border-radius:50%;background:var(--studio-warning);flex:none}
.cm-main{min-height:0;flex:1;align-items:stretch;gap:var(--studio-gap);padding:8px var(--studio-inset)}
.cm-sidebar,.cm-right{min-height:0;display:flex;flex-direction:column;border:1px solid var(--studio-border);border-radius:8px;background:var(--surface);overflow:hidden}
.cm-sidebar{flex:0 0 clamp(300px,36%,520px);min-width:0}
.cm-tabs{flex:none;padding:4px 8px 0;display:flex;align-items:stretch;gap:4px;border-bottom:1px solid var(--studio-border)}
.cm-studio .cm-tabs .cm-tab{flex:1;min-width:0!important;padding:8px 4px!important;min-height:var(--studio-hit)!important;border:0!important;border-radius:4px 4px 0 0!important;background:transparent!important;color:var(--muted)!important;border-bottom:2px solid transparent!important}
.cm-studio .cm-tabs .cm-tab[aria-pressed=true]{background:var(--raised)!important;color:var(--ink)!important;border-bottom-color:var(--accent)!important;font-weight:700!important}
.cm-fixed-head{flex:none;padding:4px 12px 0;display:flex;flex-direction:column;background:var(--surface)}
.cm-fixed-head .cm-segment{margin-bottom:4px}
.cm-scroll{position:relative;flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--muted) transparent;padding:4px 12px}
.cm-side,.cm-fields,.cm-studio .claw-builder-save-style{display:flex;flex-direction:column}
.cm-right{flex:1;padding:0}
.cm-section-head{padding:4px 0;min-height:32px;display:flex;align-items:center;gap:8px;flex:none}
.cm-section-head>strong,.cm-section-head div>strong{font-size:15px;letter-spacing:-.02em;font-weight:700}
.cm-section-head>small{margin-left:auto}
.cm-section-head div>small{display:block}
.cm-studio .cm-back{width:44px!important;padding:8px!important;background:transparent!important}
.cm-studio .cm-heading{
 justify-content:flex-start!important;width:100%!important;text-align:left!important;
 border:0!important;background:transparent!important;
 min-height:var(--studio-hit)!important;padding:4px 0!important;font-weight:700!important
}
.cm-studio small{color:var(--muted);font-size:12px;line-height:1.5;font-weight:400}
.cm-segment{display:flex;gap:4px;background:var(--bg);border:1px solid var(--studio-border);border-radius:6px;padding:2px;margin:4px 0 4px;flex:none}
.cm-studio .cm-segment button{flex:1;min-height:var(--studio-hit)!important;font-size:13px!important;padding:4px!important;border:1px solid transparent!important;background:transparent!important;color:var(--muted)!important}
.cm-studio .cm-segment button[aria-pressed=true]{background:var(--control)!important;color:var(--ink)!important;border-color:var(--studio-border)!important;font-weight:700!important}
.cm-list{padding-bottom:8px}
.cm-row,.cm-root-row{display:flex;align-items:center;min-height:var(--studio-hit);max-width:100%;border-bottom:1px solid var(--studio-border);gap:0;position:relative}
.cm-row[data-kind=group]{background:color-mix(in srgb,var(--accent) 16%,var(--surface));border-radius:4px;margin-block:2px}
.cm-studio .cm-child-count{flex:none;padding-inline:4px;font-size:11px;white-space:nowrap}
.cm-row[data-kind=group] [data-group-icon],.cm-root-row [data-group-icon]{color:var(--focus)}
.cm-layer-children{position:relative}
.cm-layer-children:before{content:'';position:absolute;inset-block:0;left:4px;width:1px;background:color-mix(in srgb,var(--focus) 42%,var(--line));pointer-events:none;z-index:1}
.cm-layer-children .cm-layer-children:before{left:12px}
.cm-layer-children .cm-layer-children .cm-layer-children:before{left:20px}
.cm-layer-children .cm-layer-children .cm-layer-children .cm-layer-children:before{left:28px}
.cm-layer-move{display:flex;flex-direction:column;padding:4px 8px;gap:4px;background:var(--raised);border:1px solid var(--studio-border);border-radius:4px}
.cm-layer-move-head{display:flex;align-items:center;gap:4px;justify-content:space-between}
.cm-row:is(:focus-within,:has(.gpfocus),[data-moving=true]){background:var(--raised);outline:1px solid var(--accent);outline-offset:-1px;border-radius:6px}
.cm-row[data-selected=true]{background:var(--raised)}
.cm-studio .cm-row button,.cm-studio .cm-root-row button,.cm-studio .cm-preview-foot button,.cm-studio .cm-footer button:not(.cm-save,.cm-apply){background:transparent!important;border:1px solid transparent!important;padding:4px 8px!important}
.cm-studio .cm-row button:not(.cm-name){min-height:var(--studio-hit)!important;min-width:var(--studio-hit)!important;width:var(--studio-hit)!important;flex:none;padding:8px!important;color:var(--muted)!important}
.cm-studio .cm-root-row .cm-name,.cm-studio .cm-row .cm-name{flex:1;justify-content:flex-start!important;gap:8px;font-weight:400!important;padding-left:4px!important}
.cm-studio .cm-root-row .cm-name{font-weight:700!important}
.cm-studio .cm-row[data-kind=group] .cm-name{font-weight:600!important}
.cm-row[data-selected=true] .cm-name{font-weight:700!important}
.cm-name span,.cm-heading{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cm-row[data-muted="true"] .cm-name{opacity:.65}
.cm-studio .cm-row button[aria-pressed=true]{background:var(--accent)!important;color:white!important}
.cm-panel-actions{flex:none;display:flex;gap:8px;padding:8px 12px;border-top:1px solid var(--studio-border)}
.cm-panel-actions button{flex:1}
.cm-studio .cm-primary{background:var(--accent)!important;color:white!important;font-weight:700!important}
.cm-preview-head,.cm-preview-foot{padding:8px 12px;gap:8px;flex:none;border-bottom:1px solid var(--studio-border)}
.cm-preview-head strong{font-size:16px;font-weight:700}
.cm-preview-head output{width:48px;text-align:center;font-weight:700}
.cm-studio .cm-preview-head button{padding:8px!important}
.cm-studio .cm-scene{justify-content:space-between}
.cm-preview{position:relative;overflow:hidden;flex:1;min-height:0;touch-action:none;background-size:cover;background-position:center;background-color:var(--raised);margin:8px}
.cm-preview[data-scene="Light"]{background:var(--studio-canvas-light)}
.cm-preview[data-scene="Grid"]{background:repeating-conic-gradient(var(--studio-grid-dark) 0 25%,var(--studio-grid-light) 0 50%) 0 0/24px 24px}
.cm-studio .claw-builder-stage{height:100%;width:100%;overflow:auto;overscroll-behavior:contain;touch-action:none;scrollbar-width:thin;scrollbar-color:var(--muted) transparent}
.cm-studio .claw-builder-screen{position:relative}
.cm-preview[data-free-root="true"]{background:var(--bg)}
.cm-preview[data-free-root="true"] .claw-builder-screen{margin-inline:auto}
.cm-preview[data-free-root="true"] .claw-builder-game-screen{background-image:var(--cm-game-bg);background-color:var(--raised);background-position:center;background-size:cover;outline:1px solid var(--muted)}
.cm-preview[data-free-root="true"][data-scene="Light"] .claw-builder-game-screen{background:var(--studio-canvas-light)}
.cm-preview[data-free-root="true"][data-scene="Grid"] .claw-builder-game-screen{background:repeating-conic-gradient(var(--studio-grid-dark) 0 25%,var(--studio-grid-light) 0 50%) 0 0/24px 24px}
.cm-studio .modular-hud{width:max-content}.cm-studio .hud-node{white-space:nowrap;cursor:pointer}
.cm-studio .hud-group-node[data-free="true"] > .hud-node{touch-action:none;cursor:pointer}
.cm-guide{position:absolute;pointer-events:none;background:var(--focus);z-index:5}
.cm-guide-x{top:0;bottom:0;width:1px}.cm-guide-y{left:0;right:0;height:1px}
.cm-free-coords{font-size:12px;color:var(--muted)}
.cm-preview-foot{border-bottom:0;border-top:1px solid var(--studio-border);font-size:14px}
.cm-preview-foot button:last-child{margin-left:auto!important}
.cm-footer{border-top:1px solid var(--studio-border);border-bottom:0;gap:8px}
.cm-footer>span,.cm-footer button{display:flex;align-items:center;gap:4px;white-space:nowrap}
.cm-footer b{border-radius:50%;display:grid;place-items:center;border:1px solid var(--muted);color:var(--ink);font-weight:700;flex:none;width:16px;height:16px;font-size:10px}
.cm-bumpers kbd{font:inherit;font-size:10px;color:var(--ink);padding:1px 3px;border:1px solid var(--muted);border-radius:4px}
.cm-studio .cm-save{margin-left:auto!important}
.cm-studio .cm-save,.cm-studio .cm-apply{padding:4px 12px!important;min-height:var(--studio-primary-hit)!important;font-weight:700!important}
.cm-studio .cm-apply{background:var(--accent)!important;color:white!important;border-color:transparent!important}
.cm-studio .cm-apply:is(:focus-visible,.gpfocus){outline-color:white!important}
.cm-label{text-transform:uppercase;letter-spacing:.06em}
.cm-anchor-layout{display:flex;flex-direction:column;align-items:stretch;gap:12px}
.cm-anchor-grid{display:flex;flex-direction:column;align-self:start;gap:4px;flex:none}
.cm-anchor-row{display:flex;gap:4px}
.cm-studio .cm-fields .cm-anchor-row button,.cm-anchor-empty{width:44px!important;min-width:44px!important;max-width:44px!important;height:44px;min-height:44px!important;flex:none;padding:0!important}
.cm-anchor-dot{width:8px;height:8px;border-radius:50%;background:var(--muted)}
.cm-studio .cm-anchor-row button[aria-pressed=true]{background:var(--accent)!important;border-color:var(--focus)!important}
.cm-anchor-row button[aria-pressed=true] .cm-anchor-dot{background:var(--ink)}
.cm-position-tools{flex:none;display:flex;flex-direction:column;gap:8px;min-width:0}
.cm-fields{padding:4px 0 8px;gap:4px;font-size:inherit}
.cm-graph-section{color:var(--ink)!important;font-size:13px!important;font-weight:650!important;margin-top:8px}
.cm-studio .cm-fields button{width:100%!important;min-height:var(--studio-hit)!important;overflow-wrap:anywhere}
.cm-saved-card{display:flex;flex-direction:column;gap:4px;padding:4px;background:var(--raised);border:1px solid var(--studio-border);border-radius:8px;overflow:hidden}
.cm-saved-card:is(:focus-within,:has(.gpfocus)){border-color:var(--focus)}
.cm-saved-card-header{position:relative;display:grid;min-width:0;height:44px;min-height:44px;max-height:44px;flex:none;overflow:hidden;isolation:isolate;border-radius:4px}
.cm-saved-card-header>*{max-width:100%;max-height:44px}
.cm-studio .cm-fields .cm-saved-card-select{width:100%!important;height:44px!important;min-height:44px!important;max-height:44px!important;justify-content:flex-start!important;text-align:left!important;padding:8px!important;overflow:hidden}
.cm-saved-card>.cm-saved-preview{width:100%;flex:none;isolation:isolate}
.cm-studio .cm-template-tabs button,.cm-studio .cm-fields .cm-template-blank{min-height:44px!important}
.cm-template-actions{display:flex;align-items:center;gap:8px;padding:4px 0}
.cm-template-actions small{flex:1}
.cm-studio .cm-template-actions button{min-height:44px!important;flex:none}
.cm-template-gallery{display:flex;flex-direction:column;gap:8px}
.cm-template-row{display:grid;grid-template-columns:repeat(1,minmax(0,1fr));gap:8px}
.cm-template-gallery[data-orientation=vertical] .cm-template-row{grid-template-columns:repeat(2,minmax(0,1fr))}
.cm-template-source{margin-top:8px;font-weight:600!important}
.cm-template-path,.cm-template-errors{overflow-wrap:anywhere}
.cm-saved-card-select span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.cm-saved-preview{height:128px;border-radius:4px;background:var(--bg);border:1px solid var(--studio-border);overflow:hidden;position:relative;display:grid;place-items:center;pointer-events:none}
.cm-saved-preview-stage{width:1280px;height:800px;position:absolute;left:0;top:0;transform-origin:top left;pointer-events:none}
.cm-studio .cm-fields .cm-row button{width:auto!important}
.cm-studio .claw-builder-tools{display:flex;gap:8px;margin:2px 0}
.cm-studio .claw-builder-tools>*{flex:1}
.cm-studio .claw-builder-fields,.cm-studio .claw-builder-save-style{display:flex;flex-direction:column;gap:4px}
.cm-studio .claw-slider-heading,.cm-studio .web-field{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:44px}
.cm-studio .claw-slider-heading{min-height:24px}
.cm-studio .claw-slider-control,.cm-studio .cm-fields>.web-field{padding-bottom:4px;border-bottom:1px solid var(--studio-border)}
.cm-studio input:not([type=checkbox],[type=range]),.cm-studio select{background:var(--control);color:var(--ink);border:1px solid var(--studio-border);border-radius:4px;padding:8px;font:inherit;min-height:44px}
.cm-studio input,.cm-studio select{max-width:100%;accent-color:var(--accent)}
.cm-studio input[type=range]{width:100%;min-height:24px}
.cm-studio .claw-slider-number{color:var(--ink);font-variant-numeric:tabular-nums}
.cm-studio [role=alert]{padding:4px 24px;color:var(--studio-danger)}
.cm-dot{width:20px;height:20px;border-radius:4px;border:1px solid var(--studio-border)}
@media(hover:hover){.cm-studio button:enabled:hover:not(.cm-apply,.cm-primary){background:var(--raised)!important}}
@media(prefers-reduced-motion:reduce){.cm-studio *{transition:none!important;scroll-behavior:auto!important}}
@media(max-height:740px){.cm-studio{--studio-inset:16px;--studio-gap:8px}.cm-main{padding-block:8px}.cm-top,.cm-footer,.cm-preview-head,.cm-preview-foot{padding-block:4px}.cm-panel-actions{padding:8px 12px}}
@media(max-width:980px){.cm-studio{--studio-inset:8px;--studio-gap:8px}.cm-sidebar{flex-basis:44%;min-width:0}.cm-top,.cm-footer{gap:4px}.cm-preview-head{padding-inline:8px;gap:4px}.cm-preview-head small{display:none}.cm-title{font-size:12px}.cm-studio .cm-footer button{padding-inline:4px!important}.cm-bumpers{display:none!important}.cm-scroll,.cm-fixed-head{padding-inline:8px}.cm-panel-actions{padding-inline:8px}.cm-tabs{padding-inline:4px}.cm-tabs svg{display:none}.cm-studio .cm-row button:not(.cm-name){width:var(--studio-hit)!important;min-width:var(--studio-hit)!important}.cm-studio .cm-row .cm-name{gap:4px}.cm-studio .cm-scene{font-size:12px!important}.cm-preview-head strong{font-size:14px}}
@media(max-width:800px){.cm-footer>span:not(.cm-bumpers){display:none}.cm-top>strong{font-size:16px}.cm-top button{font-size:12px!important}.cm-studio .cm-tab{font-size:13px!important}.cm-studio .cm-segment button{font-size:12px!important}}
/* Flat inspector rows, independent of Steam Quick Access Item heights. */
.cm-studio .cm-compact-wrap{width:100%;min-width:0}
.cm-studio .cm-compact-row{width:100%!important;min-height:var(--studio-hit)!important;display:flex!important;align-items:center;justify-content:space-between!important;gap:8px;padding:0 4px!important;border:0!important;border-radius:0!important;border-bottom:1px solid var(--studio-border)!important;background:transparent!important;box-shadow:none!important;text-align:left!important;font:inherit!important}
.cm-studio .cm-compact-row:is(:hover,:focus-visible,.gpfocus){background:var(--raised)!important}
.cm-compact-label{flex:1;min-width:0;overflow-wrap:anywhere;line-height:1.2}
.cm-compact-value{min-width:0;max-width:48%;color:var(--muted);display:flex;align-items:center;gap:4px;justify-content:flex-end;line-height:1.2;text-align:right;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.cm-compact-value [data-font-specimen]{font-size:15px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.cm-compact-value svg{width:14px!important;height:14px!important}
.cm-compact-check{width:24px;height:24px;border:1px solid var(--muted);display:grid;place-items:center;border-radius:4px;flex:none}
.cm-compact-check[data-checked=true]{background:var(--accent);border-color:var(--accent);color:var(--ink)}
.cm-compact-step{display:flex;gap:4px;align-items:center;flex:none}
.cm-studio .cm-fields .cm-compact-step button{width:var(--studio-hit)!important;min-width:var(--studio-hit)!important;height:var(--studio-hit)!important;min-height:var(--studio-hit)!important;padding:4px!important;background:transparent!important;border:1px solid var(--studio-border)!important}
.cm-studio .cm-fields .cm-compact-step button[aria-disabled=true]{opacity:.55}
.cm-studio .cm-fields .cm-compact-step .cm-compact-number-value{width:auto!important;min-width:52px!important;max-width:104px;white-space:nowrap!important;color:var(--ink)!important;font-weight:700!important;border-color:transparent!important}
.cm-studio .cm-compact-color{padding:0!important}
.cm-studio .cm-compact-color-value{flex:1;width:auto!important;border-bottom:0!important;padding:0 4px!important}
.cm-studio .cm-fields .cm-reset-color{width:auto!important;min-width:48px!important;padding:4px!important}
.cm-color-chip{width:16px;height:16px;border:1px solid var(--muted);border-radius:4px;flex:none}
.cm-studio .cm-compact-row.cm-compact-number{gap:4px}
.cm-studio .cm-compact-step button[aria-disabled=true]:focus-visible{opacity:1}

/* Multi-element selection, movement and compact alignment tools. */
.cm-studio .cm-row .cm-group-check{padding:4px!important}
.cm-row .cm-group-check[aria-checked=true] .cm-compact-check{background:var(--accent);border-color:var(--accent)}
.cm-studio .hud-node[data-multi-selected=true]{outline:1px solid var(--focus);outline-offset:1px}
.cm-studio .hud-node[data-key-object=true]{outline:3px solid var(--focus);outline-offset:1px}
.cm-row[data-key-object=true] .cm-key-icon{color:var(--focus);flex:none}
.cm-key-note{display:block;color:var(--muted);padding:4px 0}
.cm-align-fields>strong,.cm-selection-fields>strong{font-size:14px;font-weight:650;margin-bottom:4px}
.cm-align-row{display:flex;gap:4px}
.cm-studio .cm-align-row button{flex:1;flex-direction:row;padding:4px!important;gap:4px;min-height:44px!important;font-size:12px!important}
.cm-studio .cm-align-row button svg{width:24px;height:24px}
.cm-align-spacing-title{border-top:1px solid var(--studio-border);padding-top:8px;margin-top:4px}
.cm-align-fields [role=alert]{padding:4px 0!important}

/* The clipboard is a flat, contextual extension of the existing group list. */
.cm-style-clipboard{display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--studio-border)}
.cm-style-clipboard>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--focus);font-size:13px;font-weight:600}
.cm-studio .cm-style-clipboard button{flex:none;padding:4px 8px!important;background:transparent!important}
.cm-style-source{font-size:11px;color:var(--muted);font-weight:400}
.cm-style-paste-head{display:flex;align-items:center;gap:8px;justify-content:space-between}
.cm-studio .cm-style-paste-head button{width:auto!important;flex:none}
.cm-style-paste-fields .cm-compact-row{min-height:var(--studio-hit)!important}
.cm-style-paste-fields .cm-compact-row[aria-checked=true]{background:var(--raised)!important}
.cm-style-paste-fields .cm-compact-label{display:flex;align-items:center;gap:8px}
.cm-style-paste-fields .cm-compact-value{max-width:42%}
.cm-studio .cm-style-paste-fields .cm-style-detail-toggle{padding-left:36px!important;color:var(--muted)!important}
.cm-style-paste-note{padding:4px 0}
.cm-style-preview-note{position:absolute;bottom:8px;left:8px;z-index:5;pointer-events:none;background:var(--surface);border:1px solid var(--studio-border);border-radius:4px;padding:4px 8px;color:var(--ink);font-size:12px}
.cm-studio .cm-panel-actions .cm-style-paste-action{flex:1.5}

/* Transform chrome lives in editor pixels, not in the saved HUD or zoom. */
.cm-resize-selection{position:absolute;z-index:6;pointer-events:none;outline:1px solid var(--focus);outline-offset:0}
.cm-transform-handle{position:absolute;width:44px;height:44px;pointer-events:auto;touch-action:none;transform:translate(-50%,-50%);display:grid;place-items:center;background:transparent;border:0;box-sizing:border-box}
.cm-transform-handle::before{content:'';position:absolute;inset:11px;background:var(--accent);border:1px solid var(--focus);border-radius:4px;pointer-events:none;box-sizing:border-box}
.cm-transform-handle svg{position:relative;width:12px;height:12px;stroke-width:1.9;pointer-events:none;color:white;background:var(--accent)}
.cm-move-handle{cursor:grab}.cm-move-handle:active{cursor:grabbing}.cm-resize-handle{cursor:nwse-resize}
.cm-repeat-host{display:flex;flex:none;touch-action:manipulation}.cm-repeat-button{touch-action:manipulation}
.cm-editor-grid{position:absolute;inset:0;pointer-events:none;z-index:3;background-image:linear-gradient(to right,rgba(160,177,200,.10) 1px,transparent 1px),linear-gradient(to bottom,rgba(160,177,200,.10) 1px,transparent 1px),linear-gradient(to right,rgba(160,177,200,.24) 1px,transparent 1px),linear-gradient(to bottom,rgba(160,177,200,.24) 1px,transparent 1px)}
.cm-studio .cm-preview-foot .cm-grid-toggle[aria-pressed=true]{color:var(--ink)!important;background:var(--control)!important;border-color:var(--focus)!important}
.cm-locked-label{position:absolute;left:0;top:-28px;display:flex;align-items:center;gap:4px;padding:4px 8px;background:var(--raised);border:1px solid var(--studio-border);border-radius:4px;color:var(--ink);font-size:12px;white-space:nowrap}.cm-locked-label svg{width:12px;height:12px}
.cm-resize-size{position:absolute;top:calc(100% + 24px);left:0;padding:2px 6px;border-radius:3px;background:var(--raised);color:var(--ink);font:600 11px/1.4 sans-serif;white-space:nowrap;pointer-events:none}
.cm-transform{display:flex;flex-direction:column;gap:.55em}
.cm-transform input{width:7em}

.cm-indicator-samples{display:flex;align-items:center;justify-content:space-around;gap:12px;padding:12px;background:var(--raised);border:1px solid var(--studio-border);border-radius:6px}
.cm-sample-horizontal{width:64px;height:8px;background:linear-gradient(to right,var(--accent) 62%,var(--control) 62%);border-radius:4px}
.cm-sample-vertical{width:8px;height:40px;background:linear-gradient(to top,var(--accent) 62%,var(--control) 62%);border-radius:4px}
.cm-sample-ring{width:40px;height:40px;border:6px solid var(--accent);border-right-color:var(--control);border-radius:50%}
.cm-sample-arc{width:44px;height:24px;border:6px solid var(--accent);border-bottom:0;border-right-color:var(--control);border-radius:48px 48px 0 0}
.cm-icon-heading{margin-top:.65em;font-size:1.04em;font-weight:650}
.cm-icon-grid{display:flex;flex-direction:column;gap:.35em}
.cm-icon-grid-row{display:flex;gap:.35em}
.cm-studio .cm-icon-grid-row button{flex:1;min-width:0!important;min-height:4.7em!important;flex-direction:column;gap:.26em;padding:.35em .15em!important;font-size:.81em!important;line-height:1.16!important}
.cm-icon-grid-row span{text-align:center}
.cm-studio .cm-icon-grid-row button [data-metric-icon],.cm-studio .cm-row [data-metric-icon]{stroke-width:1.7}

.cm-path-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding-block:4px}
.cm-studio .cm-path-tools button[aria-pressed=true]{border-color:var(--focus)!important;background:var(--raised)!important}
.cm-path-canvas{flex:1;min-height:0;display:grid;place-items:center;margin:8px;overflow:hidden;background-size:cover;background-position:center;padding:24px;outline:none}
.cm-path-canvas:is(:focus-visible,.gpfocus){outline:2px solid var(--focus);outline-offset:-2px}
.cm-path-stage{width:100%;height:100%;min-height:0;min-width:0;display:grid;place-items:center;overflow:visible}
.cm-path-drawing{position:relative;display:block;outline:1px solid var(--studio-border)}
.cm-path-drawing svg{width:100%;height:100%;touch-action:none;overflow:visible;display:block;cursor:crosshair}
.cm-custom-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-block:8px}
.cm-studio .cm-custom-grid button{display:flex!important;flex-direction:column;min-height:80px!important;gap:8px}
.cm-studio .cm-custom-grid button svg{width:36px;height:24px}
.cm-studio .cm-custom-grid button span{font-size:12px}
`;
