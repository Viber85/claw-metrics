import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './src/modular/gradient-spec';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {gradientTypes,gradientDefault,validateGradient,sampleGradient,gradientStops,gradientImage,gradientCss}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const base=gradientDefault('#FF0000','#0000FF');
assert.deepEqual(sampleGradient(base,0),{color:'#FF0000',opacity:100});
assert.deepEqual(sampleGradient(base,50),{color:'#800080',opacity:100});
assert.deepEqual(sampleGradient({...base,reverse:true},100),{color:'#FF0000',opacity:100});
const adjusted={...base,colors:[{position:0,color:'#FF0000',midpoint:25},{position:100,color:'#0000FF'}],
 opacity:[{position:0,opacity:100,midpoint:75},{position:100,opacity:0}],interpolation:'smooth'};
assert.deepEqual(sampleGradient(adjusted,25).color,'#800080');
assert.ok(Math.abs(sampleGradient(adjusted,75).opacity-50)<1e-8);
const expanded=gradientStops({...adjusted,reverse:true});
assert.ok(expanded.some(x=>x.position===75&&x.color==='#800080'));
assert.ok(expanded.some(x=>x.position===25&&Math.abs(x.opacity-50)<1e-8));
assert.equal(expanded[0].color,'#0000FF');
assert.equal(expanded[0].opacity,0);
const valid=validateGradient(adjusted);assert.deepEqual(valid,adjusted);valid.colors[0].color='#FFFFFF';assert.equal(adjusted.colors[0].color,'#FF0000');
assert.equal(validateGradient({...base,colors:[{position:0,color:'#abcDEF'},{position:100,color:'#123456'}]}).colors[0].color,'#abcDEF');
for(const broken of [
 {type:'bad'}, {colors:[]},{colors:[{position:0,color:'red'},{position:100,color:'#0000FF'}]},
 {colors:[{position:0,color:'#FF0000'},{position:0,color:'#FFFF00'},{position:100,color:'#0000FF'}]},
 {colors:[{position:0,color:'#FF0000',midpoint:0},{position:100,color:'#0000FF'}]},
 {opacity:[{position:0,opacity:100},{position:100,opacity:Infinity}]},{opacity:[{position:1,opacity:100},{position:100,opacity:0}]},
 {angle:361},{scale:0},{aspect:24.9},{aspect:401},{aspect:null},{aspect:Infinity},{offsetX:-101},{reverse:1},{repeat:null},{dither:'true'},{interpolation:'bad'}
])assert.throws(()=>validateGradient({...base,...broken}));
for(const type of gradientTypes){
 const g={...base,type,angle:35,repeat:true,offsetY:8,scale:70};
 const url=gradientImage(g,300,120,7);
 assert.match(url,/^data:image\/svg\+xml,/);
 const code=decodeURIComponent(url.slice(url.indexOf(',')+1));
 assert.ok(!/NaN|Infinity|undefined/.test(code));
 assert.ok(code.includes('viewBox="-7 -7 314 134"'));
 assert.equal(gradientCss(g,300,120),'url("'+gradientImage(g,300,120)+'")');
 assert.equal(gradientImage(g,300,120,7),url);
}
for(const type of ['radial','diamond']){
 const original={...base,type,angle:0,scale:100},stretched={...original,aspect:200};
 assert.equal(validateGradient(stretched).aspect,200);
 const svg=decodeURIComponent(gradientImage(stretched,200,100));
 assert.match(svg,/scale\(100 100\)/);
 assert.match(decodeURIComponent(gradientImage(original,200,100)),/scale\(100 50\)/);
 assert.equal(gradientImage({...original,aspect:100},200,100),gradientImage(original,200,100));
}
assert.equal(gradientImage({...base,aspect:200},200,100),gradientImage(base,200,100));
console.log('PASS advanced gradient: strict stops, independent opacity, midpoint, reverse, all five geometries, safe image/cache');
