import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/group-style';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {group,metric,copyGroupStyle,pasteGroupStyle,canPasteGroupStyle,groupStyleFields,validate}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const cpu=group('CPU',[metric('cpu.load')],{background:'#101418',opacity:65,cornerRadius:5,backgroundSkew:-20,outline:true,outlineColor:'#123456',outlineWidth:3,outlineOpacity:75,fontWeight:'semibold',freeX:16,freeY:32});
const gpu=group('GPU',[metric('gpu.load')],{background:'#112233',opacity:35,outline:false,freeX:120,freeY:40,positionLocked:true,scale:135});
const ram=group('RAM',[metric('ram.value')],{background:'#222233',opacity:90,freeX:240,freeY:90});
const root=group('Overlay',[cpu,gpu,ram],{free:true});const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root};
const clip=copyGroupStyle(doc,cpu.id);assert.equal(clip.values.opacity,65);assert.equal(clip.values.backgroundSkew,-20);
const ids=[gpu.id,ram.id];
const opacity=pasteGroupStyle(doc,clip,ids,['opacity']);
assert.deepEqual(opacity.root.children[1],{...gpu,opacity:65});assert.deepEqual(opacity.root.children[2],{...ram,opacity:65});
assert.deepEqual(opacity.root.children[0],cpu);assert.equal(doc.root.children[1].opacity,35);
const all=pasteGroupStyle(doc,clip,ids,groupStyleFields.map(f=>f.key));assert.deepEqual(all.root.children[1],{...gpu,...clip.values});assert.equal(all.root.children[1].positionLocked,true);assert.equal(all.root.children[1].scale,135);assert.equal(all.root.children[1].children[0].token,'gpu.load');validate(all);
assert.equal(copyGroupStyle(doc,root.id),null);assert.equal(copyGroupStyle(doc,gpu.children[0].id),null);
assert.equal(canPasteGroupStyle(doc,cpu.id,clip),false);assert.equal(canPasteGroupStyle(doc,root.id,clip),false);
assert.equal(pasteGroupStyle(doc,clip,[cpu.id,root.id,gpu.children[0].id],['opacity']),doc);
assert.equal(pasteGroupStyle(doc,clip,ids,[]),doc);
assert.equal(pasteGroupStyle(opacity,clip,ids,['opacity']),opacity);
// Snapshot must not follow edits to original group.
cpu.opacity=12;assert.equal(clip.values.opacity,65);
const noOverride=copyGroupStyle(doc,ram.id);
const clear=pasteGroupStyle(doc,noOverride,[cpu.id],['fontWeight','outlineColor','cornerRadius','backgroundSkew']);
assert.equal(clear.root.children[0].fontWeight,undefined);assert.equal(clear.root.children[0].outlineColor,undefined);assert.equal(clear.root.children[0].cornerRadius,undefined);assert.equal(clear.root.children[0].backgroundSkew,undefined);
assert.equal(clear.root.children[0].outline,true);assert.equal(clear.root.children[0].background,cpu.background);validate(clear);
for(const angle of [-20,0,20,12.5]){const sample=structuredClone(doc);sample.root.children[0].backgroundSkew=angle;assert.equal(validate(sample).root.children[0].backgroundSkew,angle);}
for(const angle of [-21,21,NaN,Infinity,'10']){const sample=structuredClone(doc);sample.root.children[0].backgroundSkew=angle;assert.throws(()=>validate(sample));}
console.log('PASS isolated clipboard, selected fields, group targets, locked geometry, all style fields, inherited resets and no-op');
