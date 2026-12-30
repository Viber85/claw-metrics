import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/MetricIndicator';export * from './src/modular/resize';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false,jsx:'automatic'});
const {metric,group,validate,find,isIndicator,indicatorCatalog,indicatorSources,indicatorSettings,indicatorShapes,indicatorDimensions,indicatorVisual,gradientColor,indicatorValue,segmentGeometry,resizeElement,duplicateElement}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
assert.equal(Object.keys(indicatorCatalog).length,18);
assert.equal(Object.keys(indicatorSources).length,Object.keys(indicatorCatalog).length);
let nodes=Object.keys(indicatorCatalog).map(t=>metric(t));assert.ok(nodes.every(n=>n.width===96&&n.height===16&&isIndicator(n.token)));
assert.ok(!isIndicator('indicator.fake'));
const node=nodes.find(n=>n.token==='indicator.gpu.load');node.indicator.thresholds=[{value:70,color:'#D7A642'},{value:90,color:'#EB5757'}];
const doc={schema:'claw-modular-layout',version:1,anchor:'top-left',x:0,y:0,root:group('HUD',[node],{free:true})};
const id=node.id;
for(const shape of indicatorShapes){
 const n={...node,...indicatorDimensions(shape),indicator:{...node.indicator,shape}};
 const low=indicatorVisual(n,'46%','#C0CACC'),high=indicatorVisual(n,'81%','#C0CACC'),missing=indicatorVisual(n,'--','#C0CACC');
 assert.equal(low.fraction,.46);assert.equal(low.color,'#C0CACC');assert.equal(high.fraction,.81);assert.equal(high.color,'#D7A642');
 assert.equal(indicatorVisual(n,'99%','#C0CACC').color,'#EB5757');assert.equal(missing.fraction,null);
 assert.equal(indicatorVisual(n,'0%','#C0CACC').fraction,0);assert.equal(indicatorVisual(n,'100%','#C0CACC').fraction,1);
 assert.ok(low.t<=Math.min(n.width,n.height));if(shape==='ring'||shape==='semicircle')assert.ok(low.radius>0);
 validate({...doc,root:{...doc.root,children:[n]}});
}
assert.equal(indicatorValue('indicator.cpu.temp','122°F'),50);
assert.equal(indicatorValue('indicator.ram.value','12.6 GiB'),12.6);
assert.equal(indicatorValue('indicator.battery.power','Total PWR 12.5 W'),12.5);
assert.equal(indicatorValue('indicator.tdp.reading','28W'),28);
for(const value of ['--','0°C','-1°C','NaN','999°C'])assert.equal(indicatorValue('indicator.cpu.temp',value),null);
for(const value of ['x100%','100foo%','101%','NaN%','--','-1%'])assert.equal(indicatorValue('indicator.gpu.load',value),null);
assert.equal(indicatorVisual({...node,indicator:{...node.indicator,min:20,max:80,thresholds:[]}},'99%','#FFF').fraction,1);
assert.equal(indicatorVisual({...node,indicator:{...node.indicator,min:20,max:80,thresholds:[]}},'12%','#FFF').fraction,0);
const scaled=resizeElement(doc,id,{x:2,y:2});
assert.equal(find(scaled.root,id).width,192);assert.equal(find(scaled.root,id).height,32);
assert.equal(find(scaled.root,id).indicator.thickness,16);
assert.deepEqual(validate(scaled),validate(JSON.parse(JSON.stringify(scaled))));
const dup=duplicateElement(doc,id);assert.deepEqual(dup.layout.root.children[1].indicator,node.indicator);
for(const config of [{...node.indicator,min:100},{...node.indicator,shape:'bad'},{...node.indicator,trackColor:''},{...node.indicator,thresholds:[{value:91,color:'#FFFFFF'},{value:90,color:'#000000'}]}])
 assert.throws(()=>validate({...doc,root:{...doc.root,children:[{...node,indicator:config}]}}));
assert.throws(()=>validate({...doc,root:{...doc.root,children:[{...node,width:0}]}}));
for(const shape of ['segmented','radial-segments']){
 const n={...node,...indicatorDimensions(shape),indicator:{...node.indicator,shape,segmentCount:16,segmentGap:2,rounded:false}};
 const doc2={...doc,root:{...doc.root,children:[n]}};
 assert.deepEqual(validate(doc2).root.children[0].indicator,n.indicator);
 for(const [fraction,lit] of [[null,0],[0,0],[.01,0],[.46,7],[.625,10],[.75,12],[1,16]])assert.equal(segmentGeometry(n,fraction).lit,lit);
 for(const count of [2,16,32])for(const gap of [0,2,24])for(const width of [1,8,72,1000])for(const height of [1,8,72,240])for(const rounded of [false,true]){
   const g=segmentGeometry({...n,width,height,indicator:{...n.indicator,segmentCount:count,segmentGap:gap,thickness:120,rounded}},.75);
   assert.ok(g.width>0&&g.r>0&&g.thickness>0&&g.angularGap<g.angle);
   assert.ok(Math.abs(g.width*count+g.gap*(count-1)-width)<1e-8);
   assert.ok(g.thickness+2*g.r<=Math.min(width,height)+1e-8);
 }
 const scaled=resizeElement(doc2,n.id,{x:2,y:2});
 assert.equal(find(scaled.root,n.id).indicator.segmentCount,16);
 assert.equal(find(scaled.root,n.id).indicator.segmentGap,4);
 for(const config of [{segmentCount:1},{segmentCount:33},{segmentCount:3.5},{segmentGap:-1},{segmentGap:25},{segmentCount:null},{segmentGap:null}]){
  assert.throws(()=>validate({...doc2,root:{...doc2.root,children:[{...n,indicator:{...n.indicator,...config}}]}}));
 }
}
console.log('PASS 18 vector indicator sources, 6 shapes, clamped values, thresholds, missing data, Fahrenheit, independent resize and validation');

for(const shape of ['ring','semicircle']){const n=metric('indicator.fps.value',{width:1,height:1});n.indicator.shape=shape;const v=indicatorVisual(n,'60','#ffffff');assert.ok(v.radius>0&&v.t<1);}

const colors=['#FF0000','#00FF00','#0000FF'];
assert.equal(gradientColor(colors,0),colors[0]);
assert.equal(gradientColor(colors,.25),'#808000');
assert.equal(gradientColor(colors,.5),colors[1]);
assert.equal(gradientColor(colors,1),colors[2]);
assert.equal(gradientColor(colors,.25,true),'#008080');
for(const shape of indicatorShapes){
 const n={...node,...indicatorDimensions(shape),indicator:{...node.indicator,shape,gradient:{colors,reverse:true}}};
 const doc2={...doc,root:{...doc.root,children:[n]}};
 assert.deepEqual(validate(doc2).root.children[0].indicator.gradient,n.indicator.gradient);
 assert.deepEqual(indicatorVisual(n,'46%','#FFFFFF').gradient,n.indicator.gradient);
 assert.equal(indicatorVisual(n,'91%','#FFFFFF').gradient,undefined);
 assert.equal(indicatorVisual(n,'--','#FFFFFF').fraction,null);
 for(const gradient of [null,{}, {colors:['#ffffff'],reverse:false},{colors:['#ffffff','#12345'],reverse:false},{colors:['#ffffff','#000000'],reverse:1}]){
  assert.throws(()=>validate({...doc2,root:{...doc2.root,children:[{...n,indicator:{...n.indicator,gradient}}]}}));
 }
}
console.log('PASS gradient interpolation, reversal, all six shapes, threshold precedence, validated persistence and missing data');
