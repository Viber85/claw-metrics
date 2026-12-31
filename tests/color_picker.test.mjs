import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const raw=new Map();
const module={exports:{}};
runInNewContext(ts.transpileModule(readFileSync('src/components/color-picker.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{
 module,exports:module.exports,
 localStorage:{getItem:k=>raw.get(k)??null,setItem:(k,v)=>raw.set(k,v)},
});
const {normalizeHex,hexToHsv,hexToRgb,hsvToHex,rgbToHex,sanitizeColorPalette,readColorPalette,writeColorPalette,recentColor,COLOR_PALETTE_KEY}=module.exports;
assert.equal(normalizeHex(' #abcdef '),'ABCDEF');
for(const invalid of ['#123','#12345678','rgb(0,1,2)','1234zz',null,{}])assert.equal(normalizeHex(invalid),null);
let seed=12345678;
for(let i=0;i<100000;i++){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 const hex=(seed&0xffffff).toString(16).padStart(6,'0').toUpperCase();
 assert.equal(hsvToHex(hexToHsv(hex)),hex,'HSV round-trip exact: '+hex);
 assert.equal(rgbToHex(hexToRgb(hex)),hex);
}
for(const rgb of ['000000','FFFFFF','FF0000','00FF00','0000FF','808080','010101','000001','FFFFFE'])assert.equal(hsvToHex(hexToHsv(rgb)),rgb);
assert.equal(hexToHsv('000000',{h:226,s:71,v:50}).h,226);
assert.equal(hexToHsv('000000',{h:226,s:71,v:50}).s,71);
assert.equal(hsvToHex({h:360,s:100,v:100}),'FF0000');
const safe=sanitizeColorPalette({recent:['#aabbcc','AABBCC','Bad','ff0000'],saved:Array.from({length:40},(_,i)=>i.toString(16).padStart(6,'0'))});
assert.equal(JSON.stringify(safe.recent),'["AABBCC","FF0000"]');assert.equal(safe.saved.length,24);
writeColorPalette(safe);assert.deepEqual(JSON.parse(raw.get(COLOR_PALETTE_KEY)),JSON.parse(JSON.stringify(readColorPalette())));
const newest=recentColor(safe,'#ff0000');assert.equal(JSON.stringify(newest.recent),'["FF0000","AABBCC"]');
raw.set(COLOR_PALETTE_KEY,'{broken');assert.ok(readColorPalette().saved.length<=24);
console.log('PASS HSV/RGB exact 100k colors, grayscale, hex validation, bounded safe persistent palettes.');
