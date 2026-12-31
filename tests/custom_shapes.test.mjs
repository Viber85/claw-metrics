import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/custom-shapes';export * from './src/modular/resize';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {group,metric,find,validate,shapeDefault,shapes,creatableShapes,primitiveNodes,pathData,shapePathData,roundedPathData,shapeCornerRadius,customTransform,corner,insertNode,bendSegment,segmentPoint,moveNode,deleteNode,setNodeMode,setHandle,snapPoint,resizeElement}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const rect=primitiveNodes(shapeDefault('rectangle'),240,100);
assert.equal(rect.length,4);assert.match(pathData(rect,true),/Z$/);
assert.deepEqual(creatableShapes,['rectangle','ellipse','triangle','line']);
assert.equal(shapeCornerRadius(shapeDefault('rectangle')),0);
assert.equal(shapeCornerRadius(shapeDefault('rounded')),12);
assert.equal(shapePathData(shapeDefault('rectangle'),240,100),pathData(rect,true));
for(const kind of ['rounded','slanted']){const legacy=shapeDefault(kind);assert.equal(shapePathData(legacy,240,100),pathData(primitiveNodes(legacy,240,100),legacy.closed));}
const rounded=shapePathData({...shapeDefault('rectangle'),cornerRadius:20},200,100);
assert.match(rounded,/^M 100 0 L 900 0 C /);assert.equal((rounded.match(/ C /g)||[]).length,4);
assert.ok(rounded.includes('1000 200'),'A 20px radius is measured in physical pixels on a 2:1 box');
assert.notEqual(shapePathData({...shapeDefault('triangle'),cornerRadius:20},200,100),shapePathData(shapeDefault('triangle'),200,100));
assert.equal(shapePathData({...shapeDefault('ellipse'),cornerRadius:20},200,100),shapePathData(shapeDefault('ellipse'),200,100));
const bent=[corner(0,0),corner(1000,0),corner(1000,1000)],copy=structuredClone(bent);
const openRounded=roundedPathData(bent,false,200,100,20);
assert.match(openRounded,/^M 0 0 L 900 0 C /);assert.match(openRounded,/L 1000 1000$/);
assert.deepEqual(bent,copy,'Render-time rounding must not rewrite path nodes');
const curved=[{...corner(0,0),outgoing:{x:400,y:140}},{...corner(1000,0),incoming:{x:800,y:0}},corner(1000,1000)];
const before=structuredClone(curved),curvedFillet=roundedPathData(curved,false,200,100,20);
assert.equal((curvedFillet.match(/ C /g)||[]).length,2,'Rounded corner adjacent to a Bézier curve retains its curve');
assert.deepEqual(curved,before,'Original Bézier handles are preserved');
const smoothed=curved.map((p,i)=>i===1?{...p,mode:'smooth'}:p);
assert.equal(roundedPathData(smoothed,false,200,100,20),pathData(smoothed,false),'Smooth nodes are excluded from rounding');
assert.ok(!/NaN|Infinity|undefined/.test(shapePathData({...shapeDefault('triangle'),cornerRadius:500},1,1)));
assert.equal(customTransform(30,-20),'rotate(30deg) skewX(-20deg)');
assert.equal(customTransform(0,0),undefined);
const five=insertNode(rect,0,.5,true);assert.equal(five.length,5);assert.deepEqual(five[1],corner(500,0));
const moved=moveNode(five,1,{x:500,y:250});assert.equal(moved[1].y,250);
assert.deepEqual(deleteNode(moved,1,true),rect);
assert.equal(deleteNode([corner(0,0),corner(1000,0),corner(0,1000)],1,true).length,3);
const smooth=setNodeMode(moved,1,'smooth',true);assert.ok(smooth[1].outgoing&&smooth[1].incoming);assert.match(pathData(smooth,true),/C /);
const symmetric=setHandle(setNodeMode(moved,1,'symmetric',true),1,'outgoing',{x:700,y:350});assert.deepEqual(symmetric[1].incoming,{x:300,y:150});
const curve=bendSegment(rect,0,{x:500,y:250},true);
assert.equal(Math.round(segmentPoint(curve[0],curve[1],.5).y),250);
const split=insertNode(curve,0,.4,true);
for(let t=0;t<=1;t+=.05){
 const original=segmentPoint(curve[0],curve[1],t);
 const next=t<.4?segmentPoint(split[0],split[1],t/.4):segmentPoint(split[1],split[2],(t-.4)/.6);
 assert.ok(Math.hypot(original.x-next.x,original.y-next.y)<1e-8);
}
assert.deepEqual(snapPoint({x:503,y:461},200,100,20,true),{x:500,y:400});
assert.deepEqual(snapPoint({x:503,y:461},200,100,20,false),{x:503,y:461});
for(const kind of shapes){
 const n=metric('custom.shape',{shape:shapeDefault(kind),width:300,height:500});
 const layout={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:group('HUD',[n],{free:true})};
 const valid=validate(layout);assert.deepEqual(validate(JSON.parse(JSON.stringify(valid))),valid);
 const d=pathData(primitiveNodes(n.shape,n.width,n.height),n.shape.closed);assert(!/NaN|Infinity|undefined/.test(d));
 const scaled=resizeElement(layout,n.id,{x:2,y:2});assert.equal(find(scaled.root,n.id).width,600);assert.equal(find(scaled.root,n.id).height,1000);
}
const shaped=metric('custom.shape',{skew:-45,rotation:20,shape:{...shapeDefault('line'),lineCap:'butt',cornerRadius:17}});
const sl={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:group('HUD',[shaped])};
assert.deepEqual(validate(sl).root.children[0].shape,shaped.shape);
assert.equal(validate(sl).root.children[0].skew,-45);
assert.equal(find(resizeElement(sl,shaped.id,{x:2,y:2}).root,shaped.id).shape.cornerRadius,34);
for(const bad of [{skew:45.1},{shape:{...shaped.shape,cornerRadius:501}},{shape:{...shaped.shape,lineCap:'square'}}])assert.throws(()=>validate({...sl,root:group('HUD',[{...shaped,...bad}])}));
const text=metric('custom.text',{fontFamily:'tomorrow',fontStyle:'italic',skew:30,customText:{content:'<svg> 😀',size:24,spacing:2,opacity:80,alignment:'left'}});
const l={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:group('HUD',[text])};assert.equal(validate(l).root.children[0].customText.content,text.customText.content);assert.equal(validate(l).root.children[0].skew,30);
assert.equal(find(resizeElement(l,text.id,{x:2,y:2}).root,text.id).customText.size,48);
for(const corrupt of [{kind:'path',nodes:[corner(0,0)]},{kind:'path',nodes:[corner(0,0),corner(1,1),corner(3000,0)]},{kind:'path',nodes:Array(65).fill(corner(0,0))},{kind:'path',nodes:[corner(0,0),corner(1,1),{...corner(2,2),incoming:{x:Infinity,y:0}}]}]){
 const n=metric('custom.shape',{shape:{...shapeDefault(),...corrupt}});
 assert.throws(()=>validate({...l,root:group('HUD',[n])}));
}
console.log('PASS custom shapes: all primitives, point insertion/deletion, exact curve subdivision, bend, handles, snap, text, validation and resize');
