import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/icon-data';export * from './src/modular/resize';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {metric,group,validate,find,isIcon,metricIcons,resizeElement,duplicateElement}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
assert.equal(Object.keys(metricIcons).length,15);const nodes=Object.keys(metricIcons).map(t=>metric(t));assert.ok(nodes.every(n=>n.width===22&&n.height===22&&isIcon(n.token)));assert.ok(!isIcon('icon.fake'));
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:group('HUD',nodes,{free:true})};
const id=nodes[0].id;
const scaled=resizeElement(doc,id,{x:2,y:2});
assert.equal(find(scaled.root,id).width,44);assert.equal(find(scaled.root,id).height,44);assert.equal(find(scaled.root,id).scale,100);
const box=resizeElement(doc,id,{x:2,y:1});assert.equal(find(box.root,id).width,44);assert.equal(find(box.root,id).height,22);
const huge=resizeElement(doc,id,{x:100,y:100});validate(huge);assert.ok(find(huge.root,id).width<=240);
const grp=resizeElement(doc,doc.root.id,{x:1.5,y:1.5});assert.equal(grp.root.scale,150,'group scale stays editable for icon-only group');assert.equal(grp.root.children[1].width,33);
assert.deepEqual(validate(grp),validate(JSON.parse(JSON.stringify(grp))));
assert.equal(duplicateElement(doc,id).layout.root.children[1].token,nodes[0].token);
for(const [token,shape] of Object.entries(metricIcons)){assert.ok(shape.paths.length&&shape.paths.every(p=>p.length>1&&p.every(q=>q.length===2&&q.every(x=>x>=1&&x<=23))));assert.ok(readFileSync('experiments/native/claw_metric_icons.h','utf8').includes('"'+token+'"'))}
// The approved Segmented Tach (#9): four separated arc segments and one needle.
assert.equal(metricIcons['icon.fps'].paths.length,5);
assert.ok(metricIcons['icon.fps'].paths.slice(0,4).every(path=>path.length===6));
assert.deepEqual(metricIcons['icon.fps'].paths[4],[[12,14],[16.5,8.64]]);
assert.equal(metricIcons['icon.fps'].reading,'fps.label');
assert.throws(()=>validate({...doc,root:{...doc.root,children:[{...nodes[0],width:241}]}}));
const oriented={...doc,root:{...doc.root,children:[{...nodes[0],iconRotation:270,iconFlipX:true,iconFlipY:false},nodes[1]]}};
assert.deepEqual(validate(oriented),oriented);
assert.equal(duplicateElement(oriented,id).layout.root.children[1].iconRotation,270);
for(const [key,value] of [['iconRotation',45],['iconRotation','90'],['iconFlipX',1],['iconFlipY',null]])assert.throws(()=>validate({...oriented,root:{...oriented.root,children:[{...nodes[0],[key]:value}]}}));
console.log('PASS 15 vector symbols, dimensions, independent transform, duplication, group sizing, raw geometry, persistence');
