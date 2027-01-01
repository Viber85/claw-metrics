import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/align';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {group,metric,arrangeGroups,selectableGroup}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const a=group('CPU',[metric('cpu.load',{freeX:4,positionLocked:true})],{free:true,freeX:20,freeY:90}),b1=group('GPU',[metric('gpu.load')],{free:true,freeX:100,freeY:15}),c=group('RAM',[metric('ram.value')],{free:true,freeX:60,freeY:150}),locked=group('Locked',[metric('fps.value')],{freeX:300,freeY:100,positionLocked:true});
const root=group('Overlay',[a,b1,c,locked],{free:true}),l={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,root},ids=[a.id,b1.id,c.id];
const boxes={[a.id]:{x:120,y:190,width:40,height:30},[b1.id]:{x:200,y:115,width:80,height:40},[c.id]:{x:160,y:250,width:50,height:20}};
const run=op=>arrangeGroups(l,ids,boxes,op).layout.root.children;
const coords=(nodes,axis)=>nodes.slice(0,3).map(n=>n[axis==='x'?'freeX':'freeY']);
assert.deepEqual(coords(run({align:'left'}),'x'),[20,20,20]);
assert.deepEqual(coords(run({align:'right'}),'x'),[140,100,130]);
assert.deepEqual(coords(run({align:'center-x'}),'x'),[80,60,75]);
assert.deepEqual(coords(run({align:'top'}),'y'),[15,15,15]);
assert.deepEqual(coords(run({align:'bottom'}),'y'),[140,130,150]);
assert.deepEqual(coords(run({align:'center-y'}),'y'),[78,73,83]);
assert.deepEqual(coords(run({axis:'x',gap:24}),'x'),[20,158,84]);
assert.deepEqual(coords(run({axis:'y',gap:24}),'y'),[79,15,133]);
const result=run({axis:'y',gap:24});assert.deepEqual(result[0].children,a.children);assert.deepEqual(result[3],locked);assert.equal(a.freeY,90);
assert.equal(selectableGroup(l,locked),false);
assert.equal(arrangeGroups(l,[a.id,locked.id],boxes,{align:'left'}).layout,l);
assert.equal(arrangeGroups(l,ids,boxes,{axis:'x',gap:2000}).layout,l);
assert.equal(arrangeGroups(l,ids,{}, {align:'left'}).layout,l);
assert.equal(arrangeGroups(l,[a.id],boxes,{align:'left'}).layout,l);
assert.equal(arrangeGroups(l,[a.id,a.children[0].id],boxes,{align:'left'}).layout,l);
assert.equal(arrangeGroups(l,[a.id,b1.id],boxes,{axis:'x',gap:-1}).layout,l);
console.log('PASS six align directions, exact spacing for unequal groups, order, locked descendants, locked groups, missing measurements and atomic bounds');

