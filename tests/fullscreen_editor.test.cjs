const path = require('path'),
  fs = require('fs'),
  esbuild = require(path.resolve('node_modules/esbuild'));
(async () => {
  let app = await esbuild.build({
    stdin: {
      resolveDir: process.cwd(),
      loader: 'tsx',
      contents: `
import {createRoot} from 'react-dom/client';
import {Builder} from './src/modular/Builder';
import {Studio,compactLayout} from './src/modular/Studio';
import {defaults} from './src/controller';
import {builtInTemplates} from './src/modular/templates';
import {group,metric} from './src/modular/model';
const doc=compactLayout();
const wide=builtInTemplates[0].create(),tall=builtInTemplates[1].create();
window.templateFixtures=builtInTemplates.map(template=>{
 const {appearance}=template.create();
 return {id:template.id,name:template.name,orientation:template.orientation,font:appearance.font_family,italic:appearance.font_italic,size:appearance.fontsize};
});
const localDesign=(template,id,name,orientation)=>({
 id,name,orientation,layout:{...template.layout,root:{...template.layout.root,name}},
 appearance:{...template.appearance}
});
const horizontal=localDesign(wide,'wide','Local wide','horizontal'),vertical=localDesign(tall,'tall','Local tall','vertical');
const secondVertical=localDesign(tall,'second-tall','Local tall 2','vertical');
window.localTemplateResponse={horizontal:[horizontal,{id:'bad',name:'Invalid file',layout:{},appearance:{}}],vertical:[vertical,secondVertical],errors:['bad.json: invalid JSON']};
window.localFixtures=[horizontal,vertical,secondVertical].map(item=>({id:'local:'+item.id,name:item.name,orientation:item.orientation,font:item.appearance.font_family,italic:item.appearance.font_italic,size:item.appearance.fontsize}));
window.templateScans=0;
window.templateRpc=async()=>{
 window.templateScans++;
 if(window.failTemplateScan)throw Error('offline');
 return structuredClone(window.localTemplateResponse);
};
window.addLocalTemplate=()=>window.localTemplateResponse.horizontal.push(localDesign(wide,'new-wide','New local wide','horizontal'));
const negative={...doc,anchor:'bottom-right',x:200,y:80,root:group('Negative origin',[
 metric('fps.value',{freeX:-95,freeY:-30,scale:200}),metric('graph',{freeX:80,freeY:8,width:300,height:24})
],{free:true,background:'#252B2F'})};
const style_presets={
 '10':{...wide.appearance,modular_layout:wide.layout},
 '11':{...tall.appearance,modular_layout:tall.layout},
 '12':{...defaults,modular_layout:negative}
};
window.slotSnapshot=JSON.stringify(style_presets);
window.fixtureSlots=style_presets;
const settings={...defaults,fontsize:24,font_weight:'bold',opacity:87,rounding:14,style_presets,style_names:{'10':'Wide strip','11':'Tall stack','12':'Negative origin'}};
createRoot(document.getElementById('root')).render(<Builder initial={doc} workspace={Studio} settings={settings} topSafeInset={56} onApply={(doc,appearance)=>window.applied={doc,appearance}} onSaveStyle={async(id,doc,a,name)=>({presets:{[id]:{...a,modular_layout:doc}},names:{[id]:name}})}/>);
`,
    },
    write: false,
    bundle: true,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'mock',
        setup(b) {
          b.onResolve({ filter: /^@decky\// }, (a) => ({ path: a.path, namespace: 'mock' }));
          b.onLoad({ filter: /.*/, namespace: 'mock' }, (a) => ({
            contents:
              a.path === '@decky/ui'
                ? `import {DialogButton as WebDialogButton} from './devlab/decky-ui';export * from './devlab/decky-ui';export const DialogButton=({className,...props})=>className==='cm-saved-card-select'?<div className={className+' steam-opaque-dialog'}><WebDialogButton className="steam-opaque-button" {...props}/></div>:<WebDialogButton className={className} {...props}/>;export const GamepadButton={DIR_UP:9,DIR_DOWN:10};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>, PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};`
                : `export const callable=(name)=>async()=>name==='list_overlay_templates'?window.templateRpc():({}),openFilePicker=()=>{},FileSelectionType={};`,
            loader: 'tsx',
            resolveDir: process.cwd(),
          }));
        },
      },
    ],
  });
  const assert = require('node:assert/strict');
  // Actual Chromium geometry regression. Steam's CEF screen reports 1×1;
  // the editor must still draw the whole virtual game screen and visible HUD.
  if(process.argv[2]){
    const {execFileSync}=require('node:child_process'),os=require('node:os');
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'claw-preview-screen-'));
    const html=path.join(dir,'editor.html');
    const probe=async()=>{
      const settle=()=>new Promise(r=>setTimeout(r,80));
      const q=s=>document.querySelector(s);
      const click=async text=>{
        // Layout conversion and fitting trigger asynchronous React commits.
        // Wait for the intended enabled control, not a single 80ms timer.
        let el;
        for(let attempt=0;attempt<20;attempt++){
          el=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
          if(el&&!el.disabled){el.click();await settle();return}
          await settle();
        }
        throw Error('Control unavailable: '+text+' ('+(el?'disabled':'missing')+')');
      };
      // Model Steam's opaque DialogButton wrapper and internal focus layers:
      // even with a full-width/high positioned, blue button the thumbnail
      // must occupy a disjoint layout slot with no layer covering it.
      const expose=(card)=>{
        const frame=card.querySelector('.cm-saved-preview'),header=card.querySelector('.cm-saved-card-header'),button=card.querySelector('button');
        const wrapper=card.querySelector('.steam-opaque-dialog');
        if(!frame||!header||!button||!wrapper)throw Error('Missing isolated thumbnail/button regions');
        const f=frame.getBoundingClientRect(),h=header.getBoundingClientRect(),b=button.getBoundingClientRect(),w=wrapper.getBoundingClientRect();
        if(Math.abs(h.height-44)>.5||Math.abs(b.height-44)>.5||h.bottom>f.top||b.bottom>f.top||w.bottom>f.top)throw Error('Opaque Steam button covers thumbnail');
        if(getComputedStyle(wrapper).backgroundColor!=='rgb(36, 82, 120)')throw Error('Opaque Steam button regression fixture inactive');
        if(getComputedStyle(header).overflow!=='hidden'||getComputedStyle(header).isolation!=='isolate')throw Error('Native button paint not confined to header');
        frame.scrollIntoView({block:'center'});
        const r=frame.getBoundingClientRect(),scroll=q('.cm-scroll').getBoundingClientRect();
        const left=Math.max(r.left,scroll.left),right=Math.min(r.right,scroll.right);
        const top=Math.max(r.top,scroll.top),bottom=Math.min(r.bottom,scroll.bottom);
        if(right<=left||bottom<=top)throw Error('Preview cannot be scrolled into view');
        const x=(left+right)/2,y=(top+bottom)/2;
        // Thumbnail is intentionally pointer-events:none; temporarily enable
        // hit-testing on the frame itself to verify no native layers paint over
        // it, then restore and check the preview remains noninteractive so the
        // header is the one accessible selection action.
        frame.style.pointerEvents='auto';
        const paintTarget=document.elementFromPoint(x,y);
        frame.style.pointerEvents='';
        if(!paintTarget||!frame.contains(paintTarget))throw Error('Preview hidden beneath another UI layer');
        const pointerTarget=document.elementFromPoint(x,y);
        if(!pointerTarget||!card.contains(pointerTarget)||header.contains(pointerTarget)||pointerTarget.closest('button'))throw Error('Hidden or duplicate button covers preview');
        if(card.querySelectorAll('button').length!==1||card.querySelector('.cm-saved-card-header button')!==button)throw Error('Header is not the sole selection control');
      };
      try{
        for(let i=0;i<60&&!q('.cm-tabs');i++)await settle();
        await document.fonts.ready;await settle();
        const initialPreview=q('.cm-preview').getBoundingClientRect();
        const eqPreview=()=>{const r=q('.cm-preview').getBoundingClientRect(); if(Math.abs(r.width-initialPreview.width)>1||Math.abs(r.height-initialPreview.height)>1||Math.abs(r.left-initialPreview.left)>1||Math.abs(r.top-initialPreview.top)>1)throw Error('Preview shifted on tab change')};
        await click('Edit');eqPreview();await click('Style');eqPreview();await click('Data');eqPreview();await click('Elements');eqPreview();
        await click('Overlay');eqPreview();
        const checkPosition=()=>{
          const grid=q('.cm-anchor-grid').getBoundingClientRect(),mode=q('.cm-position-tools').getBoundingClientRect();
          if(grid.bottom>mode.top-.5)throw Error('Anchor grid overlaps layout controls');
          for(const row of document.querySelectorAll('.cm-anchor-row')){
            if(row.getBoundingClientRect().right>grid.right+.5)throw Error('Anchor row exceeds grid');
            for(const b of row.querySelectorAll('button')){
              const r=b.getBoundingClientRect();
              if(Math.abs(r.width-44)>1||Math.abs(r.height-44)>1)throw Error('Incorrect anchor target '+r.width+'x'+r.height);
              if(r.right>grid.right+.5)throw Error('Anchor button exceeds grid');
            }
          }
        };
        checkPosition();
        for(const selector of ['.cm-tabs','.cm-footer','.cm-top','.cm-panel-actions']){const el=q(selector);if(!el)throw Error('Missing fixed '+selector);const r=el.getBoundingClientRect();if(r.right>innerWidth+.5||r.bottom>innerHeight+.5||el.scrollWidth>el.clientWidth+2)throw Error('Clipped fixed '+selector)}
        await settle();if([...document.querySelectorAll('button')].some(b=>/Switch to (Free|Structured) Layout/.test(b.textContent)))throw Error('Old mode control exposed');checkPosition();
        const canvas=q('.claw-builder-game-screen'),host=q('.modular-hud > .hud-group-node');
        const cr=canvas.getBoundingClientRect(),hr=host.getBoundingClientRect();
        const expected='1920 × 1200';
        if(q('.cm-preview-head small').textContent!==expected)throw Error('Unexpected virtual screen size: '+q('.cm-preview-head small').textContent);
        if(cr.width<180||cr.height<100)throw Error('Collapsed canvas '+cr.width+'x'+cr.height);
        if(Math.abs(cr.width/cr.height-1920/1200)>.02)throw Error('Incorrect canvas aspect ratio');
        const readings=[...host.querySelectorAll('.hud-metric')];
        if(readings.length<8)throw Error('Missing readings');
        for(const node of readings){
          const r=node.getBoundingClientRect();
          if(r.width<1||r.height<1||r.left<cr.left-.5||r.top<cr.top-.5||r.right>cr.right+.5||r.bottom>cr.bottom+.5)throw Error('HUD reading clipped: '+node.textContent);
        }
        await click('Apply layout');
        if(!window.applied.doc.root.free)throw Error('Free layout not applied');
        if(window.applied.doc.root.free!==true)throw Error('Legacy layout was not automatically migrated');
        const previousApplied=window.applied;
        await click('My overlays');
        await document.fonts.ready;await settle();await settle();
        const cards=[...document.querySelectorAll('.cm-saved-card')];
        if(cards.length!==3)throw Error('Missing saved overlay thumbnails');
        if(!q('.cm-fields').textContent.includes('Previews use sample readings'))throw Error('Missing sample-data disclosure');
        for(const [i,card] of cards.entries()){
          const frame=card.querySelector('.cm-saved-preview'),stage=card.querySelector('.cm-saved-preview-stage');
          if(!frame||!stage||stage.style.visibility!=='visible')throw Error('Thumbnail '+i+' not fitted');
          const bounds=frame.getBoundingClientRect();
          for(const node of stage.querySelectorAll('.hud-node')){
            const r=node.getBoundingClientRect();
            if(r.left<bounds.left+1||r.top<bounds.top+1||r.right>bounds.right-1||r.bottom>bounds.bottom-1)
              throw Error('Thumbnail '+i+' clips '+node.textContent);
          }
          if(card.querySelectorAll('button').length!==1)throw Error('Thumbnail introduces extra focus targets');
          if(card.querySelector('button').getBoundingClientRect().height<44)throw Error('Thumbnail touch target too small');
          expose(card);
        }
        const wideHud=cards[0].querySelector('.hud-group-node'),tallHud=cards[1].querySelector('.hud-group-node');
        if(wideHud.getBoundingClientRect().width<wideHud.getBoundingClientRect().height*3)throw Error('Wide thumbnail shape lost');
        if(tallHud.getBoundingClientRect().height<tallHud.getBoundingClientRect().width)throw Error('Tall thumbnail shape lost');
        if(!cards[0].querySelector('[data-metric-icon]')||!cards[0].querySelector('[data-metric-indicator]'))throw Error('Thumbnail missing actual icon or indicator');
        if(window.applied!==previousApplied||JSON.stringify(window.fixtureSlots)!==window.slotSnapshot)throw Error('Browsing thumbnails mutated the current or saved overlay');
        await click('Wide strip');
        await click('Apply layout');
        if(window.applied.doc.root.name!=='Signal Strip'||window.applied.appearance.font_family!=='tomorrow'||!window.applied.doc.root.free)throw Error('Preview card loads the wrong slot');
        if(JSON.stringify(window.fixtureSlots)!==window.slotSnapshot)throw Error('Loading thumbnail mutated saved slot');
        const appliedBeforeGallery=window.applied,activeTitle=q('.cm-title').textContent;
        const activeGeometry=q('.cm-preview .hud-group-node').outerHTML;
        await click('New');await document.fonts.ready;await settle();await settle();
        if(window.templateScans!==1)throw Error('Gallery opening did not scan local folders once');
        const scroll=q('.cm-scroll');
        let totalCards=0;
        const checkCards=async orientation=>{
          const fixtures=[...window.localFixtures,...window.templateFixtures].filter(t=>t.orientation===orientation);
          const templateCards=[...document.querySelectorAll('[data-template-id]')];
          if(templateCards.length!==fixtures.length)throw Error('Wrong '+orientation+' template count');
          if(!q('.cm-fields').textContent.includes('Previews use sample readings'))throw Error('Missing template sample-data disclosure');
          if(![...document.querySelectorAll('.cm-fields button')].some(b=>b.textContent.trim()==='Blank overlay'))throw Error('Blank overlay unavailable');
          if(q('.cm-template-tabs button[aria-pressed=true]').textContent.trim().toLowerCase()!==orientation)throw Error('Orientation focus tab incorrect');
          if(!q('.cm-template-errors').textContent.includes('2 files skipped'))throw Error('Skipped invalid file error missing');
          for(const [i,card] of templateCards.entries()){
            const t=fixtures[i];
            if(card.dataset.templateId!==t.id||card.querySelector('button').getAttribute('aria-label')!==t.name)throw Error('Wrong template preview '+t.id);
            const frame=card.querySelector('.cm-saved-preview'),stage=card.querySelector('.cm-saved-preview-stage');
            if(!frame||!stage||stage.style.visibility!=='visible'||!stage.querySelector('.hud-metric'))throw Error('Missing rendered template '+t.name);
            const host=stage.querySelector('.modular-hud');
            const expectedFont=t.font==='barlow'?'ClawPreviewBarlow':'ClawFont-'+t.font+'-'+(t.italic?'italic':'normal');
            if(host.style.fontFamily!==expectedFont||host.style.fontSize!==t.size+'px')throw Error('Template uses wrong font: '+t.name+' '+host.style.fontFamily);
            const bounds=frame.getBoundingClientRect();
            const hud=stage.querySelector('.hud-group-node').getBoundingClientRect();
            if(t.id.startsWith('local:')&&(orientation==='vertical'?hud.height<=hud.width:hud.width<=hud.height))throw Error('Local thumbnail aspect lost');
            for(const node of stage.querySelectorAll('.hud-node[data-node-id]')){
              const r=node.getBoundingClientRect();
              if(r.left<bounds.left+1||r.top<bounds.top+1||r.right>bounds.right-1||r.bottom>bounds.bottom-1)
                throw Error('Template preview '+t.name+' clips '+node.textContent);
            }
            if(card.querySelectorAll('button').length!==1||card.querySelector('button').getBoundingClientRect().height<44)throw Error('Template card focus/touch target invalid');
            const cardRect=card.getBoundingClientRect(),scrollRect=scroll.getBoundingClientRect();
            if(cardRect.right>scrollRect.right+.5||cardRect.left<scrollRect.left-.5)throw Error('Template card exceeds scrollable width');
            expose(card);
          }
          if(orientation==='vertical'){
            const a=templateCards[0].getBoundingClientRect(),b=templateCards[1].getBoundingClientRect();
            if(a.top!==b.top||a.right>b.left)throw Error('Vertical template grid did not produce two side-by-side previews');
          }else if(templateCards[0].getBoundingClientRect().bottom>templateCards[1].getBoundingClientRect().top)throw Error('Horizontal template cards are not stacked');
          const last=templateCards.at(-1);
          scroll.scrollTop=0;
          last.querySelector('button').focus();await settle();
          if(scroll.scrollHeight>scroll.clientHeight&&scroll.scrollTop===0)throw Error('Cannot reach bottom of template gallery');
          totalCards+=templateCards.length;
        };
        await checkCards('horizontal');
        await click('Vertical');await settle();await checkCards('vertical');
        if(window.templateScans!==1)throw Error('Changing orientation rescanned folder');
        await click('Horizontal');window.addLocalTemplate();
        await click('Refresh');await settle();
        if(window.templateScans!==2||!q('[data-template-id="local:new-wide"]'))throw Error('Refresh did not show newly added JSON');
        window.failTemplateScan=true;
        await click('Refresh');await settle();
        if(!q('.cm-template-gallery [data-template-id="local:new-wide"]')||!q('.cm-fields').textContent.includes('Could not scan local templates'))throw Error('Refresh failure lost the last successful gallery or gave no feedback');
        window.failTemplateScan=false;
        if(window.applied!==appliedBeforeGallery||q('.cm-title').textContent!==activeTitle||q('.cm-preview .hud-group-node').outerHTML!==activeGeometry||JSON.stringify(window.fixtureSlots)!==window.slotSnapshot)throw Error('Browsing templates mutated the active draft or a saved slot');
        await click('Local wide');
        await click('Apply layout');
        if(window.applied.doc.root.name!=='Local wide'||window.applied.appearance.font_family!=='tomorrow'||!window.applied.doc.root.free)throw Error('Local template loaded wrong design or appearance');
        await click('New');await settle();
        if(window.templateScans!==4)throw Error('Reopening templates did not scan again');
        await click(window.templateFixtures.at(-1).name);
        await click('Apply layout');
        if(window.applied.doc.root.name!==window.templateFixtures.at(-1).name||window.applied.appearance.font_family!==window.templateFixtures.at(-1).font||!window.applied.doc.root.free)throw Error('Built-in template selected incorrect design or appearance');
        document.body.dataset.result='PASS '+Math.round(cr.width)+'x'+Math.round(cr.height)+' '+readings.length+' visible readings; 3 fitted slot previews; '+totalCards+' fitted local and built-in template previews; isolated opaque Steam paint and header selection; refresh and reopen scan';
      }catch(e){document.body.dataset.result='FAIL '+e.message}
    };
    fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:white}html body .steam-opaque-dialog{position:absolute!important;inset:0!important;height:100%!important;max-height:none!important;background:rgb(36,82,120)!important;z-index:20!important}html body .steam-opaque-dialog .steam-opaque-button{position:absolute!important;inset:0!important;height:100%!important;background:rgb(36,82,120)!important;border-radius:4px!important;z-index:21!important}</style><div id="root"></div><script>Object.defineProperties(screen,{width:{value:1},height:{value:1}});</script><script>'+app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script><script>('+probe.toString()+')()</script>');
    if(process.argv[2]==='--emit'){console.log(html);return}
    try{
      const browser=process.argv[2];
      for(const size of ['1280,800','1142,714']){
        const dom=execFileSync(browser,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-timer-throttling','--window-size='+size,'--virtual-time-budget=20000','--user-data-dir='+path.join(dir,'profile-'+size),'--dump-dom','file://'+html],{encoding:'utf8',maxBuffer:40000000,timeout:60000,stdio:['ignore','pipe','pipe']});
        const result=dom.match(/data-result="([^"]+)"/)?.[1];
        assert.ok(result?.startsWith('PASS'),size+': '+(result||'Browser geometry test did not finish'));
        console.log(size+': '+result);
      }
    }finally{fs.rmSync(dir,{recursive:true,force:true})}
    return;
  }
  const { JSDOM } = require('jsdom');
  const { window } = new JSDOM('<div id="root"></div>', {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  try {
    Object.assign(window, { structuredClone, TextEncoder, TextDecoder });
    Object.defineProperties(window.screen,{width:{value:1},height:{value:1}});
    Object.defineProperties(window,{innerWidth:{value:1920},innerHeight:{value:1200}});
    Object.defineProperties(window.HTMLElement.prototype,{
      clientWidth:{configurable:true,get(){return this.classList?.contains('claw-builder-stage')?900:0}},
      clientHeight:{configurable:true,get(){return this.classList?.contains('claw-builder-stage')?560:0}}
    });
    // JSDOM has no layout engine. Give the draft a deterministic measured
    // rectangle per node; actual geometry and clipping are tested by Chromium.
    const realRect=window.HTMLElement.prototype.getBoundingClientRect;
    window.HTMLElement.prototype.getBoundingClientRect=function(){
      if(!this.classList?.contains('hud-node'))return realRect.call(this);
      const parent=this.parentElement?.closest('.hud-node');
      const i=parent?Array.from(parent.children).indexOf(this):0;
      const r=parent?.getBoundingClientRect()??{left:10,top:10};
      const left=r.left+(parent?8+(Number.parseFloat(this.style.marginLeft)||0):0);
      const top=r.top+(parent?8+(Number.parseFloat(this.style.marginTop)||i*44):0);
      const width=parent?100:350,height=parent?32:260;
      return {x:left,y:top,left,top,width,height,right:left+width,bottom:top+height,toJSON(){return this}};
    };
    window.eval(app.outputFiles[0].text);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 35));
    const find = (name) =>
      Array.from(window.document.querySelectorAll('button')).find(
        (b) => (b.getAttribute('aria-label') || b.textContent.trim()) === name,
      );
    const click = async (name) => {
      let button;
      for(let attempt=0;attempt<48;attempt++){button=find(name);if(button&&!button.disabled)break;await settle()}
      assert.ok(button && !button.disabled, 'Button available: ' + name);
      button.click();
      await settle();
    };
    for (let i = 0; i < 100 && !find('Hide CPU'); i++) await settle();
    assert.equal(window.document.querySelectorAll('.cm-tab').length, 3);
    const q = (selector) => window.document.querySelector(selector);
    assert.equal(window.document.querySelectorAll('.cm-list .cm-name svg').length, 5);
    assert.equal(q('.cm-title').textContent, 'Free layout');
    const backgroundOrder=['Cyberpunk','Fantasy','Racing','Dark','Light','Grid'];
    const backgroundImages=[];
    for(const scene of backgroundOrder){
      assert.equal(q('.cm-preview').dataset.scene,scene);
      const bg=q('.cm-preview').style.getPropertyValue('--cm-game-bg');
      if(['Cyberpunk','Fantasy','Racing'].includes(scene)){assert.ok(bg.includes('data:image/'));backgroundImages.push(bg);}
      else assert.ok(!bg,'Neutral canvas showed a game screenshot');
      await click('Preview background: '+(scene==='Grid'?'Checkerboard':scene));
    }
    assert.equal(new Set(backgroundImages).size,3);
    assert.equal(q('.cm-preview').dataset.scene,'Cyberpunk');
    assert.ok(!q('.cm-dirty'));
    await click('My overlays');
    assert.equal(window.document.querySelectorAll('.cm-saved-card').length,3);
    assert.ok(find('Wide strip')&&find('Tall stack')&&find('Negative origin'));
    assert.equal(window.applied,undefined);
    assert.equal(JSON.stringify(window.fixtureSlots),window.slotSnapshot);
    await click('My overlays');
    find('CPU').focus();
    await settle();
    assert.match(q('.modular-hud > div > :nth-child(2)').style.outline, /solid/);
    await click('Reorder CPU');
    await click('Backward');
    assert.equal([...window.document.querySelectorAll('.cm-list .cm-name')].at(-1).textContent, 'CPU');
    await click('B Cancel');
    assert.equal([...window.document.querySelectorAll('.cm-list .cm-name')].at(-1).textContent, 'FPS');
    assert.ok(!q('.cm-dirty'));
    await click('Hide CPU');
    assert.ok(q('.cm-dirty'));
    assert.ok(find('Show CPU'));
    await click('Undo');
    assert.ok(find('Hide CPU'));
    await click('Redo');
    await click('Show CPU');
    await click('Reorder CPU');
    await click('Backward');
    await click('Reorder CPU');
    await click('CPU');
    assert.equal(q('.cm-tab[aria-pressed=true]').textContent,'Elements');
    await click('Edit');
    assert.ok(!q('.cm-fields')?.textContent.includes('Move to group'),'Move to group must not be in Size & position');
    assert.equal(q('.cm-tab[aria-pressed=true]').textContent,'Edit');
    await click('Style');
    assert.equal(q('.cm-segment [aria-pressed=true]').textContent,'Style');
    await click('Data');
    assert.equal(q('.cm-segment [aria-pressed=true]').textContent,'Data');
    assert.ok(window.document.querySelector('.cm-fields')?.textContent.includes('Move to group'),'Move to group available under Data');
    await click('B Back');
    await click('Save style');
    await click('Save new style');
    await click('B Back');
    await click('New');
    for(const orientation of ['horizontal','vertical']){
      await click(orientation==='horizontal'?'Horizontal':'Vertical');
      const fixtures=[...window.localFixtures,...window.templateFixtures].filter(t=>t.orientation===orientation);
      for(const name of [...fixtures.map(t=>t.name),'Blank overlay'])assert.ok(find(name),'Missing template '+name);
      assert.equal(window.document.querySelectorAll('[data-template-id]').length,fixtures.length);
      assert.ok(q('.cm-fields').textContent.includes('Previews use sample readings'));
      for(const card of window.document.querySelectorAll('[data-template-id]')){
        assert.ok(card.querySelector('.cm-saved-preview .hud-metric'),'Template uses real HUD markup');
        assert.equal(card.querySelectorAll('button').length,1);
      }
    }
    assert.equal(window.templateScans,1);
    assert.equal(window.applied,undefined,'Browsing templates does not apply the draft');
    await click('Horizontal');
    for(const name of ['Two rows','Graph focus','Compact vertical'])assert.ok(!find(name),'Obsolete template '+name);
    await click('Signal Strip');
    for(let i=0;i<48&&!q('.cm-title');i++)await settle();
    assert.equal(q('.cm-title').textContent,'Signal Strip');
    await click('Overlay');
    assert.equal(q('.cm-preview-head small').textContent,'1280 × 800');
    await click('Auto scale to resolution');
    assert.equal(q('.cm-preview-head small').textContent,'1920 × 1200');
    await click('Auto scale to resolution');
    assert.equal(q('.cm-preview-head small').textContent,'1280 × 800');
    await click('My overlays');
    assert.ok(q('.cm-saved-card .modular-hud .hud-metric'),'Saved style displays the real HUD structure');
    assert.ok(q('.cm-fields').textContent.includes('Previews use sample readings'));
    await click('Style 1');
    assert.equal(window.applied, undefined);
    await click('Apply layout');
    assert.equal(window.applied.doc.root.children[0].name, 'CPU');
    assert.equal(window.applied.doc.root.axis, 'column');
    assert.equal(window.applied.appearance.opacity, 87);
    const previous=structuredClone(window.applied.doc);
    await click('Overlay');
    assert.ok(!find('Switch to Free Layout')&&!find('Switch to Structured Layout'));
    assert.equal(q('.modular-hud > .hud-group-node').dataset.free,'true');
    assert.equal(q('.cm-preview-head small').textContent,'1920 × 1200');
    // Regression: formerly the entire game screen was one pixel wide/high.
    const canvas=q('.claw-builder-game-screen');
    assert.ok(parseFloat(canvas.style.width)>100);
    assert.ok(parseFloat(canvas.style.height)>100);
    assert.ok(Math.abs(parseFloat(canvas.style.width)/parseFloat(canvas.style.height)-1.6)<.01);
    const before=Number.parseFloat(q('.modular-hud > .hud-group-node > .hud-node').style.marginLeft);
    await click('Elements');
    await click('Reorder CPU');
    const grip=find('Reorder CPU');
    grip.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
    await settle();
    assert.equal(Number.parseFloat(q('.modular-hud > .hud-group-node > .hud-node').style.marginLeft),before+1);
    await click('B Cancel');
    assert.equal(Number.parseFloat(q('.modular-hud > .hud-group-node > .hud-node').style.marginLeft),before);
    await click('Reorder CPU');
    find('Reorder CPU').dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
    await settle();
    await click('Reorder CPU');
    await click('Apply layout');
    assert.equal(window.applied.doc.root.free,true);
    assert.equal(window.applied.doc.root.children[0].freeX,before+1);
    assert.equal(window.applied.doc.root.children[0].id,previous.root.children[0].id);
    await click('Overlay');
    assert.ok(!find('Switch to Structured Layout'));
    await click('Apply layout');
    assert.equal(window.applied.doc.root.free,true);
    for(let i=0;i<50&&!find('Zoom in').disabled;i++)await click('Zoom in');
    assert.equal(q('.cm-preview-head output').textContent,'500%','Editor zoom can reach 500%');
    assert.ok(find('Zoom in').disabled);
    await click('Zoom out');
    assert.equal(q('.cm-preview-head output').textContent,'490%','Zoom remains reversible');
    // Repeated percentage changes must not leave the group's small gaps
    // and padding at their original size while text grows.
    const cpu0=window.applied.doc.root.children.find(n=>n.name==='CPU');
    await click('Elements');await click('CPU');await click('Edit');await click('Size & position');
    const scaleButton='Element scale (%) increase';
    for(let i=0;i<5;i++)await click(scaleButton);
    await click('Apply layout');
    const cpu5=window.applied.doc.root.children.find(n=>n.id===cpu0.id);
    assert.equal(cpu5.scale,cpu0.scale+5);
    assert.ok(cpu5.children.every((c,i)=>Math.abs((c.freeX??0)-(cpu0.children[i].freeX??0)*cpu5.scale/cpu0.scale)<=1.1),'incremental group sizing preserves explicit Free coordinates');
    console.log('Fullscreen editor draft, visibility, history, order, templates, save/apply, repeated group scaling and free layout movement/cancel passed');
  } finally {
    window.close();
  }
})();
