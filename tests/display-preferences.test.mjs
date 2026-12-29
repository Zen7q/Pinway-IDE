import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {displayDefaults,sanitizeDisplayPreferences,readDisplayPreferences,saveDisplayPreferences} from '../src/display/preferences.mjs';
test('Display preferences persist independently of project data and reject unsupported values',t=>{
 const dom=new JSDOM('',{url:'http://localhost'});t.after(()=>dom.window.close());globalThis.window=dom.window;globalThis.localStorage=dom.window.localStorage;
 assert.deepEqual(readDisplayPreferences(),displayDefaults);assert.deepEqual(sanitizeDisplayPreferences({snap:3,rulers:'no',theme:'light'}),displayDefaults);
 let changes=0;window.addEventListener('pinway-display-settings',()=>changes++);
 saveDisplayPreferences({grid:true,snap:8});assert.equal(changes,1);assert.equal(readDisplayPreferences().snap,8);assert.equal(readDisplayPreferences().grid,true);
 saveDisplayPreferences({rulers:false},false);assert.equal(changes,1);assert.equal(readDisplayPreferences().rulers,false);
 localStorage.setItem('pinway.displayPreferences','broken');assert.deepEqual(readDisplayPreferences(),displayDefaults);
});
