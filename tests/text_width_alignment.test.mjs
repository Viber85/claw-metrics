import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/resize';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const m=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const battery=m.metric('battery.value',{textWidthMode:'fit',textAlignment:'right',minWidth:40,paddingLeft:3,paddingRight:4,freeX:10});
const fps=m.metric('fps.value',{textWidthMode:'reserved',textAlignment:'center',textSize:{width:80,height:20}});
const label=m.metric('cpu.label',{textAlignment:'left'});
const tdp=m.metric('tdp.value',{textWidthMode:'fit'});
const layout={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:m.group('Overlay',[battery,fps,label,tdp],{free:true})};
const valid=m.validate(layout);
assert.equal(m.find(valid.root,battery.id).textWidthMode,'fit');
assert.equal(m.find(valid.root,fps.id).textAlignment,'center');
assert.equal(m.find(valid.root,label.id).textAlignment,'left');
assert.equal(m.find(m.splitLegacyTdp(valid).root,tdp.id).token,'tdp.value','Do not destroy combined metric text style on editor migration');
const resized=m.resizeElement(valid,battery.id,{x:2,y:1},{[battery.id]:{x:10,y:0,width:47,height:20}});
assert.equal(m.find(resized.root,battery.id).textWidthMode,'fit');
assert.equal(m.find(resized.root,battery.id).textAlignment,'right');
const python=execFileSync('python3',['-c',`import json,sys,claw_modular,claw_design
from experiments.modular import schema
d=json.load(sys.stdin)
a=claw_modular.validate_layout(d)
assert a==schema.validate_layout(d)==claw_modular.load_layout(json.dumps(a))
assert a==claw_design.load_design(json.dumps({"schema":"claw-overlay-design","version":1,"layout":a,"appearance":{}}))["layout"]
import copy
plain=copy.deepcopy(a)
for n in plain["root"]["children"]: n.pop("textWidthMode",None); n.pop("textAlignment",None)
assert claw_modular.encode_native(a)==claw_modular.encode_native(plain)==schema.encode_native(a)
print(json.dumps(a))`],{input:JSON.stringify(valid),encoding:'utf8'});
assert.deepEqual(JSON.parse(python),valid);
for(const [key,val] of [['textWidthMode','auto'],['textWidthMode',null],['textAlignment','start'],['textAlignment',true]]){
 const bad=structuredClone(layout);m.find(bad.root,battery.id)[key]=val;assert.throws(()=>m.validate(bad));
}
for(const token of ['custom.text','custom.shape','graph','icon.cpu','indicator.cpu.load','separator']){
 const bad=structuredClone(layout);bad.root.children=[m.metric(token,{textWidthMode:'fit'})];assert.throws(()=>m.validate(bad));
}
console.log('PASS metric text width and alignment: schema roundtrip, portable JSON, resize retention, invalid fields rejected, legacy Native bytes unchanged');
