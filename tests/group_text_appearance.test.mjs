import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/group-style';export * from './src/modular/gradient-spec';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const m=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const g=m.gradientDefault('#FF0000','#0000FF'),outline={width:1.75,color:'#102030'};
const metrics=Object.keys(m.catalog).filter(m.isTextMetric).map(token=>m.metric(token,{fillGradient:g,textOutline:outline,color:'#FF0000'}));
const grp=m.group('Group',metrics,{background:'#FF0000',backgroundGradient:g,opacity:65});
const dst=m.group('Destination',[m.metric('gpu.load')]);
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:m.group('Overlay',[grp,dst],{backgroundGradient:g,background:'#FF0000'})};
const valid=m.validate(doc);
const wire=execFileSync('python3',['-c','import json,sys,claw_modular; from experiments.modular import schema; d=json.load(sys.stdin); a=claw_modular.validate_layout(d); assert a==schema.validate_layout(d); assert a==claw_modular.load_layout(json.dumps(a)); print(json.dumps(a))'],{input:JSON.stringify(valid),encoding:'utf8'});
assert.deepEqual(JSON.parse(wire),valid);
for(const n of valid.root.children[0].children){assert.deepEqual(n.fillGradient,g);assert.deepEqual(n.textOutline,outline);assert.notEqual(n.fillGradient,g)}
const legacy=structuredClone(doc);delete legacy.root.backgroundGradient;delete legacy.root.children[0].backgroundGradient;for(const n of legacy.root.children[0].children){delete n.fillGradient;delete n.textOutline;}
const enc=execFileSync('python3',['-c','import json,sys,claw_modular; from experiments.modular import schema; a,b=json.load(sys.stdin); assert claw_modular.encode_native(a)==claw_modular.encode_native(b)==schema.encode_native(a)==schema.encode_native(b); print("safe")'],{input:JSON.stringify([valid,legacy]),encoding:'utf8'});
assert.equal(enc.trim(),'safe');
for(const token of ['graph','graph.framegen','separator','custom.shape','indicator.cpu.load',Object.keys(m.iconCatalog)[0]]){
 const bad=structuredClone(doc);bad.root.children=[m.metric(token,{textOutline:outline})];assert.throws(()=>m.validate(bad));
}
for(const token of ['graph','separator',Object.keys(m.iconCatalog)[0]]){
 const bad=structuredClone(doc);bad.root.children=[m.metric(token,{fillGradient:g})];assert.throws(()=>m.validate(bad));
}
for(const value of [{width:0,color:'#000000'},{width:6.1,color:'#000000'},{width:true,color:'#000000'},{width:1,color:'red'},{width:1,color:''},null]){
 const bad=structuredClone(doc);bad.root.children=[m.metric('fps.label',{textOutline:value})];assert.throws(()=>m.validate(bad));
}
const bad=structuredClone(doc);bad.root.children=[m.metric('fps.label',{backgroundGradient:g})];assert.throws(()=>m.validate(bad));
const clip=m.copyGroupStyle(valid,grp.id),p=m.pasteGroupStyle(valid,clip,[dst.id],['backgroundGradient','background','opacity']);
assert.deepEqual(m.find(p.root,dst.id).backgroundGradient,g);assert.notEqual(m.find(p.root,dst.id).backgroundGradient,clip.values.backgroundGradient);
clip.values.backgroundGradient.colors[0].color='#FFFFFF';assert.equal(m.find(p.root,dst.id).backgroundGradient.colors[0].color,'#FF0000');
const noGradient=m.copyGroupStyle(doc,dst.id),cleared=m.pasteGroupStyle(p,noGradient,[grp.id],['backgroundGradient']);assert.equal(m.find(cleared.root,grp.id).backgroundGradient,undefined);
const split=m.splitLegacyTdp(valid);m.validate(split);
const tdpGroup=split.root.children[0].children.find(n=>n.name==='TDP'&&n.kind==='group');
assert.ok(tdpGroup.children.every(n=>n.fillGradient&&n.textOutline));assert.equal(tdpGroup.fillGradient,undefined);assert.equal(tdpGroup.textOutline,undefined);
console.log('PASS group/text appearances: all text metrics, TS/Python roundtrip, native unchanged, invalid tokens/styles rejected, detached clipboard, legacy TDP split');
