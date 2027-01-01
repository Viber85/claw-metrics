// Run on BOTH packaged builds after real Rollup compilation. @decky/api embeds
// the plugin manifest and joins RPC under that identity, not under its title.
// A legacy ZIP that only patches plugin.json would fail this check, even though
// Decky would show it in the plugin list. Stop deliberately at API connect.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const file=process.argv[2]||'dist/index.js';
const expected=process.argv[3]||'BetterOverlay';
assert.ok(expected==='BetterOverlay'||expected==='Claw Metrics');
const calls=[];
const sentinel=new Error('IDENTITY_TEST_STOP_AT_API_CONNECT');
globalThis.window={__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit:{
  connect(version,name){calls.push([version,name]);throw sentinel;}
}};
try {
  await import(pathToFileURL(resolve(file)).href+'?identity-test');
  assert.fail('Decky API was not initialized');
} catch(error) {
  assert.equal(error,sentinel,'Unexpected bundle startup failure before Decky identity was checked: '+String(error));
}
assert.deepEqual(calls,[[2,expected],[1,expected]],'Manifest identity and embedded RPC identity disagree');
console.log('Real Rollup + @decky/api connect identity verified: '+expected);
