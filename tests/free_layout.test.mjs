import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/free-layout';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {group,metric,enableFree,placeFree,nudgeFree,snapFree,validate,move,duplicateElement,resolvePreviewScreen}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const a=metric('fps.value'), c=metric('cpu.load'), root=group('Overlay',[a,c],{axis:'column'});
const l={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,paddingX:10,paddingY:5,root};
const boxes={[root.id]:{x:100,y:100,width:200,height:200},[a.id]:{x:110,y:105,width:30,height:30},[c.id]:{x:140,y:150,width:50,height:25}};
let d=enableFree(l,root.id,boxes);
assert.equal(l.root.free,undefined);assert.equal(d.root.children[1].freeX,30);assert.equal(d.root.children[1].freeY,45);
d=placeFree(d,c.id,200,300);d=nudgeFree(d,c.id,-1,1);
assert.deepEqual([d.root.children[1].freeX,d.root.children[1].freeY],[199,301]);
assert.deepEqual(validate(d),validate(JSON.parse(JSON.stringify(d))));
assert.equal(placeFree(d,c.id,9000,-20).root.children[1].freeY,-20);
const snap=snapFree({x:101,y:54,width:40,height:20},[{x:100,y:50,width:90,height:50}]);
assert.equal(snap.x,100);assert.equal(snap.y,55);
const copied=duplicateElement(d,c.id).layout;assert.equal(copied.root.children[2].freeX,215);
assert.equal(move(d,c.id,root.id,0).root.children[0].freeX,199);
assert.equal(enableFree(d,root.id,{}).root.free,false);
assert.throws(()=>validate({...d,root:{...d.root,free:'x'}}));
console.log('PASS free layout conversion, movement, snap, layers, duplicate and validation');

// SteamOS's 1×1 CEF screen is not the size of its actual viewport.
assert.deepEqual(resolvePreviewScreen({screen:{width:1,height:1},innerWidth:1920,innerHeight:1200}),{width:1920,height:1200});
assert.deepEqual(resolvePreviewScreen({screen:{width:1,height:800},innerWidth:1280,innerHeight:800}),{width:1280,height:800});
assert.deepEqual(resolvePreviewScreen({screen:{width:1920,height:1200},innerWidth:1280,innerHeight:800}),{width:1920,height:1200});
assert.deepEqual(resolvePreviewScreen({screen:{width:1,height:1},innerWidth:1,innerHeight:1}),{width:1280,height:800});
assert.deepEqual(resolvePreviewScreen(null),{width:1280,height:800});
const nested=group('Group',[metric('cpu.load'),metric('graph',{width:0,height:30})],{axis:'column'});
const deep={...l,anchor:'bottom-right',x:11,y:12,root:group('Overlay',[nested])};
const [loadNode,graphNode]=nested.children;
const measured={
 [deep.root.id]:{x:100,y:100,width:250,height:90},
 [nested.id]:{x:110,y:105,width:200,height:70},
 [loadNode.id]:{x:110,y:105,width:35,height:22},
 [graphNode.id]:{x:110,y:135,width:200,height:30},
};
const {convertMeasuredFree}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const migrated=convertMeasuredFree(deep,measured,true);
assert.equal(migrated.root.free,true);assert.equal(migrated.root.children[0].free,true);assert.equal(migrated.anchor,'bottom-right');
assert.equal(migrated.root.children[0].children[1].freeY,30);assert.equal(migrated.root.children[0].children[1].width,200);
assert.ok(!deep.root.free&&!deep.root.children[0].free);
assert.equal(convertMeasuredFree(deep,{},true),deep);
assert.deepEqual(validate(migrated),validate(JSON.parse(JSON.stringify(migrated))));
console.log('PASS measured Free conversion for nested groups, anchors, fitted graph and old layouts.');

const locked=structuredClone(migrated);locked.root.children[0].children[0].positionLocked=true;
assert.equal(validate(locked).root.children[0].children[0].positionLocked,true);
assert.equal(placeFree(locked,loadNode.id,210,310),locked);
assert.equal(nudgeFree(locked,loadNode.id,1,1),locked);
assert.equal(move(locked,loadNode.id,locked.root.id),locked);
const moved=placeFree(locked,nested.id,210,310);
assert.equal(moved.root.children[0].freeX,210);
assert.equal(moved.root.children[0].children[0].positionLocked,true);
assert.equal(moved.root.children[0].children[0].freeX,locked.root.children[0].children[0].freeX);
console.log('PASS locked children resist direct movement yet follow parent groups');
