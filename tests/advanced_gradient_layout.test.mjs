import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/gradient-spec';export * from './src/modular/MetricIndicator';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false,jsx:'automatic'});
const m=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const g=m.gradientDefault('#12aBcD','#FEDCBA');
g.colors=[{position:0,color:'#12aBcD',midpoint:35},{position:45,color:'#FFFFFF'},{position:100,color:'#111222'}];g.opacity=[{position:0,opacity:80},{position:50,opacity:30,midpoint:60},{position:100,opacity:100}];g.type='diamond';g.aspect=150;g.repeat=true;g.dither=true;
const sh=m.metric('custom.shape',{fillGradient:g,strokeGradient:g});
sh.shape.fill='gradient';
const tx=m.metric('custom.text',{fillGradient:g});
const it=m.metric('indicator.gpu.load',{fillGradient:g});
it.indicator.gradient={colors:['#12aBcD','#111222'],reverse:false};
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:m.group('Overlay',[sh,tx,it])};
const valid=m.validate(doc);const wire=execFileSync('python3',['-c','import json,sys,claw_modular; from experiments.modular import schema; d=json.load(sys.stdin); a=claw_modular.validate_layout(d); assert a==schema.validate_layout(d); print(json.dumps(a))'],{input:JSON.stringify(valid),encoding:'utf8'});assert.deepEqual(JSON.parse(wire),valid);
assert.deepEqual(valid.root.children[0].fillGradient,g);
assert.notEqual(valid.root.children[0].fillGradient,valid.root.children[0].strokeGradient);
assert.deepEqual(m.indicatorVisual(it,'50%','#112233').advancedGradient,g);
it.indicator.thresholds=[{value:65,color:'#FF0000'}];assert.equal(m.indicatorVisual(it,'90%','#112233').advancedGradient,undefined);
for(const mutate of [v=>v.scale=0,v=>v.aspect=0,v=>v.colors[0].position=5,v=>v.colors[1].position=0,v=>v.colors[1].color='url(evil)',v=>v.opacity[1].opacity=200,v=>v.repeat=1]){
 const bad=structuredClone(doc);mutate(bad.root.children[0].fillGradient);assert.throws(()=>m.validate(bad));
}
const bad=structuredClone(doc);bad.root.children[1].strokeGradient=g;assert.throws(()=>m.validate(bad));
console.log('PASS advanced gradient layout: frontend/backend parity, strict fields, detached paint channels and indicator threshold override');
