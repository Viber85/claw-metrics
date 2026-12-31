import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/resize';export * from './src/modular/gradient-spec';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const m=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const gradient=m.gradientDefault('#FF0000','#0000FF'),textOutline={color:'#00FF00',width:1.75};
const fps=m.metric('fps.value',{freeX:15,freeY:30,fontFamily:'tomorrow',fontStyle:'italic',fillGradient:gradient,textOutline,minWidth:24,paddingX:3});
const custom=m.metric('custom.text',{freeX:40,freeY:100,width:190,height:32,customText:{content:'Wide',size:24,spacing:4,alignment:'left',opacity:85},fillGradient:gradient,textOutline});
const grp=m.group('Readings',[fps,custom],{free:true,freeX:20,freeY:30});
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:m.group('Overlay',[grp],{free:true})};
const boxes={[fps.id]:{x:0,y:0,width:36,height:20},[custom.id]:{x:0,y:0,width:190,height:32}};
const f=(l,id)=>m.find(l.root,id);
let wide=m.resizeElement(doc,fps.id,{x:4,y:.5},boxes),w=f(wide,fps.id);
assert.deepEqual(w.textSize,{width:120,height:10});assert.equal(w.scale,fps.scale);assert.equal(w.fontFamily,fps.fontFamily);assert.equal(w.fontStyle,fps.fontStyle);assert.deepEqual(w.textOutline,textOutline);assert.deepEqual(w.fillGradient,gradient);
assert.deepEqual([w.freeX,w.freeY],[fps.freeX,fps.freeY]);assert.equal(f(doc,fps.id).textSize,undefined);
let tiny=m.resizeElement(wide,fps.id,m.dimensionFactors({width:144,height:10},1,1,false),{[fps.id]:{x:0,y:0,width:144,height:10}});
assert.deepEqual(f(tiny,fps.id).textSize,{width:1,height:1});
let extreme=m.resizeElement(tiny,fps.id,m.dimensionFactors({width:1,height:1},2000,1,false));
assert.deepEqual(f(extreme,fps.id).textSize,{width:2000,height:1});
let reverse=m.resizeElement(extreme,fps.id,m.dimensionFactors({width:2000,height:1},1,2000,false));
assert.deepEqual(f(reverse,fps.id).textSize,{width:1,height:2000});
let locked=m.resizeElement(wide,fps.id,m.dimensionFactors({width:144,height:10},288,undefined,true),{[fps.id]:{x:0,y:0,width:144,height:10}});
assert.deepEqual(f(locked,fps.id).textSize,{width:240,height:20});
assert.equal(f(locked,fps.id).textSize.width/f(locked,fps.id).textSize.height,w.textSize.width/w.textSize.height);
let stretched=m.resizeElement(doc,custom.id,{x:2,y:.5},boxes),c=f(stretched,custom.id);
assert.deepEqual(c.textSize,{width:380,height:16});assert.deepEqual(c.customText,custom.customText);
assert.deepEqual([c.width,c.height],[190,32],'source canvas unchanged, prevents text reflow');
let groupScaled=m.resizeElement(stretched,grp.id,{x:2,y:2});
assert.deepEqual(f(groupScaled,custom.id).textSize,{width:760,height:32});
assert.deepEqual(f(groupScaled,custom.id).customText,custom.customText);assert.deepEqual([f(groupScaled,custom.id).freeX,f(groupScaled,custom.id).freeY],[80,200]);
assert.equal(f(groupScaled,grp.id).scale,200);
let huge=m.resizeElement(doc,fps.id,{x:20,y:20},boxes);assert.ok(f(huge,fps.id).textSize,'proportional resizing can exceed uniform font range');
const valid=m.validate(m.resizeElement(wide,custom.id,{x:2,y:.5},boxes));
const wire=execFileSync('python3',['-c','import json,sys,claw_modular; from experiments.modular import schema; d=json.load(sys.stdin); a=claw_modular.validate_layout(d); assert a==schema.validate_layout(d); assert a==claw_modular.load_layout(json.dumps(a)); print(json.dumps(a))'],{input:JSON.stringify(valid),encoding:'utf8'});
assert.deepEqual(JSON.parse(wire),valid);
const clean=structuredClone(valid);for(const n of m.flatten(clean.root))delete n.textSize;
const native=execFileSync('python3',['-c','import json,sys,claw_modular; from experiments.modular import schema; a,b=json.load(sys.stdin); assert claw_modular.encode_native(a)==claw_modular.encode_native(b)==schema.encode_native(a)==schema.encode_native(b); print("safe")'],{input:JSON.stringify([valid,clean]),encoding:'utf8'});
assert.equal(native.trim(),'safe','Native remains wire compatible with unchanged intrinsic text');
for(const t of [{width:0,height:1},{width:1,height:2001},{width:Infinity,height:1},{width:true,height:1},null]){
 const bad=structuredClone(doc);f(bad,fps.id).textSize=t;assert.throws(()=>m.validate(bad));
}
for(const token of ['graph','separator','icon.cpu','indicator.cpu.load','custom.shape']){
 const bad=structuredClone(doc);bad.root.children=[m.metric(token,{textSize:{width:10,height:10}})];assert.throws(()=>m.validate(bad));
}
console.log('PASS text deformation: 1–2000 independent dimensions, locked ratios, source canvas and style retained, group scaling, TS/Python persistence and native fallback');
