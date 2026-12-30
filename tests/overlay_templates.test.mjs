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
const model=load('src/modular/model.ts',name=>name==='./icon-data'?iconData:{});
const {builtInTemplates}=load('src/modular/templates.ts',name=>name==='./model'?model:name==='../controller'?{defaultBackground:{mode:'solid',outline_enabled:false}}:{});
assert.deepEqual(Array.from(builtInTemplates,t=>t.name),['Signal Strip','Precision Column','Pulse']);
for(const template of builtInTemplates){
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