// Keyed spacing preserves the chosen object's authored X and Y, including
// negative coordinates, and moves only selected siblings.
const loose=metric('fps.value',{freeX:-60,freeY:-30});
const keyedGroup=group('Key',[metric('gpu.load',{positionLocked:true})],{free:true,freeX:12,freeY:20});
const far=metric('ram.value',{freeX:140,freeY:100});
const untouched=metric('battery.value',{freeX:40,freeY:42});
const keyRoot=group('Overlay',[far,loose,untouched,keyedGroup],{free:true});
const keyDoc={...l,root:keyRoot};
const keyIds=[far.id,loose.id,keyedGroup.id];
const keyBoxes={
 [far.id]:{x:140,y:100,width:80,height:20},
 [loose.id]:{x:-60,y:-30,width:37,height:11},
 [keyedGroup.id]:{x:12,y:20,width:55,height:30},
};
const keyed=op=>arrangeGroups(keyDoc,keyIds,keyBoxes,op);
const byId=(layout,id)=>layout.root.children.find(n=>n.id===id);
const h=keyed({axis:'x',gap:9,keyId:keyedGroup.id});
assert.equal(h.error,undefined);
assert.equal(byId(h.layout,loose.id).freeX,-34);
assert.equal(byId(h.layout,far.id).freeX,76);
assert.deepEqual(byId(h.layout,keyedGroup.id),keyedGroup);
assert.deepEqual(byId(h.layout,untouched.id),untouched);
assert.equal(byId(h.layout,far.id).freeY,100);
assert.equal(byId(h.layout,loose.id).freeY,-30);
const v=keyed({axis:'y',gap:7,keyId:keyedGroup.id});
assert.equal(byId(v.layout,loose.id).freeY,2);
assert.equal(byId(v.layout,far.id).freeY,57);
assert.deepEqual(byId(v.layout,keyedGroup.id),keyedGroup);
assert.equal(keyed({axis:'x',gap:9,keyId:far.id}).layout,keyDoc); // Locked descendant cannot move.
assert.equal(keyed({axis:'x',gap:9,keyId:untouched.id}).layout,keyDoc);
assert.equal(keyed({axis:'x',gap:2000,keyId:keyedGroup.id}).layout,keyDoc);
const endpoints=structuredClone(keyDoc);
byId(endpoints,keyedGroup.id).children[0].positionLocked=false;
const endResult=arrangeGroups(endpoints,keyIds,keyBoxes,{axis:'x',gap:9,keyId:far.id});
assert.equal(byId(endResult.layout,far.id).freeX,140);
assert.equal(byId(endResult.layout,keyedGroup.id).freeX,76);
assert.equal(byId(endResult.layout,loose.id).freeX,30);
const startResult=arrangeGroups(endpoints,keyIds,keyBoxes,{axis:'x',gap:9,keyId:loose.id});
assert.equal(byId(startResult.layout,loose.id).freeX,-60);
assert.equal(byId(startResult.layout,keyedGroup.id).freeX,-14);
assert.equal(byId(startResult.layout,far.id).freeX,50);
const lockDoc=structuredClone(endpoints);
byId(lockDoc,keyedGroup.id).positionLocked=true;
assert.equal(arrangeGroups(lockDoc,keyIds,keyBoxes,{axis:'x',gap:9}).layout,lockDoc);
const lockedKey=arrangeGroups(lockDoc,keyIds,keyBoxes,{axis:'x',gap:9,keyId:keyedGroup.id});
assert.equal(lockedKey.error,undefined);
assert.deepEqual(byId(lockedKey.layout,keyedGroup.id),byId(lockDoc,keyedGroup.id));
assert.equal(arrangeGroups(lockDoc,keyIds,keyBoxes,{axis:'x',gap:9,keyId:far.id}).layout,lockDoc);
console.log('PASS key distribution: middle/end/start, negative/mixed coordinates, unchanged key and unselected, locks and atomic bounds');

// Equal gaps between two fixed outer objects: exact position and sizes,
// unequal widths, spatial order independent of selection order, both axes.
const outerA=metric('cpu.load',{freeX:-100,freeY:-30});
const innerB=metric('gpu.load',{freeX:10,freeY:30});
const innerC=group('C',[metric('ram.value')],{free:true,freeX:70,freeY:70});
const outerD=metric('fps.value',{freeX:180,freeY:160});
const excluded=metric('battery.value',{freeX:20,freeY:100});
const spanLayout={...l,root:group('Overlay',[outerD,innerB,excluded,outerA,innerC],{free:true})};
const spanIds=[innerC.id,outerD.id,outerA.id,innerB.id];
const spanBoxes={[outerA.id]:{x:100,y:70,width:20,height:30},[innerB.id]:{x:210,y:130,width:50,height:12},[innerC.id]:{x:270,y:170,width:30,height:38},[outerD.id]:{x:380,y:260,width:30,height:10}};
for(const [axis,expected] of [['x',[-20,90]],['y',[37,85]]]){
 const result=arrangeGroups(spanLayout,spanIds,spanBoxes,{axis,between:true});
 assert.equal(result.error,undefined);
 const prop=axis==='x'?'freeX':'freeY',other=axis==='x'?'freeY':'freeX';
 for(const n of [outerA,outerD,excluded])assert.deepEqual(byId(result.layout,n.id),n);
 for(const [i,n] of [innerB,innerC].entries()){
  assert.equal(byId(result.layout,n.id)[prop],expected[i]);assert.equal(byId(result.layout,n.id)[other],n[other]);
 }
 assert.deepEqual(result.layout.root.children.map(n=>n.id),spanLayout.root.children.map(n=>n.id));
}
assert.equal(arrangeGroups(spanLayout,[outerA.id,outerD.id],spanBoxes,{axis:'x',between:true}).layout,spanLayout);
assert.equal(arrangeGroups(spanLayout,spanIds,{...spanBoxes,[innerB.id]:{...spanBoxes[innerB.id],width:190},[innerC.id]:{...spanBoxes[innerC.id],width:120}},{axis:'x',between:true}).layout,spanLayout);
const lockedSpan=structuredClone(spanLayout);
byId(lockedSpan,outerA.id).positionLocked=true;byId(lockedSpan,outerD.id).positionLocked=true;
assert.equal(arrangeGroups(lockedSpan,spanIds,spanBoxes,{axis:'x',between:true}).error,undefined);
byId(lockedSpan,innerB.id).positionLocked=true;
assert.equal(arrangeGroups(lockedSpan,spanIds,spanBoxes,{axis:'x',between:true}).layout,lockedSpan);
console.log('PASS equal spacing between fixed endpoints, unequal sizes, spatial order, negative coordinates, both axes, insufficient space, locks and untouched objects');


