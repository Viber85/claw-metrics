import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
const errors=[],downloads=[];
const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
const dom=new JSDOM(readFileSync('devlab/public/index.html','utf8'),{url:'https://devlab.test/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.Blob=Blob;w.confirm=()=>true;w.URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:devlab'};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=function(){};w.ResizeObserver=class{observe(){}disconnect(){}};
 // JSDOM has no layout engine. A deterministic fixture measures the legacy
 // draft; real geometry is separately tested in the Chromium migration suite.
 const base=w.HTMLElement.prototype.getBoundingClientRect;
 w.HTMLElement.prototype.getBoundingClientRect=function(){
  if(!this.classList?.contains('hud-node'))return base.call(this);
  const p=this.parentElement?.closest('.hud-node'), i=p?Array.from(p.children).indexOf(this):0,r=p?.getBoundingClientRect()??{left:10,top:10};
  const x=r.left+(p?8+(Number.parseFloat(this.style.marginLeft)||i*120):0),y=r.top+(p?8+(Number.parseFloat(this.style.marginTop)||0):0),width=p?100:350,height=p?32:260;
  return {x,y,left:x,top:y,width,height,right:x+width,bottom:y+height,toJSON(){return this}};
 };}});
const wait=()=>new Promise(r=>setTimeout(r,50));
const {document}=dom.window;
const ready=async()=>{for(let i=0;i<60&&!document.querySelector('.claw-builder');i++)await wait();assert(document.querySelector('.claw-builder'),'Editable Free overlay not ready');};

const button=label=>{const el=[...document.querySelectorAll('button')].find(v=>v.textContent===label);assert(el,'Missing '+label);return el};
try{
 await ready();assert(document.querySelector('[aria-label="DevLab controls"]'),'Missing extended control panels');assert(document.querySelectorAll('.lab-panel').length>=4,'Missing DevLab sections');assert(document.querySelector('[aria-label="Scrollable overlay preview"]'));
 assert(document.querySelectorAll('.hud-node').length>8);
 button('Export JSON').click();await wait();assert.equal(downloads.length,1);
 let design=JSON.parse(await downloads[0].text());assert.equal(design.schema,'claw-overlay-design');assert.equal(design.version,1);assert.equal(design.appearance.fontsize,18);assert.equal(design.layout.root.free,true);
 assert.equal(JSON.parse(dom.window.localStorage.getItem('claw-devlab-design-v1')).schema,'claw-overlay-design');
 button('Vertical').click();await wait();await ready();
 button('Export JSON').click();await wait();design=JSON.parse(await downloads[1].text());assert.equal(design.layout.root.free,true);
 // The browser adapter emits a measured Free document and never offers
 // legacy orientation, automatic flow or classic separator mode controls.
 const allFree=n=>(n.kind!=='group'||n.free===true)&&n.children.every(allFree);
 assert(allFree(design.layout.root));
 assert(!document.querySelector('[aria-label="Orientation"]'));
 assert(!document.querySelector('[aria-label="Group spacing"]'));
 assert(!document.querySelector('[aria-label="Classic HUD orientation"]'));
 const reading=[...document.querySelectorAll('.claw-builder select')].find(el=>[...el.options].some(o=>o.value==='separator'));
 assert(reading);reading.value='separator';reading.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await wait();
 button('+ Reading').click();await wait();
 const orientation=[...document.querySelectorAll('.claw-builder select')].find(el=>el.getAttribute('aria-label')==='Separator orientation'||el.parentElement.textContent.startsWith('Separator orientation'));
 assert(orientation);orientation.value='column';orientation.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await wait();
 button('Export JSON').click();await wait();
 const withLine=JSON.parse(await downloads.at(-1).text());
 assert(withLine.layout.root.children.some(n=>n.token==='separator'&&n.axis==='column'));
 assert.equal(errors.length,0,errors.map(e=>e.message).join('\n'));
 console.log('PASS DevLab integration: actual shared Builder mounts, horizontal/vertical templates, live draft edit, JSON download, local draft and no runtime errors. DOM test; no native controller or visual validation.');
}finally{dom.window.close()}
