import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/resize';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {group,metric,find,validate,resizeElement,anchorResize,handleFactors,dimensionFactors,snapResize,touchHandlePositions}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const fps=metric('fps.value',{scale:100,minWidth:20,paddingX:2,freeX:10,freeY:20}),graph=metric('graph',{width:100,height:32,freeX:10,freeY:60}),line=metric('separator',{axis:'column',width:60,height:2,freeX:120,freeY:10});
const nested=group('Nested',[fps,graph,line],{free:true,gap:12,paddingX:4,paddingY:6,freeX:50,freeY:40});
const root=group('Overlay',[nested],{free:true});
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,paddingX:8,paddingY:4,root};
const boxes={[fps.id]:{x:10,y:20,width:24,height:22},[graph.id]:{x:10,y:60,width:100,height:32},[line.id]:{x:120,y:10,width:2,height:60},[nested.id]:{x:50,y:40,width:140,height:100}};
const f=(l,id)=>find(l.root,id);
let d=resizeElement(doc,nested.id,{x:1.5,y:1.5},boxes);
assert.equal(f(d,nested.id).scale,150);assert.equal(f(d,fps.id).scale,100,'inherited font scaled once');
assert.deepEqual([f(d,graph.id).width,f(d,graph.id).height],[150,48]);
assert.deepEqual([f(d,line.id).width,f(d,line.id).height],[90,3]);
assert.deepEqual([f(d,graph.id).freeX,f(d,graph.id).freeY],[15,90]);
assert.equal(f(d,nested.id).gap,18);assert.equal(f(d,nested.id).paddingY,9);
assert.equal(f(d,nested.id).freeX,50,'selected origin remains fixed');
assert.equal(f(doc,graph.id).width,100,'immutable baseline');
assert.deepEqual(validate(d),validate(JSON.parse(JSON.stringify(d))));
d=resizeElement(doc,graph.id,{x:2,y:1},boxes);assert.deepEqual([f(d,graph.id).width,f(d,graph.id).height],[200,32]);
d=resizeElement(doc,line.id,{x:3,y:2},boxes);assert.deepEqual([f(d,line.id).width,f(d,line.id).height],[120,6]);
d=resizeElement(doc,fps.id,{x:2,y:1},boxes);assert.equal(f(d,fps.id).scale,100);assert.equal(f(d,fps.id).minWidth,20);assert.deepEqual(f(d,fps.id).textSize,{width:40,height:22});
d=resizeElement(doc,fps.id,{x:3,y:3},boxes);assert.equal(f(d,fps.id).scale,300);
assert.equal(validate(d).root.children[0].children[0].scale,300);
assert.throws(()=>validate({...d,root:{...d.root,scale:301}}));
assert.equal(resizeElement(doc,fps.id,{x:1,y:1}),doc);
assert.deepEqual(handleFactors({width:100,height:50},'se',100,50),{x:2,y:2});
assert.deepEqual(handleFactors({width:100,height:50},'nw',-100,-50),{x:2,y:2});
assert.deepEqual(handleFactors({width:100,height:50},'e',50,100),{x:1.5,y:1});
assert.deepEqual(dimensionFactors({width:100,height:50},undefined,75,true),{x:1.5,y:1.5});
const snapped=snapResize({x:10,y:10,width:100,height:50},'se',49,24,[{x:160,y:35,width:20,height:20}],5);
assert.equal(snapped.guideX,160);assert.equal(snapped.dy,25);
d=anchorResize(resizeElement(doc,nested.id,{x:1.25,y:1.25},boxes),doc,nested.id,'nw',boxes[nested.id],{width:175,height:125});
assert.deepEqual([f(d,nested.id).freeX,f(d,nested.id).freeY],[15,15]);
const huge=resizeElement(doc,nested.id,{x:99,y:99},boxes);assert.equal(f(huge,nested.id).scale,300);assert.equal(f(huge,graph.id).width,300);validate(huge);
console.log('PASS resize dimensions, group scale and free geometry, aspect ratio, snap, anchoring, bounds and persistence');

