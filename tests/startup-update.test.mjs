import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {mountInstallation} from '../src/installation.js';

const html=await readFile(new URL('../src/index.html',import.meta.url),'utf8');
function harness(t,{enabled=true,supported=true,available=true,checkError,installError,blocked=null,consent=true}={}){
  const dom=new JSDOM(html,{url:'http://localhost'});t.after(()=>dom.window.close());globalThis.document=dom.window.document;
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
  const calls=[],gates=[];let busy=false,saved=0;
  const api=mountInstallation({theme:()=> 'dark',setTheme(){},autoUpdates:()=>enabled,busy:()=>busy,setBusy:v=>{busy=v;},
    setStartupBusy:v=>{document.getElementById('app').inert=v;gates.push(v);},
    beforeUpdate:async()=>{saved++;return consent;},beforeRemove:async()=>false,changed:async()=>{},
    call:async(action,p)=>{
      calls.push([action,p]);
      if(action==='packs')return {packs:[],onboarded:true,version:'0.5.2',automaticUpdatesSupported:supported,blockedAutomaticVersion:blocked};
      if(action==='updateCheck'){if(checkError)throw Error(checkError);return {available,published:true,version:'0.5.3'};}
      if(action==='updateInstall'){if(installError)throw Error(installError);return null;}
      throw Error('Unexpected action '+action);
    }});
  return {api,calls,gates,document:dom.window.document,get saved(){return saved;}};
}
test('startup update installs without a confirmation and keeps project interaction blocked until restart',async t=>{
  const h=harness(t);assert.equal(await h.api.initialize(),true);assert.equal(h.saved,0);
  assert.deepEqual(h.calls.map(c=>c[0]),['packs','updateCheck','updateInstall']);assert.deepEqual(h.calls[1][1],{startup:true});
  assert(h.document.getElementById('app').inert);assert(h.document.getElementById('update-dialog').open);
  for(const b of h.document.querySelectorAll('#update-dialog button'))assert(b.hidden);
  h.api.subscribe('updateProgress',{received:25,total:100});assert.match(h.document.getElementById('update-download-status').textContent,/25%/);
});
test('no update or failed check continues normal startup',async t=>{
  for(const options of [{available:false},{checkError:'offline'}]){
    const h=harness(t,options);assert.equal(await h.api.initialize(),false);assert.equal(h.saved,0);assert(!h.document.getElementById('app').inert);assert(!h.calls.some(c=>c[0]==='updateInstall'));assert.deepEqual(h.gates,[true,false]);
  }
});
test('download/staging failure unlocks the app and keeps the manual update path available',async t=>{
  const h=harness(t,{installError:'Cannot write installation folder'});assert.equal(await h.api.initialize(),false);
  assert(!h.document.getElementById('app').inert);assert(!h.document.getElementById('update-dialog').open);assert.equal(h.saved,0);
  h.document.querySelector('[data-update]').click();assert(!h.document.getElementById('update-download').hidden);assert(h.document.getElementById('update-dialog').open);
});
test('opt-out and unsupported development platforms never start automatic downloads',async t=>{
  for(const options of [{enabled:false},{supported:false}]){const h=harness(t,options);assert.equal(await h.api.initialize(),false);assert.deepEqual(h.calls.map(c=>c[0]),['packs']);}
});
test('a rolled-back version is not automatically retried, but a later version can update',async t=>{
  const h=harness(t,{blocked:'0.5.3'});assert.equal(await h.api.initialize(),false);assert(!h.calls.some(c=>c[0]==='updateInstall'));
  const later=harness(t,{blocked:'0.5.2'});assert.equal(await later.api.initialize(),true);assert(later.calls.some(c=>c[0]==='updateInstall'));
});
test('manual updates still honor unsaved-project cancellation',async t=>{
  const h=harness(t,{enabled:false,consent:false});await h.api.initialize();await h.document.getElementById('update-check').onclick();
  // The click wrapper deliberately returns void; use its completed microtask.
  await Promise.resolve();h.document.querySelector('[data-update]').click();await h.document.getElementById('update-download').onclick();
  assert.equal(h.saved,1);assert(!h.calls.some(c=>c[0]==='updateInstall'));
});
test('accepted startup update exits init before reading/restoring any project',async()=>{
  const source=await readFile(new URL('../src/ui.js',import.meta.url),'utf8'),calls=[];
  const state={preferences:{language:'en'},zoomPercent:100,applyPreferences(){},call:async a=>{calls.push(a);throw Error('Project restoration must not run');},setZoom:async()=>{},installation:{initialize:async()=>true}};
  state.call=async a=>{calls.push(a);if(a!=='language')throw Error('Project restoration must not run');};
  vm.createContext(state);vm.runInContext(source.slice(source.indexOf('async function init()'),source.indexOf('async function refreshCatalog()')),state);
  assert.equal(await vm.runInContext('init()',state),true);assert.deepEqual(calls,['language']);
});
