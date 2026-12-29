import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
test('LVGL saves a bundled document through project storage and sends generated files to Code',async(t)=>{
 const dom=new JSDOM('<!doctype html><html data-theme="dark"><body><header class="chrome"><div class="zoom-controls"></div></header><div class="statusbar"></div></body></html>',{url:'http://localhost'});t.after(()=>dom.window.close());
 for(const key of ['window','document','localStorage','MutationObserver','getComputedStyle'])globalThis[key]=dom.window[key];globalThis.requestAnimationFrame=fn=>setTimeout(fn,0);
 const {mountLvglDisplay}=await import('../src/display/lv-studio.js');
 let disk=null,revision=1,data='e30=',api,generated=false,changes=0;const calls=[],commands=[],editorSettings=[];
 api=mountLvglDisplay({call:async(action,p)=>{calls.push({action,...structuredClone(p)});assert.equal(action,'displayLvgl');if(p.op==='load')return disk;if(p.op==='save'){assert.deepEqual(p.base,disk);disk=structuredClone(p.document);return null;}if(p.op==='generate')return {ok:true,files:['/test/src/pinway_lvgl/ui.c'],entry:'/test/src/pinway_lvgl/ui.c'};},onChange(){changes++;},onVisibility(){},onSave:()=>api.save(),onLvglGenerated(){generated=true;}});
 assert.equal(document.querySelector('[data-save]'),null);assert.ok(document.querySelector('.chrome [data-generate]'));assert.equal(document.querySelector('[data-classic]'),null);assert.equal(document.querySelector('#display-editor'),null);
 await api.setProject({root:'/test'});api.activate(true);const frame=document.querySelector('iframe');
 frame.contentWindow.pinwayRequest=({op,action,settings})=>op==='editor-settings'?(editorSettings.push(settings),{ok:true}):op==='command'?(commands.push(action),{ok:true}):op==='snapshot'?{name:'display.zip',data,revision}:op==='state'?{revision}:op==='generate'?{files:[{path:'ui.c',content:'LypMVkdMKg==',overwrite:true}],warnings:[]}:{ok:true};
 const send=event=>window.dispatchEvent(new window.MessageEvent('message',{source:frame.contentWindow,data:{channel:'pinway-lvgl',event}}));send('ready');await new Promise(r=>setTimeout(r,10));
 assert.equal(api.shortcut('display:undo'),true);assert.deepEqual(commands,['undo']);assert.equal(editorSettings[0].rulers,true);
 await api.openSettings('export-settings');assert.equal(commands.at(-1),'export-settings');
 const {saveDisplayPreferences}=await import('../src/display/preferences.mjs');saveDisplayPreferences({grid:true,snap:8});assert.equal(editorSettings.at(-1).snap,8);assert.equal(api.dirty,false);
 revision=2;data='UEsDBA==';send('changed');assert.equal(api.dirty,true);assert.equal(changes,1);await api.save();assert.equal(api.dirty,false);assert.equal(disk.format,'pinway.lvstudio/1');assert.equal(disk.data,data);
 document.querySelector('[data-generate]').click();await new Promise(r=>setTimeout(r,25));assert.equal(generated,true);assert.ok(calls.some(c=>c.op==='generate'&&c.root==='/test'&&c.files[0].path==='ui.c'));
});
