import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './src/modular/model';export * from './src/modular/selection-group';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {group,metric,find,parent,flatten,validate,canGroupSelection,groupSelectionTargets,groupSelection,reparentElement,reparentTargets}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const a=metric('cpu.load',{freeX:-15.25,freeY:30.5,color:'#abcdef',textAlignment:'right'});
const kept=metric('gpu.load',{freeX:60,freeY:40});
const b1=metric('fps.value',{freeX:20,freeY:40});
const c1=metric('battery.value',{freeX:160,freeY:140});
const left=group('Left',[a,kept],{free:true,freeX:50,freeY:80,scale:150,fontWeight:'bold',paddingLeft:5,paddingTop:6,background:'#345678'});
const right=group('Right',[b1],{free:true,freeX:350,freeY:90,scale:75,paddingLeft:11,paddingTop:16});
const empty=group('Empty',[],{free:true,freeX:200,freeY:100});
const hidden=group('Hidden',[metric('gpu.temp')],{free:true,visible:false});
const locked=group('Locked',[metric('ram.value')],{free:true,positionLocked:true});
const root=group('Overlay',[left,c1,right,empty,hidden,locked],{free:true,scale:125});
const l=validate({schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,paddingLeft:7,paddingTop:9,root});
const get=(d,n)=>find(d.root,n.id);
const boxes={
 [root.id]:{x:100,y:100,width:550,height:350},
 [left.id]:{x:157,y:189,width:200,height:100},
 [right.id]:{x:457,y:199,width:150,height:150},
 [empty.id]:{x:307,y:209,width:0,height:0},
 [a.id]:{x:146.75,y:225.5,width:40,height:30},
 [kept.id]:{x:222,y:235,width:60,height:30},
 [b1.id]:{x:488,y:255,width:40,height:20},
 [c1.id]:{x:267,y:249,width:35,height:22}
};
const prefs={font_weight:'regular',token_weights:{'cpu.load':'semibold','battery.value':'light'}};
const original=JSON.stringify(l);
const ids=[b1.id,a.id];
assert.ok(canGroupSelection(l,ids));
assert.ok(!canGroupSelection(l,[a.id]));
assert.ok(!canGroupSelection(l,[left.id,a.id]));
assert.ok(!canGroupSelection(l,[a.id,hidden.children[0].id]));
assert.deepEqual(groupSelectionTargets(l,ids).map(t=>t.data),[root.id,left.id,right.id,empty.id]);
assert.ok(groupSelectionTargets(l,[a.id,kept.id]).every(t=>t.data!==left.id));
const existing=groupSelection(l,ids,boxes,{kind:'existing',targetId:right.id},prefs);
assert.equal(existing.error,undefined);
assert.equal(existing.groupId,right.id);
assert.deepEqual(get(existing.layout,right).children.map(n=>n.id),[a.id,b1.id]);
assert.equal(parent(existing.layout.root,a.id).id,right.id);
assert.deepEqual(get(existing.layout,b1),get(l,b1)); // resident untouched
assert.equal(get(existing.layout,a).freeX,-321.25);
assert.equal(get(existing.layout,a).freeY,10.5);
assert.equal(get(existing.layout,a).scale,200);
assert.equal(get(existing.layout,a).fontWeight,'bold');
assert.equal(get(existing.layout,a).color,a.color);
assert.equal(get(existing.layout,a).textAlignment,a.textAlignment);
assert.deepEqual(get(existing.layout,kept),get(l,kept));
assert.deepEqual(get(existing.layout,c1),get(l,c1));
assert.equal(get(existing.layout,left).background,get(l,left).background);
assert.equal(JSON.stringify(l),original);
const created=groupSelection(l,ids,boxes,{kind:'new',name:'Readings'},prefs);
assert.equal(created.error,undefined);
const newGroup=find(created.layout.root,created.groupId);
assert.equal(newGroup.name,'Readings');
assert.ok(newGroup.free);
assert.equal(newGroup.background,'');
assert.equal(newGroup.freeX,39.75);
assert.equal(newGroup.freeY,116.5);
assert.deepEqual(newGroup.children.map(n=>n.id),[a.id,b1.id]);
assert.equal(get(created.layout,a).freeX,0);
assert.equal(get(created.layout,a).freeY,0);
assert.equal(get(created.layout,a).scale,150);
assert.equal(get(created.layout,a).fontWeight,'bold');
assert.equal(get(created.layout,b1).freeX,341.25);
assert.equal(get(created.layout,b1).freeY,29.5);
assert.equal(get(created.layout,b1).scale,75);
assert.equal(get(created.layout,b1).fontWeight,undefined);
assert.deepEqual(created.layout.root.children.map(n=>n.id),[left.id,c1.id,right.id,newGroup.id,empty.id,hidden.id,locked.id]);
assert.equal(flatten(created.layout.root).length,flatten(l.root).length+1);
const same=groupSelection(l,[kept.id,a.id],boxes,{kind:'new'});
assert.equal(same.error,undefined);
assert.equal(parent(same.layout.root,same.groupId).id,left.id);
assert.deepEqual(find(same.layout.root,same.groupId).children.map(n=>n.id),[a.id,kept.id]);
assert.equal(get(same.layout,a).scale,a.scale);
assert.equal(get(same.layout,a).fontWeight,a.fontWeight);
const noOp=groupSelection(l,[a.id,kept.id],boxes,{kind:'existing',targetId:left.id});
assert.equal(noOp.layout,l);
assert.equal(noOp.error,undefined);
const toEmpty=groupSelection(l,[b1.id,c1.id],boxes,{kind:'existing',targetId:empty.id},prefs);
assert.equal(toEmpty.error,undefined);
assert.equal(get(toEmpty.layout,c1).freeX,-40);
assert.equal(get(toEmpty.layout,c1).freeY,40);
for(const [desc,doc,selection,rectangles,action] of [
 ['locked',l,[a.id,locked.children[0].id],boxes,{kind:'new'}],
 ['hidden target',l,ids,boxes,{kind:'existing',targetId:hidden.id}],
 ['locked target',l,ids,boxes,{kind:'existing',targetId:locked.id}],
 ['mixed group',l,[a.id,right.id],boxes,{kind:'new'}],
 ['missing measurement',l,ids,{...boxes,[a.id]:undefined},{kind:'new'}],
 ['outside range',l,ids,{...boxes,[a.id]:{...boxes[a.id],x:-3000}},{kind:'existing',targetId:right.id}],
]){
 const out=groupSelection(doc,selection,rectangles,action,prefs);assert.equal(out.layout,doc,desc);assert.ok(out.error,desc);
}
// Neither an impossible font inheritance conversion nor model count/depth
// violations may clamp coordinates, partially move nodes, or delete groups.
const extreme=structuredClone(l);get(extreme,left).scale=300;get(extreme,right).scale=50;
assert.equal(groupSelection(extreme,ids,boxes,{kind:'existing',targetId:right.id},prefs).layout,extreme);
const max=structuredClone(l);while(flatten(max.root).length<96)max.root.children.push(metric('cpu.load'));
assert.equal(groupSelection(max,ids,boxes,{kind:'new'},prefs).layout,max);
assert.equal(JSON.stringify(l),original);
console.log('PASS existing/new group, measured offsets, cross-parent scale and weight, order, residents, negative coordinates, bounds and atomic failure');