// Lower outer edge is not necessarily the object with the lowest TOP.
// Reproduce a taller graph/shape that extends below the last short metric.
const top=metric('custom.shape',{freeX:10,freeY:0}),tall=metric('graph',{freeX:30,freeY:100}),short=metric('custom.text',{freeX:20,freeY:140});
const overlap={...l,root:group('Overlay',[short,tall,top],{free:true})};
const overlapBoxes={[top.id]:{x:20,y:10,width:20,height:30},[tall.id]:{x:40,y:110,width:50,height:180},[short.id]:{x:30,y:150,width:20,height:20}};
const vertical=arrangeGroups(overlap,[short.id,tall.id,top.id],overlapBoxes,{axis:'y',between:true});
assert.equal(vertical.error,undefined,'Actual bottom edge must fix the tall object, not the last top');
assert.deepEqual(byId(vertical.layout,top.id),top);
assert.deepEqual(byId(vertical.layout,tall.id),tall);
assert.equal(byId(vertical.layout,short.id).freeY,55); // 25px clear gap on each side.
assert.equal(byId(vertical.layout,short.id).freeX,20);
console.log('PASS actual bottom-edge anchor with vertically overlapping unequal heights');

// Negative children extend past the group's own CSS box. The model's
// original Y remains the group's origin; move by the measured edge delta.
const protruding=metric('custom.shape',{freeY:-15,width:20,height:30}),nested=group('Negative child',[protruding],{free:true,freeY:70});
const groupCase={...l,root:group('Overlay',[top,nested,tall],{free:true})};
const groupRects={[top.id]:{x:20,y:10,width:20,height:30},[nested.id]:{x:20,y:80,width:30,height:25},[protruding.id]:{x:20,y:65,width:20,height:30},[tall.id]:{x:40,y:110,width:50,height:180}};
const nestedResult=arrangeGroups(groupCase,[top.id,nested.id,tall.id],groupRects,{axis:'y',between:true});
assert.equal(nestedResult.error,undefined);
assert.equal(byId(nestedResult.layout,nested.id).freeY,60); // measured group top goes from 65 to 55.
assert.deepEqual(byId(nestedResult.layout,nested.id).children,nested.children);
assert.deepEqual(byId(nestedResult.layout,top.id),top);
assert.deepEqual(byId(nestedResult.layout,tall.id),tall);
console.log('PASS negative descendant extent and authored offset preservation');

// Align an individual metric against the current content box of its parent.
const solo=metric('graph',{freeX:-10,freeY:32,width:80,height:20});
const soloOwner=group('Padded',[solo],{free:true,paddingLeft:12,paddingRight:8,paddingTop:6,paddingBottom:14});
const soloLayout={...l,root:group('Overlay',[soloOwner],{free:true})};
const soloRects={[soloOwner.id]:{x:100,y:200,width:250,height:150},[solo.id]:{x:102,y:238,width:80,height:20}};
for(const [align,axis,expected] of [['left','freeX',0],['center-x','freeX',75],['right','freeX',150],['top','freeY',0],['center-y','freeY',55],['bottom','freeY',110]]){
 const outcome=arrangeGroups(soloLayout,[solo.id],soloRects,{align});
 assert.equal(outcome.error,undefined);
 assert.equal(outcome.layout.root.children[0].children[0][axis],expected,align);
}
assert.equal(arrangeGroups(soloLayout,[solo.id],soloRects,{axis:'x',between:true}).layout,soloLayout);
console.log('PASS single selected metric aligns to parent content edges and centers on both axes');
