// Uses the actual preview JSX, embedded fonts and a real headless browser.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const [input,output,browser]=process.argv.slice(2);
const cases=JSON.parse(readFileSync(input,'utf8'));
const jsx=(type,props)=>({type,props:props||{}});
function load(file,require=()=>{}){
 const module={exports:{}};
 runInNewContext(ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module,exports:module.exports,require});return module.exports;
}
const metrics=load('src/modular/fps-font-metrics.ts');
const selectedFonts=load('src/modular/selected-font-assets.generated.ts');
const iconData=load('src/modular/icon-data.ts',name=>{if(name==='./metric-icons.json')return {default:JSON.parse(readFileSync('src/modular/metric-icons.json','utf8'))};throw Error(name)});
const custom=load('src/modular/custom-shapes.ts');
const gradient=load('src/modular/gradient-spec.ts');
const paint=load('src/modular/GradientPaint.tsx',name=>{if(name==='./gradient-spec')return gradient;if(name==='react')return {useMemo:fn=>fn()};if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};throw Error(name)});
const model=load('src/modular/model.ts',name=>{if(name==='./icon-data')return iconData;if(name==='./custom-shapes')return custom;if(name==='./gradient-spec')return gradient;throw Error(name)});
const stable=load('src/modular/stable-readings.ts');
const {logicalResolution}=load('src/modular/resolution.ts',name=>{if(name==='./model')return model;throw Error(name)});
const iconComponent=load('src/modular/MetricIcon.tsx',name=>{if(name==='./icon-data')return iconData;if(name==='./plug-icon.json')return {default:JSON.parse(readFileSync('src/modular/plug-icon.json','utf8'))};if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};throw Error(name)});
const indicatorComponent=load('src/modular/MetricIndicator.tsx',name=>{if(name==='./model')return model;if(name==='./GradientPaint')return paint;if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};throw Error(name)});
const {previewFontCSS}=load('src/modular/preview-fonts.ts');
const customComponent=load('src/modular/CustomShape.tsx',name=>{if(name==='./custom-shapes')return custom;if(name==='./GradientPaint')return paint;if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='react')return {useId:()=>':shape:',useMemo:fn=>fn()};throw Error(name)});
const appearancePaint=load('src/modular/AppearancePaint.tsx',name=>{if(name==='./gradient-spec')return gradient;if(name==='./GradientPaint')return paint;if(name==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:Symbol.for('react.fragment')};if(name==='react')return {useId:()=>':appearance:',useRef:()=>({current:null}),useLayoutEffect:()=>{},useState:init=>[init,()=>{}]};throw Error(name)});
let graphId=0;
const {ModularHud,initialData}=load('src/modular/Hud.tsx',name=>{
 if(name==='./fps-font-metrics')return metrics;
 if(name==='./selected-font-assets.generated')return selectedFonts;
 if(name==='./model')return model;
 if(name==='./icon-data')return iconData;
 if(name==='./MetricIcon')return iconComponent;
 if(name==='./stable-readings')return stable;
 if(name==='./MetricIndicator')return indicatorComponent;
 if(name==='./custom-shapes')return custom;
 if(name==='./CustomShape')return customComponent;
 if(name==='./gradient-spec')return gradient;
 if(name==='./AppearancePaint')return appearancePaint;
 if(name==='./GradientPaint')return paint;
 if(name==='./TextSizeBox')return {TextSizeBox:'text-size'};
 if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};
 if(name==='react')return {useId:()=>':graph-'+(++graphId)+':',useLayoutEffect:()=>{},useRef:()=>({current:null}),useState:init=>[typeof init==='function'?init():init,()=>{}]};
 throw Error(name);
});
const escape=v=>String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const unitless=new Set(['opacity','fontWeight','lineHeight','flexShrink','flexGrow','zIndex','order']);
function html(node){
 if(node===null||node===undefined||typeof node==='boolean')return '';
 if(Array.isArray(node))return node.map(html).join('');
 if(typeof node!=='object')return escape(node);
 if(typeof node.type==='function')return html(node.type(node.props));
 if(typeof node.type!=='string')return html(node.props.children);
 if(node.type==='style')return '';
 const attrs=Object.entries(node.props).filter(([key,val])=>key!=='children'&&key!=='key'&&!key.startsWith('on')&&val!==undefined).map(([key,value])=>{
  if(key==='style')value=Object.entries(value).filter(([,v])=>v!==undefined).map(([k,v])=>`${k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}:${typeof v==='number'&&!unitless.has(k)?v+'px':v}`).join(';');
  return `${key==='className'?'class':key==='fontSize'?'font-size':key==='fontFamily'?'font-family':key==='fontWeight'?'font-weight':key==='textAnchor'?'text-anchor':key}="${escape(value)}"`;
 }).join(' ');
 return `<${node.type} ${attrs}>${html(node.props.children)}</${node.type}>`;
}
const selectedCSS=[...new Set(cases.filter(c=>c.family&&c.family!=='barlow').map(c=>selectedFonts.extraFontCSS[c.family][c.italic?'italic':'normal']))].join('\n');
// The pinned native probe TEXT fixture uses 84 FPS. Match the same input
// here; editor/geometry tests separately exercise 120 and three-digit transitions.
const parityData={...initialData,fps:84};
const rendered=cases.map((item,index)=>{
 const settings={enabled:true,sans:true,fontsize:item.size,font_weight:item.weight,font_family:item.family||'barlow',font_italic:!!item.italic,unit_superscript:item.units,custom_labels:item.labels||{},colors:{text:'FFFFFF'},background:{mode:'solid',color:'#446688',stops:[]},opacity:100,rounding:10};
 const hud=html(ModularHud({layout:item.layout,settings,data:parityData,selected:'',onSelect:()=>{},editing:false}));
 if(item.viewport){const logical=logicalResolution(item.layout,item.viewport);return `<section class="parity-case" id="case-${index}" style="width:${item.viewport.width}px;height:${item.viewport.height}px"><div style="position:absolute;top:0;left:0;width:${logical.width}px;height:${logical.height}px;transform:scale(${logical.scale});transform-origin:top left;">${hud}</div></section>`;}
 return `<section class="parity-case" id="case-${index}">${hud}</section>`;
}).join('');
const script=`(async()=>{const adaptiveFreeX=${stable.adaptiveFreeX.toString()};const measureAdaptiveFree=${stable.measureAdaptiveFree.toString()};await document.fonts.ready;await new Promise(requestAnimationFrame);const cases=${JSON.stringify(cases)};const failures=[];let maxError=0;for(let i=0;i<cases.length;i++){const host=document.getElementById('case-'+i),origin=host.getBoundingClientRect();const hud=host.querySelector('.modular-hud');if(hud.querySelector('[data-reserve-ruler]')){const adjusted=measureAdaptiveFree(hud,cases[i].layout);for(const node of hud.querySelectorAll('[data-node-id]')){const x=adjusted[node.dataset.nodeId];if(x!==undefined)node.style.marginLeft=x+'px';}}for(const node of host.querySelectorAll('[data-node-id]')){const r=node.getBoundingClientRect(),expected=cases[i].boxes[node.dataset.nodeId],actual=[r.x-origin.x,r.y-origin.y,r.width,r.height];for(let axis=0;axis<4;axis++){const error=Math.abs(actual[axis]-expected[axis]);maxError=Math.max(maxError,error);if(error>.6)failures.push({case:i,id:node.dataset.nodeId,axis,expected:expected[axis],actual:actual[axis]});}}const checkRadius=n=>{if(n.cornerRadius!==undefined){const element=host.querySelector('[data-node-id=\"'+n.id+'\"]'),radius=parseFloat(getComputedStyle(element).borderTopLeftRadius);if(radius!==n.cornerRadius)failures.push({case:i,id:n.id,axis:'radius',expected:n.cornerRadius,actual:radius});}n.children.forEach(checkRadius)};checkRadius(cases[i].layout.root);}document.body.dataset.parity=btoa(JSON.stringify({maxError,failures}));})();`;
writeFileSync(output,`<!doctype html><meta charset="utf-8"><style>${previewFontCSS}${selectedCSS}*{box-sizing:border-box}body{margin:0}.parity-case{position:relative;width:1280px;height:800px}.hud-node{white-space:nowrap;min-width:0}</style>${rendered}<script>${script}</script>`);
if(browser==='--emit'){console.log(output);process.exit(0)}
// Headless Chrome occasionally exits --dump-dom before embedded WOFF2 faces
// settle, especially under CI CPU contention. Retry *only* missing marker
// cases; never retry, mask or relax an actual geometry mismatch.
let encoded;
for(const budget of [5000,12000,20000]){
 const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',
  '--disable-background-timer-throttling','--virtual-time-budget='+budget,
  '--dump-dom','file://'+output],{encoding:'utf8',maxBuffer:10000000,timeout:45000,stdio:['ignore','pipe','pipe']});
 encoded=dom.match(/data-parity="([^"]+)"/);
 if(encoded)break;
 console.warn('Chrome did not finish font/layout checks at virtual budget '+budget+'ms; retrying same fixtures.');
}
if(!encoded)throw Error('Chrome failed to finish font loading/geometry checks on three fresh browser runs');
const result=JSON.parse(Buffer.from(encoded[1],'base64').toString());
if(result.failures.length){console.error(JSON.stringify(result.failures.sort((a,b)=>Math.abs(b.actual-b.expected)-Math.abs(a.actual-a.expected)).slice(0,16),null,2));throw Error(`${result.failures.length} preview/native coordinate mismatches; max ${result.maxError}px`);}
console.log(`PASS real browser / ImGui padding parity: ${cases.length} cases; max coordinate error ${result.maxError.toFixed(3)}px.`);
