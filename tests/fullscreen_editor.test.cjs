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
const doc=compactLayout();
const settings={...defaults,fontsize:24,font_weight:'bold',opacity:87,rounding:14};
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
                ? `export * from './devlab/decky-ui';export const GamepadButton={DIR_UP:9,DIR_DOWN:10};export const ButtonItem=({children,...p})=><button {...p}>{children}</button>,Field=({label})=><div>{label}</div>, PanelSectionRow=({children})=><div>{children}</div>,Router={},Navigation={};`
                : `export const callable=()=>async()=>({}),openFilePicker=()=>{},FileSelectionType={};`,
            loader: 'tsx',
            resolveDir: process.cwd(),
          }));
        },
      },
    ],
  });
  const assert = require('node:assert/strict');
  const { JSDOM } = require('jsdom');
  const { window } = new JSDOM('<div id="root"></div>', {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  try {
    Object.assign(window, { structuredClone, TextEncoder, TextDecoder });
    window.eval(app.outputFiles[0].text);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 35));
    const find = (name) =>
      Array.from(window.document.querySelectorAll('button')).find(
        (b) => (b.getAttribute('aria-label') || b.textContent.trim()) === name,
      );
    const click = async (name) => {
      const button = find(name);
      assert.ok(button && !button.disabled, 'Button available: ' + name);
      button.click();
      await settle();
    };
    for (let i = 0; i < 100 && !find('Hide CPU'); i++) await settle();
    assert.equal(window.document.querySelectorAll('.cm-heading').length, 5);
    const q = (selector) => window.document.querySelector(selector);
    assert.equal(window.document.querySelectorAll('.cm-name svg').length, 5);
    assert.equal(q('.cm-title').textContent, 'Compact vertical');
    assert.equal(q('.cm-preview').dataset.scene, 'Landscape');
    await click('Preview background: Landscape');
    assert.equal(q('.cm-preview').dataset.scene, 'Dark');
    assert.ok(!q('.cm-dirty'));
    find('CPU').focus();
    await settle();
    assert.match(q('.modular-hud > div > :nth-child(2)').style.outline, /solid/);
    await click('Reorder CPU');
    await click('Move up');
    assert.equal(q('.cm-name').textContent, 'CPU');
    await click('B Cancel');
    assert.equal(q('.cm-name').textContent, 'FPS');
    assert.ok(!q('.cm-dirty'));
    await click('Hide CPU');
    assert.ok(q('.cm-dirty'));
    assert.ok(find('Show CPU'));
    await click('Undo');
    assert.ok(find('Hide CPU'));
    await click('Redo');
    await click('Show CPU');
    await click('Reorder CPU');
    await click('Move up');
    await click('Reorder CPU');
    await click('Edit CPU');
    await click('B Back');
    await click('Save style');
    await click('Save new style');
    await click('B Back');
    await click('New');
    await click('Horizontal');
    await click('My overlays');
    await click('Style 1');
    assert.equal(window.applied, undefined);
    await click('Apply layout');
    assert.equal(window.applied.doc.root.children[0].name, 'CPU');
    assert.equal(window.applied.doc.root.axis, 'column');
    assert.equal(window.applied.appearance.opacity, 87);
    const previous=structuredClone(window.applied.doc);
    const heading=Array.from(window.document.querySelectorAll('.cm-heading')).find(b=>b.textContent.includes('Layout'));
    heading.click();await settle();
    await click('Switch to Free Layout');
    assert.equal(q('.modular-hud > .hud-group-node').dataset.free,'true');
    const before=Number.parseFloat(q('.modular-hud > .hud-group-node > .hud-node').style.marginLeft);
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
    await click('Switch to Structured Layout');
    await click('Apply layout');
    assert.equal(window.applied.doc.root.free,false);
    console.log('Fullscreen editor draft, visibility, history, order, templates, save/apply and free layout movement/cancel passed');
  } finally {
    window.close();
  }
})();