// Single reading move and complete nested-group move both preserve the measured
// screen position, effective scale and font, without touching unrelated nodes.
assert.ok(reparentTargets(l,a.id).some(t=>t.data===right.id));
assert.ok(!reparentTargets(l,a.id).some(t=>t.data===left.id));
const single=reparentElement(l,a.id,boxes,right.id,prefs);
assert.equal(single.error,undefined);assert.equal(get(single.layout,a).freeX,-321.25);
assert.equal(get(single.layout,a).freeY,10.5);assert.equal(get(single.layout,a).scale,200);
assert.equal(get(single.layout,a).fontWeight,'bold');
assert.deepEqual(get(single.layout,kept),get(l,kept));
assert.deepEqual(get(single.layout,b1),get(l,b1));
const groupMove=reparentElement(l,left.id,boxes,right.id,prefs);
assert.equal(groupMove.error,undefined);
assert.equal(get(groupMove.layout,left).scale,200);assert.equal(get(groupMove.layout,left).freeX,-311);assert.equal(get(groupMove.layout,left).freeY,-26);
assert.deepEqual(get(groupMove.layout,left).children,get(l,left).children);
assert.equal(reparentElement(l,left.id,boxes,left.id,prefs).layout,l);
assert.equal(reparentElement(l,a.id,boxes,locked.id,prefs).layout,l);
assert.equal(JSON.stringify(l),original);
console.log('PASS single Move to group and complete group reparent, coordinate/font preservation and target bounds');
// Optional real Chromium proof that coordinate reparenting matches the HUD
// entry point, including parent padding, inherited font style and zoom.
if(process.argv[2]){
 const fs=await import('node:fs'),os=await import('node:os'),path=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const fixture=`
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ModularHud,initialData} from './src/modular/Hud';
import {group,metric,find} from './src/modular/model';
import {previewFontCSS} from './src/modular/preview-fonts';
import {groupSelection} from './src/modular/selection-group';
import {readFreeBoxes} from './src/modular/free-layout';
const a=metric('cpu.load',{id:'a',freeX:-15,freeY:30,color:'#abcdef',textAlignment:'right'});
const kept=metric('gpu.load',{id:'kept',freeX:30,freeY:130});
const b=metric('fps.value',{id:'b',freeX:20,freeY:40});
const c=metric('battery.value',{id:'c',freeX:160,freeY:250});
const left=group('Left',[a,kept],{id:'left',free:true,freeX:50,freeY:80,scale:150,fontWeight:'bold',paddingLeft:5,paddingTop:6,background:'#345678'});
const right=group('Right',[b],{id:'right',free:true,freeX:350,freeY:90,scale:75,paddingLeft:11,paddingTop:16});
const rootGroup=group('Overlay',[left,c,right],{id:'overlay',free:true,scale:125});
const layout={schema:'claw-modular-layout',version:1,anchor:'top-left',x:10,y:15,paddingLeft:7,paddingTop:9,root:rootGroup};
const s={enabled:true,fontsize:26,sans:true,font_weight:'regular',token_weights:{'cpu.load':'semibold'},colors:{text:'FFFFFF',gpu:'FFFFFF',cpu:'FFFFFF',fps_value:'FFFFFF'},unit_superscript:true,rounding:0,background:{color:'000000',mode:'solid',stops:[],outline_enabled:false},opacity:100};
const root=createRoot(document.getElementById('root')),zoom=1.5;
const show=doc=>flushSync(()=>root.render(<><style>{previewFontCSS}</style><div id="preview" style={{position:'relative',transform:'scale('+zoom+')',transformOrigin:'top left'}}><ModularHud layout={doc} settings={s} data={initialData} selected="" onSelect={()=>{}} editing={false}/></div></>));
const settle=()=>new Promise(r=>setTimeout(r,80));
const q=id=>document.querySelector('[data-node-id="'+id+'"]');
const read=()=>readFreeBoxes(document.getElementById('preview'),zoom,true);
const fonts=()=>Object.fromEntries(['a','b','c','kept'].map(id=>[id,[getComputedStyle(q(id)).fontSize,getComputedStyle(q(id)).fontWeight]]));
const check=(condition,message)=>{if(!condition)throw Error(message)};
(async()=>{
 try{
  show(layout);await document.fonts.ready;await settle();await settle();
  const initial=read(),initialFonts=fonts();
  const verify=(action,ids)=>{
   const current=read(),currentFonts=fonts();
   for(const id of ids){
    for(const k of ['x','y','width','height'])check(Math.abs(current[id][k]-initial[id][k])<.25,action+' changed '+id+' '+k+': '+JSON.stringify([initial[id],current[id]]));
    check(JSON.stringify(initialFonts[id])===JSON.stringify(currentFonts[id]),action+' font changed '+id+' '+JSON.stringify([initialFonts[id],currentFonts[id]]));
   }
  };
  const existing=groupSelection(layout,['a','b'],initial,{kind:'existing',targetId:'right'},s);
  check(!existing.error,'Existing: '+existing.error);
  show(existing.layout);await settle();await settle();verify('existing',['a','b','c','kept']);
  show(layout);await settle();await settle();
  const created=groupSelection(layout,['a','b'],read(),{kind:'new',name:'Readings'},s);
  check(!created.error,'New: '+created.error);
  show(created.layout);await settle();await settle();verify('new',['a','b','c','kept']);
  check(q(created.groupId)&&q(created.groupId).contains(q('a'))&&q(created.groupId).contains(q('b')),'Group children not rendered');
  document.body.dataset.result='PASS actual rendered grouping preserves coordinates, dimensions, and effective font across parents with padding at 150% zoom';
 }catch(e){document.body.dataset.result='FAIL '+e.message}
})();
`;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-grouping-'));
 try{
  const app=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:fixture},bundle:true,jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}});
  const html=path.join(dir,'fixture.html');
  fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0}.modular-hud{width:max-content}.hud-node{white-space:nowrap;min-width:0;box-sizing:border-box}</style><div id="root"></div><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>');
  const dom=execFileSync(process.argv[2],['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--window-size=1280,800','--virtual-time-budget=7000','--user-data-dir='+path.join(dir,'profile'),'--dump-dom','file://'+html],{encoding:'utf8',timeout:60000,maxBuffer:16000000,stdio:['ignore','pipe','pipe']});
  const result=dom.match(/data-result="([^"]+)"/)?.[1];assert.ok(result?.startsWith('PASS'),result||'Browser test did not finish');console.log(result);
 }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100})}
}
