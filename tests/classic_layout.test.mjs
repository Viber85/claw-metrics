import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const jsx=(type,props)=>({type,props:props||{}});
const ui=Object.fromEntries(['ButtonItem','DialogButton','DropdownItem','Focusable','Field','PanelSection','PanelSectionRow','ToggleField'].map(k=>[k,p=>jsx(k,p)]));
const controller=readFileSync('src/controller.tsx','utf8');
const positions=runInNewContext('('+controller.match(/export const hudPositions[^=]*=\s*(\[[\s\S]*?\]);/)[1]+')');
const core={hudPositions:positions,defaults:{},graphStyleChoices:[],GraphStyleIcon:()=>null,
 AccordionCard:p=>jsx('card',p),ControlGroup:p=>jsx('group',p),GamepadGrid:p=>jsx('grid',{children:p.items.map(p.renderItem)})};
const module={exports:{}};
runInNewContext(ts.transpileModule(readFileSync('src/pages/LayoutCard.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module,exports:module.exports,require:name=>{
 if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='@decky/ui')return ui;
 if(name==='../controller')return core;
 if(name==='./ModularEditor')return {ModularEditor:()=>null};
 if(name.includes('LayoutSliderField'))return {LayoutSliderField:p=>jsx('slider',p)};
 return new Proxy({},{get:()=>()=>null});
}});
function walk(v){if(!v||typeof v!=='object')return [];if(Array.isArray(v))return v.flatMap(walk);if(typeof v.type==='function')return walk(v.type(v.props));return[v,...walk(v.props.children)]}
for(const hud_orientation of ['horizontal','vertical'])for(const supported of [false,true]){
 const updates=[];
 const vm={settings:{hud_orientation,hud_position:'center-right',unit_superscript:false,group_gap_x:0,vertical_category_gap:6,separator_orientation:'auto',separator_length:0,colors:{separator:'777777'},metrics:{graph:false}},info:{layout_spacing_supported:supported},ready:true,update:v=>updates.push(v),updateSlider:v=>updates.push(v),toggleSection:()=>{},toggleLayoutPanel:()=>{}};
 const nodes=walk(module.exports.LayoutCard({vm}));
 const unit=nodes.find(n=>n.type==='ToggleField'&&n.props.label==='Superscript units');assert(unit);
 assert.equal(unit.props.disabled,!supported);unit.props.onChange(true);assert.equal(updates.at(-1).unit_superscript,true);
 for(const id of ['center-left','center-right']){
  const anchor=nodes.find(n=>n.props?.['data-anchor-position']===id);assert(anchor);
  assert.equal(anchor.props.disabled,!supported);anchor.props.onClick();assert.equal(updates.at(-1).hud_position,id);
  assert.equal(anchor.props.style.gridColumn,id==='center-left'?1:3);
 }
 const orientation=nodes.find(n=>n.type==='DropdownItem'&&n.props.label==='Separator orientation');assert(orientation);
 assert.equal(orientation.props.disabled,!supported);
 orientation.props.onChange({data:'vertical'});assert.equal(updates.at(-1).separator_orientation,'vertical');
 for(const [label,key] of [['Separator length (px, 0 = auto)','separator_length'],['Separator thickness (px)','separator_thickness'],['Separator corner radius (px)','separator_rounding'],['Separator opacity (%)','separator_opacity']]){
  const slider=nodes.find(n=>n.type==='slider'&&n.props.label===label);assert(slider);
  slider.props.onChange(8);assert.equal(updates.at(-1)[key],8);
 }
 const label=hud_orientation==='horizontal'?'Horizontal group spacing (px)':'Vertical group spacing (px)';
 const gap=nodes.find(n=>n.type==='slider'&&n.props.label===label);assert(gap);assert.equal(gap.props.disabled,!supported);
 gap.props.onChange(15);assert.equal(updates.at(-1)[hud_orientation==='horizontal'?'group_gap_x':'vertical_category_gap'],15);
}
console.log('PASS classic options: both orientations, eight anchors, spacing callbacks and renderer availability. Mock UI only.');

// The existing QAM position controls edit the live document when the builder is active.
for(const supported of [false,true]){
 const root={id:'root',children:[{id:'fps',token:'fps.value',color:'#ABCDEF'}]};
 const original={schema:'claw-modular-layout',version:1,anchor:'top-center',x:16,y:20,root};
 const settings={modular_enabled:true,modular_layout:original,hud_position:'bottom-right',offset_x:8,offset_y:9};
 const updates=[];
 const vm={settings,current:{current:settings},info:{layout_spacing_supported:supported},ready:true,toggleSection:()=>{},toggleLayoutPanel:()=>{}};
 const save=(patch,slider=false)=>{updates.push({patch,slider});vm.current.current={...vm.current.current,...patch};vm.settings=vm.current.current};
 vm.update=patch=>save(patch);vm.updateSlider=patch=>save(patch,true);
 const render=()=>walk(module.exports.LayoutCard({vm}));
 const anchor=(nodes,id)=>nodes.find(n=>n.props?.['data-anchor-position']===id);
 const slider=(nodes,label)=>nodes.find(n=>n.type==='slider'&&n.props.label===label);
 let nodes=render();
 assert.equal(nodes.filter(n=>n.props?.['data-anchor-position']).length,8);
 assert.equal(anchor(nodes,'top-center').props['aria-pressed'],true);
 assert.equal(anchor(nodes,'bottom-right').props['aria-pressed'],false);
 assert.equal(anchor(nodes,'top-center').props.disabled,!supported);
 assert.equal(slider(nodes,'X offset (px)').props.value,16);
 assert.equal(slider(nodes,'X offset (px)').props.disabled,!supported);
 assert.equal(slider(nodes,'Y offset (px)').props.value,20);
 assert.equal(slider(nodes,'Y offset (px)').props.disabled,!supported);
 assert(!nodes.some(n=>n.props.label==='Superscript units'));
 if(!supported)continue;
 // Simulate slider events before a re-render: every patch must keep the latest other axis.
 slider(nodes,'X offset (px)').props.onChange(41);
 slider(nodes,'Y offset (px)').props.onChange(32);
 assert.equal(updates.at(-1).slider,true);
 assert.equal(vm.settings.modular_layout.x,41);
 assert.equal(vm.settings.modular_layout.y,32);
 anchor(nodes,'center-left').props.onClick();
 nodes=render();
 assert.equal(anchor(nodes,'center-left').props['aria-pressed'],true);
 assert.equal(slider(nodes,'Y offset (px)').props.min,-2000);
 assert.equal(vm.settings.modular_layout.y,0);
 slider(nodes,'Y offset (px)').props.onChange(-17);
 anchor(nodes,'bottom-right').props.onClick();
 nodes=render();
 assert.equal(vm.settings.modular_layout.y,0);
 assert.equal(slider(nodes,'Y offset (px)').props.min,0);
 nodes.find(n=>n.type==='ButtonItem'&&n.props.children==='Reset X / Y offsets').props.onClick();
 assert.equal(vm.settings.modular_layout.x,0);
 assert.equal(vm.settings.modular_layout.y,0);
 assert.equal(vm.settings.modular_layout.root,root);
 assert.equal(original.anchor,'top-center');
 assert.equal(original.x,16);
 assert.equal(vm.settings.hud_position,'bottom-right');
 assert.equal(vm.settings.offset_x,8);
 assert.equal(vm.settings.offset_y,9);
 assert(updates.every(({patch})=>Object.keys(patch).join()==='modular_layout'));
}
console.log('PASS editable layout position: shared QAM anchors, live document offsets, rapid slider edits, reset, and classic isolation. Mock UI only.');
