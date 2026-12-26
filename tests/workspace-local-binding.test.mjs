import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {fresh,clone} from '../src/display/model.mjs';
import {displayPresets} from '../src/display/hardware.mjs';
import {fresh as webFresh} from '../src/web/model.mjs';
import {prepareLocalVariable} from '../src/code/local-variables.mjs';

test('Display and Web list separate locals and bind only after accepted Code preparation',async(t)=>{
 const interval=globalThis.setInterval;const timers=[];globalThis.setInterval=(...args)=>{const id=interval(...args);timers.push(id);return id;};t.after(()=>{timers.forEach(clearInterval);globalThis.setInterval=interval;});
 const dir=await mkdtemp(join(tmpdir(),'pinway-local-workspaces-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 for(const workspace of ['display','web']){
  const dom=new JSDOM('<!doctype html><html lang="en"><body><div class="statusbar"></div></body></html>',{url:'http://localhost'});
  for(const key of ['document','window','localStorage','XMLSerializer','Image'])globalThis[key]=dom.window[key];globalThis.ResizeObserver=class{observe(){}};globalThis.requestAnimationFrame=fn=>setTimeout(fn,0);globalThis.cancelAnimationFrame=clearTimeout;
  let source='void setup(){int disp=0;} void loop(){int disp=0;}',accept=false,saved;
  const fixture=workspace==='web'?webFresh():fresh();if(workspace==='display'){fixture.hardware=clone(displayPresets[0].hardware);fixture.canvas.width=240;fixture.canvas.height=280;}
  const result=await build({entryPoints:['src/'+workspace+'/workspace.js'],bundle:true,write:false,format:'esm',loader:{'.in':'text','.css':'text'}}),file=join(dir,workspace+'.mjs');await writeFile(file,result.outputFiles[0].text);const module=await import(pathToFileURL(file));
  const api=module[workspace==='web'?'mountWeb':'mountClassicDisplay']({call:async(action,p)=>{if(action!==workspace)return null;if(p.op==='load')return clone(fixture);if(p.op==='save')saved=clone(p.document);return null;},preferences:()=>({restore:false}),onVisibility(){},onChange(){},onSave(){},codeSource:async()=>source,onPrepareVariable:async local=>{if(!accept)return null;const plan=prepareLocalVariable(source,local);source=plan.after;return plan.name;}});
  await api.setProject({root:'/test/'+workspace,primary:'Main.ino'});api.activate(true);await new Promise(r=>setTimeout(r,10));
  const root=document.querySelector(workspace==='web'?'#web-editor':'#display-editor');root.querySelector(workspace==='web'?'.pw-palette button:nth-child(5)':'[data-add=slider]').click();
  const rows=()=>[...root.querySelectorAll('.workspace-local-variables>div')];assert.deepEqual(rows().map(n=>n.querySelector('strong').textContent),['setup() → disp','loop() → disp']);
  const original=source;rows()[0].querySelector('button').click();await new Promise(r=>setTimeout(r,10));await api.save();assert.equal(source,original);assert.equal((workspace==='web'?saved.pages[0].blocks:saved.pages[0].elements)[0].binding,'');
  accept=true;rows()[1].querySelector('button').click();await new Promise(r=>setTimeout(r,10));await api.save();assert.equal((workspace==='web'?saved.pages[0].blocks:saved.pages[0].elements)[0].binding,'pw_loop_disp');assert.match(source,/setup\(\)\{int disp=0;/);assert.match(source,/auto& disp = ::pw_loop_disp;/);
  assert.deepEqual(rows().map(n=>n.querySelector('strong').textContent),['setup() → disp']);api.activate(false);dom.window.close();
 }
});
