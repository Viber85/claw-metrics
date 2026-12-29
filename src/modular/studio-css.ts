export const studioCSS=`
.cm-studio{--line:#245377;--ink:#f4f8ff;--muted:#b3d6ed;--blue:linear-gradient(110deg,#0076ef,#029de8);--unit:clamp(13px,min(1.48vw,2.4dvh),27px);--gap:clamp(7px,1.25dvh,16px);width:100%;height:calc(100dvh - 80px);box-sizing:border-box;overflow:hidden;background:linear-gradient(120deg,#061629,#031120);display:flex;flex-direction:column;font:600 var(--unit)/1.15 ClawPreviewBarlow,sans-serif;color:var(--ink);text-align:left}
.cm-studio *{box-sizing:border-box;min-width:0}
.cm-studio button{font:inherit!important;color:var(--ink)!important;display:flex!important;align-items:center;justify-content:center;gap:.55em;padding:.35em .7em!important;margin:0!important;min-height:1.9em!important;min-width:0!important;width:auto!important;line-height:1.12!important;white-space:normal!important;background:linear-gradient(110deg,#163754,#09213a)!important;border:1px solid #3475a5!important;border-radius:.37em!important;box-shadow:none!important}
.cm-studio button:after,.cm-studio button:before{display:none!important}
.cm-studio button svg{flex-shrink:0}
.cm-studio button:disabled{opacity:.52}
.cm-studio button:is(:hover,:focus-visible,.gpfocus,[class*="gpfocus"]){background:#155486!important;box-shadow:inset 0 0 0 2px #c7efff!important;outline:none!important}
.cm-top,.cm-footer,.cm-preview-head,.cm-preview-foot,.cm-main{display:flex;align-items:center;gap:.75em}
.cm-top,.cm-footer{padding:.52em 1.1em;border-bottom:1px solid var(--line);flex:none}
.cm-top>strong{font-size:1.6em;letter-spacing:-.02em}
.cm-logo,.cm-icon{display:grid;place-items:center;flex:none;border-radius:.4em;font-size:1.1em;width:2em;height:2em;background:var(--blue)}
.cm-title{font-size:1.44em;font-weight:400;border-left:2px solid #3d6788;padding-left:.6em;margin-right:auto}
.cm-main{container-type:size;min-height:0;flex:1;align-items:stretch;padding:var(--gap) .78em;gap:0}
.cm-scroll{position:relative;flex:0 0 36.3%;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#24577d transparent;padding-right:.54em;border-right:1px solid var(--line)}
.cm-side,.cm-right,.cm-fields,.cm-studio .claw-builder-save-style{display:flex;flex-direction:column;gap:var(--gap)}
.cm-right{flex:1;padding-left:.55em;gap:.45em}
.cm-card{background:linear-gradient(95deg,#09233d,#04182d);border:1px solid var(--line);border-radius:.65em;overflow:hidden;flex:none}
.cm-card[data-expanded="true"]{border-color:#039bec;background:#06172a}
.cm-studio .cm-heading{justify-content:flex-start!important;width:100%!important;text-align:left!important;border:0!important;border-radius:0!important;background:transparent!important;min-height:clamp(46px,7.15dvh,93px)!important;padding:.32em .74em!important;gap:.8em}
.cm-studio .cm-card[data-expanded="true"]>.cm-heading,.cm-studio .cm-apply{background:var(--blue)!important}
.cm-label{display:flex;flex-direction:column;flex:1;gap:.08em}
.cm-label strong{font-size:1.21em;font-weight:700}
.cm-studio small{color:var(--muted);font-size:.87em;font-weight:500;line-height:1.2}
.cm-card[data-expanded="true"] small{color:#e2f2ff}
.cm-icon{background:linear-gradient(145deg,#16466e,#082343);border:1px solid #28618c;width:1.9em;height:1.9em}
.cm-card[data-expanded="true"] .cm-icon{background:#ffffff1a;border-color:#ffffff30}
.cm-list{padding:0 .7em}
@supports (height:1cqh){
 .cm-side{gap:1.55cqh}
 .cm-studio .cm-side .cm-heading{min-height:clamp(44px,10.3cqh,105px)!important;padding:.12em .74em!important}
 .cm-studio .cm-side .cm-row,.cm-studio .cm-side .cm-row button{min-height:clamp(32px,7.5cqh,84px)!important}
}
.cm-studio .cm-heading .cm-label{font-size:.98em}
.cm-studio .cm-heading .cm-label small{font-weight:600}
.cm-studio .cm-row button svg{font-size:1.2em}
.cm-studio .cm-name{gap:1.25em}
.cm-studio .cm-name svg{font-size:1.35em}
.cm-studio .cm-top>strong{font-size:1.7em}
.cm-studio .cm-top button:not(:first-child),.cm-studio .cm-save,.cm-studio .cm-apply{padding-inline:1.1em!important;font-size:1.12em!important}
.cm-studio .cm-top button:nth-last-child(2){min-width:11em!important;justify-content:space-between}
.cm-footer .cm-apply{min-width:9em!important}
.cm-scroll .cm-side .cm-heading>.cm-icon{font-size:1.02em}
.cm-row{display:flex;align-items:center;border-bottom:1px solid #1e3e5b;min-height:clamp(36px,5.75dvh,80px)}
.cm-list>div:last-child>.cm-row{border-bottom:0}
.cm-studio .cm-row button,.cm-studio .cm-preview-foot button,.cm-studio .cm-footer button:not(.cm-save,.cm-apply){background:transparent!important;border:none!important;padding:.15em .44em!important}
.cm-studio .cm-row button{min-height:clamp(34px,5.4dvh,78px)!important;min-width:1.8em!important}
.cm-studio .cm-row button:first-child{color:#a7c7df!important}
.cm-studio .cm-name{flex:1;justify-content:flex-start!important;gap:1em;font-size:1.08em!important;font-weight:700!important}
.cm-name span,.cm-heading{overflow:hidden;text-overflow:ellipsis;overflow-wrap:anywhere}
.cm-name svg{font-size:1.2em}
.cm-row[data-muted="true"] .cm-name{opacity:.46}
.cm-studio .cm-row button[aria-pressed=true]{background:#087ad3!important}
.cm-studio .cm-row button:hover,.cm-studio .cm-footer button:hover,.cm-studio .cm-preview-foot button:hover{background:#0b416e!important}
.cm-preview-head{padding:.18em 0;gap:.66em}
.cm-preview-head strong{font-size:1.5em;margin-right:auto}
.cm-preview-head output{width:3.1em;text-align:center;font-weight:700}
.cm-studio .cm-preview-head button{padding:.18em .5em!important}
.cm-preview{border:1px solid #5486b2;border-radius:.6em;overflow:hidden;flex:1;min-height:0;background-size:cover;background-position:center}
.cm-studio .claw-builder-stage{height:100%;width:100%;overflow:auto;overscroll-behavior:contain;touch-action:pan-x pan-y;scrollbar-width:thin;scrollbar-color:#4b7ca1 transparent}
.cm-studio .claw-builder-screen{position:relative}
.cm-studio .modular-hud{width:max-content}.cm-studio .hud-node{white-space:nowrap;cursor:pointer}
.cm-preview-foot{border:1px solid var(--line);background:#071d35;padding:.22em .55em;border-radius:.5em}
.cm-preview-foot button:last-child{margin-left:auto!important}
.cm-footer{border-top:1px solid var(--line);border-bottom:0;padding:.65em 1.2em;gap:1em}
.cm-footer>span,.cm-footer button{display:flex;align-items:center;gap:.52em}
.cm-footer b{border-radius:50%;display:grid;place-items:center;background:white;color:#07192d;font-weight:700;width:1.45em;height:1.45em}
.cm-studio .cm-save{margin-left:auto!important}
.cm-studio .cm-save,.cm-studio .cm-apply{padding:.52em 1.25em!important;font-weight:700!important}
.cm-fields{padding:.65em;font-size:clamp(14px,1.24vw,22px);gap:.52em}
.cm-studio .cm-fields button{width:100%!important;min-height:36px!important;overflow-wrap:anywhere}
.cm-studio .cm-fields .cm-row button{width:auto!important}
.cm-studio .claw-builder-tools{display:flex;gap:.4em;margin:.2em 0}
.cm-studio .claw-builder-tools>*{flex:1}
.cm-studio .claw-builder-fields{display:flex;flex-direction:column;gap:.5em}
.cm-studio .claw-slider-heading,.cm-studio .web-field{display:flex;justify-content:space-between;align-items:center;gap:.5em}
.cm-studio input,.cm-studio select{max-width:100%;accent-color:#00abfb}
.cm-studio input[type=range]{width:100%}
.cm-studio .claw-slider-number{color:#84dfff}
.cm-studio [role=alert]{padding:.4em;color:#ffc1ab}
.cm-dot{width:1em;height:1em;border-radius:4px;border:1px solid #ffffff70}
@media(max-height:700px){.cm-studio{--gap:5px}.cm-studio .cm-heading{min-height:42px!important}.cm-top,.cm-footer{padding-block:.32em}.cm-row{min-height:32px}.cm-studio .cm-row button{min-height:32px!important}}
@media(max-width:900px){.cm-studio{--unit:14px}.cm-scroll{flex-basis:40%}.cm-top,.cm-footer{gap:7px}.cm-studio .cm-heading{gap:.42em}.cm-title{font-size:1.18em}}
`;