// The two touch controls always fit and never overlap in a handheld viewport.
for(const zoom of [.1,.5,1,1.8,3])for(const x of [-10,0,100,680,700])for(const y of [-10,0,100,350,380]){
 const p=touchHandlePositions({x,y,width:25*zoom,height:16*zoom},{width:712,height:400});
 for(const h of Object.values(p)){assert.ok(h.x>=22&&h.x<=690&&h.y>=22&&h.y<=378)}
 assert.ok(Math.abs(p.move.x-p.scale.x)>=48||Math.abs(p.move.y-p.scale.y)>=48);
}
const freeSnap=snapResize({x:10,y:10,width:100,height:50},'se',7,5,[],4,false,{x:2,y:1});
assert.deepEqual([freeSnap.guideX,freeSnap.guideY],[114,65]);
assert.deepEqual([freeSnap.dx,freeSnap.dy],[4,5]);
console.log('PASS touch handle placement and independent grid-resize snapping');

const locked=structuredClone(doc);f(locked,graph.id).positionLocked=true;
assert.equal(resizeElement(locked,graph.id,{x:2,y:2},boxes),locked);
assert.equal(f(resizeElement(locked,nested.id,{x:2,y:2},boxes),graph.id).positionLocked,true);

// Whole overlay resize matches both editor controls: each child coordinate,
// inherited text scale, graphics and spacing move by one proportional factor.
const gauge=metric('indicator.fps.value',{width:20,height:10,freeX:-15,freeY:30});
const icon=metric('icon.cpu',{width:10,height:10,freeX:60,freeY:-15});
const whole={...doc,root:group('Overlay',[nested,gauge,icon],{free:true,outline:true,outlineWidth:2})};
whole.root.children[0].freeX=-30;
whole.root.children[0].children[1].freeY=-20;
const twice=resizeElement(whole,whole.root.id,{x:2,y:2});
assert.equal(twice.root.scale,200);
assert.equal(twice.root.outlineWidth,4);
assert.equal(twice.paddingX,16);
assert.deepEqual([f(twice,nested.id).freeX,f(twice,nested.id).gap],[-60,24]);
assert.deepEqual([f(twice,fps.id).scale,f(twice,fps.id).minWidth],[100,40]);
assert.deepEqual([f(twice,graph.id).freeY,f(twice,graph.id).width,f(twice,graph.id).height],[-40,200,64]);
assert.deepEqual([f(twice,gauge.id).width,f(twice,gauge.id).height,f(twice,gauge.id).freeX],[40,20,-30]);
assert.deepEqual([f(twice,icon.id).width,f(twice,icon.id).height,f(twice,icon.id).freeY],[20,20,-30]);
assert.deepEqual(validate(twice),validate(JSON.parse(JSON.stringify(twice))));
const small=resizeElement(whole,icon.id,dimensionFactors({width:10,height:10},1,1,false));
assert.deepEqual([f(small,icon.id).width,f(small,icon.id).height],[1,1]);
const tinyGraph=resizeElement(whole,graph.id,dimensionFactors({width:100,height:32},1,1,false));
assert.deepEqual([f(tinyGraph,graph.id).width,f(tinyGraph,graph.id).height],[1,1]);
assert.equal(validate(tinyGraph).root.children[0].children[1].width,1);
console.log('PASS whole overlay scaling, signed nested offsets and 1px geometry');

let stepped=whole;
for(let pct=101;pct<=200;pct++)stepped=resizeElement(stepped,stepped.root.id,{x:pct/stepped.root.scale,y:pct/stepped.root.scale});
assert.equal(stepped.root.scale,200);
assert.ok(Math.abs(stepped.paddingY-8)<.03,'incremental step preserves small paddings');
assert.ok(Math.abs(f(stepped,nested.id).freeX+60)<.03,'incremental step preserves negative coordinates');
assert.ok(Math.abs(f(stepped,graph.id).width-200)<.03);
