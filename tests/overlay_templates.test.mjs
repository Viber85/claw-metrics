import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const load=(name,require=()=>({}))=>{
 const module={exports:{}};
 const code=ts.transpileModule(readFileSync(name,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 runInNewContext(code,{module,exports:module.exports,require,structuredClone});
 return module.exports;
};
const iconData=load('src/modular/icon-data.ts',name=>name==='./metric-icons.json'?{default:JSON.parse(readFileSync('src/modular/metric-icons.json','utf8'))}:{});
const custom=load('src/modular/custom-shapes.ts');
const model=load('src/modular/model.ts',name=>name==='./icon-data'?iconData:name==='./custom-shapes'?custom:{});
const {builtInTemplates}=load('src/modular/templates.ts',name=>name==='./model'?model:name==='../controller'?{defaultBackground:{mode:'solid',outline_enabled:false}}:{});
assert.deepEqual(Array.from(builtInTemplates.filter(t=>t.orientation==='vertical'),t=>t.name),['Precision Column','Ghost Rail','Caliber']);
assert.deepEqual(Array.from(builtInTemplates,t=>t.name),['Signal Strip','Precision Column','Pulse','Apex','Ivory','Ghost Rail','Caliber','Spectrum','Whisper','Racing Stripe','Wave','Orbits']);
for(const template of builtInTemplates.slice(0,3)){
 const {layout,appearance}=template.create();
 assert.equal(layout.root.name,template.name);
 assert.equal(layout.autoScale,true);assert.equal(layout.referenceWidth,1280);assert.equal(layout.referenceHeight,800);
 const nodes=model.flatten(layout.root),metrics=nodes.filter(n=>n.kind==='metric');
 assert(nodes.length<96 && nodes.length>20);
 assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
 assert(nodes.every(n=>n.visible));
 assert(metrics.every(n=>Object.hasOwn(model.catalog,n.token)));
 assert.equal(appearance.sans,true);assert.equal(appearance.fontsize,18);
 for(const token of ['fps.value','fps.label','fps.ms','graph','cpu.load','cpu.temp','gpu.load','gpu.temp','ram.value','vram.value','battery.power','battery.value','indicator.cpu.load','indicator.gpu.load','indicator.battery.value'])assert(metrics.some(n=>n.token===token),template.name+' missing '+token);
 const isColumn=template.name==='Precision Column';
 assert.equal(layout.root.axis,isColumn?'column':'row');
 if(isColumn){
   for(const token of ['cpu.clock','gpu.clock','indicator.ram.value','indicator.vram.value','battery.time'])assert(metrics.some(n=>n.token===token));
   assert.equal(appearance.graph_style,'bars');
   assert.equal(metrics.find(n=>n.token==='fps.value').fontFamily,'sciencegothic');
 }else{
   assert(nodes.filter(n=>n.kind==='group').every(n=>n.axis==='row'),'Single-row template contains a hidden vertical stack');
   assert.equal(appearance.graph_style,'line');
   assert.equal(metrics.find(n=>n.token==='fps.value').fontFamily,'tomorrow');
   assert.equal(metrics.find(n=>n.token==='fps.value').fontStyle,'italic');
   assert(metrics.some(n=>n.token==='indicator.battery.value'&&['ring','radial-segments'].includes(n.indicator.shape)));
 }
 // Built-in drafts are regenerated, never share mutable nodes or IDs.
 const next=template.create().layout;
 assert(!model.flatten(next.root).some(n=>nodes.some(m=>m.id===n.id)));
 assert.equal(model.validate(next).root.name,template.name);
}
console.log('PASS three editable 1280 × 800 built-ins, actual telemetry, single-row structure, independent IDs, fonts and indicators');

const selected={
 Apex:['fps.value','fps.average','fps.low1','fps.ms','graph','cpu.load','gpu.load','battery.value'],
 Ivory:['fps.value','fps.ms','cpu.load','gpu.load','ram.value','battery.value','battery.power'],
 'Ghost Rail':['fps.value','fps.ms','graph','cpu.load','cpu.temp','gpu.load','gpu.temp','battery.value','battery.power'],
 Caliber:['fps.value','indicator.fps.value','fps.ms','indicator.cpu.load','indicator.gpu.load','battery.time'],
 Spectrum:['fps.value','graph','indicator.cpu.load','indicator.gpu.load','indicator.battery.value','battery.time'],
 Whisper:['fps.value','fps.label','battery.value','battery.label','indicator.battery.value'],
 'Racing Stripe':['fps.value','fps.average','fps.low1','cpu.load','gpu.load','battery.value'],
 Wave:['fps.value','graph','fps.ms','gpu.load','gpu.temp','cpu.load','battery.value'],
 Orbits:['fps.value','indicator.cpu.load','indicator.gpu.load','indicator.battery.value','icon.cpu','icon.gpu','icon.battery']
};
for(const template of builtInTemplates.slice(3)){
 const {layout,appearance}=template.create(),nodes=model.flatten(layout.root),metrics=nodes.filter(n=>n.kind==='metric');
 assert.equal(layout.root.name,template.name);assert.equal(layout.autoScale,true);assert.equal(layout.referenceWidth,1280);assert.equal(layout.referenceHeight,800);
 assert(nodes.length<=96);assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
 assert(nodes.every(n=>n.visible));assert(nodes.some(n=>n.kind==='metric'&&n.token==='fps.value'));
 for(const token of selected[template.name])assert(metrics.some(n=>n.token===token),template.name+' missing '+token);
 assert(!metrics.some(n=>['graph.framegen','fps.game','fps.generated','fps.output'].includes(n.token)),template.name+' contains frame generation');
 assert.equal(appearance.sans,true);assert.equal(appearance.fontsize,18);
 assert(metrics.every(n=>Object.hasOwn(model.catalog,n.token)));
 assert(metrics.filter(n=>n.indicator?.gradient).every(n=>n.indicator.gradient.colors.length>=2));
 if(['Apex','Racing Stripe'].includes(template.name))assert(nodes.some(n=>n.backgroundSkew!==undefined&&n.backgroundSkew<0));
 if(['Caliber','Spectrum','Orbits'].includes(template.name))assert(metrics.some(n=>['ring','radial-segments'].includes(n.indicator?.shape)));
 if(template.name==='Ghost Rail')assert(!layout.root.background&&!layout.root.outline);
 if(['Ghost Rail','Caliber'].includes(template.name))assert.equal(layout.root.axis,'column');
 if(template.name==='Whisper')assert(!metrics.some(n=>n.token.startsWith('icon.')));
 assert.equal(model.validate(JSON.parse(JSON.stringify(layout))).root.name,template.name);
 assert(!model.flatten(template.create().layout.root).some(n=>nodes.some(m=>m.id===n.id)));
}
console.log('PASS nine selected live editable designs, no fake FG/pixels, gradients, skew, rings, geometry and independent IDs');
