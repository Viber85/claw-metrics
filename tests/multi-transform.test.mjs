import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/multi-transform';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {group,metric,find,validate,multiTransformBox,multiTransformPeers,moveSelectionBy,scaleSelection,selectionFactors,snapSelectionMove}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const fps=metric('fps.value',{freeX:-10,freeY:10,minWidth:20,paddingX:2});
const graph=metric('graph',{width:100,height:32,freeX:4,freeY:40});
const g=group('CPU',[fps,graph],{free:true,freeX:100,freeY:100,paddingY:4,gap:12});
const loose=metric('custom.shape',{freeX:300,freeY:180,width:40,height:30});
const inner=metric('cpu.temp',{freeX:5,freeY:10});
const parent=group('Other',[inner],{free:true,freeX:500,freeY:200});
const locked=metric('ram.value',{freeX:600,freeY:300,positionLocked:true});
const doc=validate({schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root:group('Overlay',[g,loose,parent,locked],{free:true})});
const bxs={
 [doc.root.id]:{x:10,y:15,width:700,height:400},
 [g.id]:{x:110,y:115,width:104,height:80},
 [fps.id]:{x:100,y:129,width:24,height:22},
 [graph.id]:{x:114,y:159,width:100,height:32},
 [loose.id]:{x:310,y:195,width:40,height:30},
 [parent.id]:{x:510,y:215,width:60,height:45},
 [inner.id]:{x:515,y:225,width:45,height:25},
 [locked.id]:{x:610,y:315,width:50,height:25},
};
const f=(l,id)=>find(l.root,id),ids=[g.id,loose.id];
assert.deepEqual(multiTransformBox(doc,ids,bxs),{x:100,y:115,width:250,height:110});
assert.equal(multiTransformBox(doc,[g.id,fps.id],bxs),null);
assert.equal(multiTransformBox(doc,[g.id,locked.id],bxs),null);
assert.equal(multiTransformBox(doc,[g.id,'missing'],bxs),null);
assert.equal(multiTransformBox(doc,[g.id],bxs),null);
assert.deepEqual(multiTransformPeers(doc,ids,bxs),[bxs[parent.id],bxs[inner.id],bxs[locked.id]]);
const moved=moveSelectionBy(doc,ids,-35,42);
assert.deepEqual([f(moved,g.id).freeX,f(moved,loose.id).freeX],[65,265]);
assert.deepEqual([f(moved,g.id).freeY,f(moved,loose.id).freeY],[142,222]);
assert.deepEqual(f(moved,g.id).children,f(doc,g.id).children);
assert.deepEqual(f(moved,parent.id),f(doc,parent.id));
assert.deepEqual(f(moved,locked.id),f(doc,locked.id));
const clamped=moveSelectionBy(doc,ids,10000,-10000);
assert.equal(f(clamped,loose.id).freeX,2000);
assert.equal(f(clamped,g.id).freeY,-2000);
assert.equal(f(clamped,loose.id).freeX-f(clamped,g.id).freeX,200);
assert.equal(f(clamped,loose.id).freeY-f(clamped,g.id).freeY,80);
const scaled=scaleSelection(doc,ids,bxs,{x:2,y:2},true);
assert.equal(f(scaled,g.id).scale,200);
assert.deepEqual([f(scaled,g.id).freeX,f(scaled,g.id).freeY],[110,100],'negative child extents fix the shared near edge');
assert.deepEqual([f(scaled,loose.id).freeX,f(scaled,loose.id).freeY],[510,260]);
assert.deepEqual([f(scaled,loose.id).width,f(scaled,loose.id).height],[80,60]);
assert.deepEqual([f(scaled,graph.id).width,f(scaled,graph.id).height],[200,64]);
assert.deepEqual([f(scaled,fps.id).freeX,f(scaled,fps.id).scale],[-20,100],'inherited text scales only once');
assert.deepEqual(f(scaled,parent.id),f(doc,parent.id));
assert.deepEqual(f(scaled,locked.id),f(doc,locked.id));
assert.deepEqual(validate(scaled),validate(JSON.parse(JSON.stringify(scaled))));
const deform=scaleSelection(doc,ids,bxs,{x:2,y:1},false);
assert.deepEqual(f(deform,fps.id).textSize,{width:40,height:22},'nested text really stretches');
assert.deepEqual([f(deform,graph.id).width,f(deform,graph.id).height],[200,32]);
assert.deepEqual([f(deform,loose.id).width,f(deform,loose.id).height],[80,30]);
assert.equal(f(deform,loose.id).freeY,180);
validate(deform);
const across=[inner.id,loose.id],cross=scaleSelection(doc,across,bxs,{x:2,y:2},true);
assert.equal(f(cross,parent.id).freeX,500,'parent is neither resized nor moved');
assert.equal(f(cross,parent.id).scale,100);
assert.equal(f(cross,inner.id).freeX,210,'physical offset converted back to its own parent coordinates');
assert.equal(f(cross,inner.id).freeY,40);
assert.deepEqual([f(cross,loose.id).freeX,f(cross,loose.id).freeY],[300,180]);
assert.deepEqual(f(cross,g.id),f(doc,g.id));
assert.deepEqual(selectionFactors(doc,ids,bxs,{x:99,y:99},true),{x:3,y:3},'common ratio saturates as one unit');
const huge=scaleSelection(doc,ids,bxs,{x:99,y:99},true);
assert.equal(f(huge,g.id).scale,300);
assert.equal(f(huge,loose.id).width,120);
assert.equal(f(huge,loose.id).freeX,720);
assert.equal(scaleSelection(doc,ids,bxs,{x:1,y:1}),doc);
assert.equal(scaleSelection(doc,[g.id,fps.id],bxs,{x:2,y:2}),doc);
assert.equal(scaleSelection(doc,[g.id,locked.id],bxs,{x:2,y:2}),doc);
assert.equal(f(doc,g.id).scale,100,'original remains immutable');
const snap=snapSelectionMove({x:10,y:10,width:100,height:50},49,0,[{x:160,y:30,width:20,height:30}],5,{x:0,y:0});
assert.equal(snap.dx,50);assert.equal(snap.guideX,160);
console.log('PASS shared rendered extents, move, common bounds, proportional/deformed scaling, cross-parent positions, selection locks and immutable atomic transforms');
