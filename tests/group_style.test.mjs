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

// Extended editor-only clipboard: explicit visible font colors, selective
// child paint matching, and compatible individual-element style transfer.
const eb=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/element-style';export * from './src/modular/gradient-spec';export * from './src/modular/custom-shapes';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const m=await import('data:text/javascript;base64,'+Buffer.from(eb.outputFiles[0].text).toString('base64'));
const grad=m.gradientDefault('#FF0000','#0000FF'),ink={color:'#112233',width:1.75};
const source=group('Source',[
 metric('cpu.label',{color:'#112233',fontFamily:'quantico',fontWeight:'bold'}),
 metric('cpu.load',{color:'#22CC55',fillGradient:grad,textOutline:ink,fontStyle:'italic'}),
 group('nested',[metric('cpu.temp',{color:'#4499FF'})]),
],{background:'#202020'});
const destination=group('Target',[
 metric('gpu.label',{color:'#123456'}),
 metric('gpu.load',{color:'#333333',positionLocked:true,freeX:15,freeY:-12,textSize:{width:120,height:32}}),
 group('nested target',[metric('gpu.temp',{color:'#555555'})]),
 metric('ram.value',{color:'#ABCDEF'}),
]);
const stylDoc={...doc,root:group('Overlay',[source,destination],{free:true})};
const sc=m.copyElementStyle(stylDoc,source.id);
assert.ok(m.elementStyleFields(stylDoc,sc,[destination.id]).some(f=>f.key==='childColor'));
const styled=m.pasteElementStyle(stylDoc,sc,[destination.id],['childColor','childOutline','childGradient','childFont']);
const [label,load,nested,unmatched]=m.find(styled.root,destination.id).children;
assert.equal(label.color,'#112233');assert.equal(label.fontFamily,'quantico');assert.equal(label.fontWeight,'bold');
assert.equal(load.color,'#22CC55');assert.deepEqual(load.fillGradient,grad);assert.deepEqual(load.textOutline,ink);assert.equal(load.fontStyle,'italic');
assert.equal(nested.children[0].color,'#4499FF');assert.equal(unmatched.color,'#ABCDEF','mixed unmatched text must not be flattened');
assert.equal(load.id,destination.children[1].id);assert.equal(load.token,'gpu.load');assert.equal(load.positionLocked,true);assert.equal(load.freeY,-12);assert.equal(load.freeX,15);assert.deepEqual(load.textSize,{width:120,height:32});
assert.deepEqual(m.find(styled.root,source.id),source);assert.equal(m.find(styled.root,destination.id).background,destination.background);m.validate(styled);
assert.equal(m.pasteElementStyle(styled,sc,[destination.id],['childColor','childOutline','childGradient','childFont']),styled);
const one=metric('cpu.load',{color:'#18AA88',fillGradient:grad,textOutline:ink,fontFamily:'archivo',fontStyle:'italic',fontWeight:'bold',freeX:-15,freeY:70});
const custom=metric('custom.text',{customText:{...m.textDefault(),content:'Do not overwrite',size:37,opacity:60},freeX:95,freeY:-8,width:220,height:22});
const target=metric('fps.value',{freeX:60,freeY:38,textSize:{width:93,height:31},positionLocked:true});
const graph=metric('graph',{width:120,height:30,graphPresentation:{...m.graphDefault('graph'),style:'line',thickness:2.5,history:30},graphStrokeGradient:grad});
const fg=metric('graph.framegen',{width:200,height:45,graphPresentation:{...m.graphDefault('graph.framegen'),style:'area',history:60,maxFps:180}});
const indicator=metric('indicator.cpu.load',{indicator:{...m.indicatorSettings('indicator.cpu.load'),thickness:12,trackColor:'#123456',gradient:{colors:['#FF0000','#0000FF'],reverse:true}},fillGradient:grad});
const targetIndicator=metric('indicator.gpu.temp',{indicator:{...m.indicatorSettings('indicator.gpu.temp'),shape:'ring',min:20,max:90,thresholds:[{value:65,color:'#AAAAAA'}]},width:90,height:90});
const shape=metric('custom.shape',{shape:{...m.shapeDefault(),fill:'gradient',endColor:'#0000FF',angle:36},fillGradient:grad,strokeGradient:grad});
const pathShape=metric('custom.shape',{shape:m.shapeDefault('path'),width:324,height:54,rotation:24});
const individual={...doc,root:group('Overlay',[one,custom,target,graph,fg,indicator,targetIndicator,shape,pathShape],{free:true})};
let ic=m.copyElementStyle(individual,one.id);assert.equal(m.canPasteElementStyle(individual,graph.id,ic),false);
const i=m.pasteElementStyle(individual,ic,[custom.id,target.id,graph.id],['color','fillGradient','textOutline','fontFamily','fontStyle','fontWeight']);
for(const dest of [custom,target]){
 const n=m.find(i.root,dest.id);assert.deepEqual(n,{...dest,color:one.color,fillGradient:grad,textOutline:ink,fontFamily:'archivo',fontStyle:'italic',fontWeight:'bold'});
 assert.notEqual(n.fillGradient,one.fillGradient);
}
assert.deepEqual(m.find(i.root,graph.id),graph);m.validate(i);
const gc=m.copyElementStyle(i,graph.id),gr=m.pasteElementStyle(i,gc,[fg.id],['graphStyle','graphThickness','graphStrokeGradient']);
assert.deepEqual(m.find(gr.root,fg.id),{...fg,graphStrokeGradient:grad,graphPresentation:{...fg.graphPresentation,style:'line',thickness:2.5}});m.validate(gr);
const nc=m.copyElementStyle(gr,indicator.id),nr=m.pasteElementStyle(gr,nc,[targetIndicator.id],['indicatorGradient','indicatorTrackColor','indicatorThickness']);
assert.deepEqual(m.find(nr.root,targetIndicator.id),{...targetIndicator,fillGradient:grad,indicator:{...targetIndicator.indicator,gradient:indicator.indicator.gradient,trackColor:'#123456',thickness:12}});m.validate(nr);
const shc=m.copyElementStyle(nr,shape.id),shr=m.pasteElementStyle(nr,shc,[pathShape.id],['shapeFill','strokeGradient']);
assert.deepEqual(m.find(shr.root,pathShape.id),{...pathShape,shape:{...pathShape.shape,fill:'gradient',endColor:'#0000FF',angle:36},fillGradient:grad,strokeGradient:grad});m.validate(shr);
// Color is copied as it appeared, including a palette override rather than
// the target's different fallback (global/token defaults).
const psource=metric('fps.value'),pdest=metric('cpu.label');
const palDoc={...doc,root:group('Overlay',[psource,pdest],{free:true})};
const pc=m.copyElementStyle(palDoc,psource.id,{colors:{text:'FFFFFF',fps_value:'F01234'},token_colors:{}});
assert.equal(m.find(m.pasteElementStyle(palDoc,pc,[pdest.id],['color']).root,pdest.id).color,'#F01234');
console.log('PASS matched child paint, effective color, individual metrics / custom text / graphs / indicators / shapes; no geometry or content changes, incompatible targets excluded');
