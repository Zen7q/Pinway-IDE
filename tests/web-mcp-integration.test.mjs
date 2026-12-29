import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {fresh,component} from '../src/web/model.mjs';
import {pinClaims} from '../src/web/pins.mjs';
test('MCP Web generation discovers Code symbols through LVGL storage and preserves generated-file guards',async(t)=>{
 const interval=globalThis.setInterval,timers=[];globalThis.setInterval=(...args)=>{const id=interval(...args);timers.push(id);return id;};t.after(()=>{timers.forEach(clearInterval);globalThis.setInterval=interval;});
 const directory=await mkdtemp(join(tmpdir(),'pinway-web-mcp-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 const dom=new JSDOM('<!doctype html><html lang="en"><body><div class="statusbar"></div></body></html>',{url:'http://localhost'});t.after(()=>dom.window.close());
 for(const key of ['document','window','localStorage','XMLSerializer','Image'])globalThis[key]=dom.window[key];globalThis.ResizeObserver=class{observe(){}};globalThis.requestAnimationFrame=fn=>setTimeout(fn,0);globalThis.cancelAnimationFrame=clearTimeout;
 const client=await build({entryPoints:['src/web/client.js'],bundle:true,write:false,format:'iife'});
 const bundled=await build({define:{__PINWAY_WEB_CLIENT__:JSON.stringify(client.outputFiles[0].text)},entryPoints:['src/web/workspace.js'],bundle:true,write:false,format:'esm',loader:{'.in':'text','.css':'text'}}),file=join(directory,'workspace.mjs');await writeFile(file,bundled.outputFiles[0].text);const {mountWeb}=await import(pathToFileURL(file));
 let doc=fresh(),applied=false,manual=false;const value=component('value');value.binding='brightness';doc.pages[0].blocks.push(value);const calls=[];
 const api=mountWeb({call:async(action,p)=>{calls.push([action,p.op]);if(action==='displayLvgl')return p.op==='load'?{data:'e30='}:{display:{hw:{display:{bus:{sclk:18,mosi:23,dc:2,freq_hz:40000000}}}}};if(action==='designer')return null;if(action!=='web')throw Error('Unexpected legacy host action: '+action);if(p.op==='load')return structuredClone(doc);if(p.op==='save'){doc=structuredClone(p.document);return null;}if(p.op==='preview')return {changes:manual?[{file:'Main.ino',manual:true}]:[],base:{}};if(p.op==='apply'){applied=true;return {files:[]};}throw Error('Unexpected Web operation');},preferences:()=>({restore:false}),onVisibility(){},onChange(){},onSave:async()=>{},codeSource:async()=> 'int brightness=20;\nvoid setup(){}\nvoid loop(){}',board:()=> 'esp32:esp32:esp32'});
 await api.setProject({root:'/demo',primary:'/demo/Main.ino'});await api.automation('generate');assert.equal(applied,true);assert.ok(calls.some(([action,op])=>action==='displayLvgl'&&op==='document'));assert.ok(!calls.some(([action])=>action==='display'));
 manual=true;applied=false;const preview=await api.automation('generate');assert.equal(preview.requiresReview,true);assert.equal(applied,false);await assert.rejects(api.automation('generate',{reviewToken:preview.reviewToken,confirmedFiles:[]}),/Confirm/);await api.automation('generate',{reviewToken:preview.reviewToken,confirmedFiles:['Main.ino']});assert.equal(applied,true);
 const before=await api.automation('get');const edited=structuredClone(before.document);edited.pages[0].name='Changed';await api.automation('replace',{document:edited,base:before.base});await assert.rejects(api.automation('replace',{document:before.document,base:before.base}),/changed/);
});
test('LVGL hardware reserves GPIO pins without mistaking frequencies or expander addresses for pins',()=>{
 const display={display:{hw:{display:{bus:{kind:'spi',sclk:18,mosi:23,miso:-1,dc:2,cs:5,freq_hz:40000000}},touch:{bus:{kind:'i2c',sda:21,scl:22,addr:56},int_pin:4,reset:{kind:'pca9557',reset_io:0,int_io:1}},backlight:{kind:'pwm',pin:32}}}};
 const claims=pinClaims('',display,null);assert.deepEqual(claims.map(c=>c.pin).sort((a,b)=>a-b),[2,4,5,18,21,22,23,32]);assert.ok(claims.every(c=>c.reserved));
});
