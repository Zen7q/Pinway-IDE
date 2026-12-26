import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {JSDOM} from 'jsdom';
import {fresh,element,clone} from '../src/display/model.mjs';
import {displayPresets} from '../src/display/hardware.mjs';

test('Display inspector keeps legacy navigation and commits blur before the first clicked action',async(t)=>{
 const dom=new JSDOM('<!doctype html><html><body><div class="statusbar"></div></body></html>',{url:'http://localhost'});
 for(const key of ['window','document','localStorage','XMLSerializer','Image'])globalThis[key]=dom.window[key];
 globalThis.ResizeObserver=class{observe(){}};
 globalThis.requestAnimationFrame=fn=>setTimeout(fn,0);globalThis.cancelAnimationFrame=clearTimeout;
 const bundled=await build({entryPoints:['src/display/workspace.js'],bundle:true,write:false,format:'esm',loader:{'.css':'text','.in':'text'}});
 const dir=await mkdtemp(join(tmpdir(),'pinway-display-inspector-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'workspace.mjs');await writeFile(file,bundled.outputFiles[0].text);const {mountClassicDisplay:mountDisplay}=await import(pathToFileURL(file));
 const doc=fresh();doc.hardware=clone(displayPresets[0].hardware);doc.canvas.width=240;doc.canvas.height=280;doc.canvas.touch=true;
 const button=element('button',doc);button.input='touch';button.action={type:'navigate',page:'second'};doc.pages[0].elements.push(button);doc.pages.push({id:'second',name:'Головна',elements:[]});
 let saved;const api=mountDisplay({call:async(action,p)=>p.op==='load'?clone(doc):(saved=clone(p.document),null),onVisibility(){},onChange(){},onSave(){},preferences:()=>({restore:false}),codeSource:async()=>'int disp=0;const int locked=20;'});
 await api.setProject({root:'/test/Inspector'});api.activate(true);await new Promise(r=>setTimeout(r,10));
 const $=s=>document.querySelector(s),field=name=>$(`[data-field="${name}:0"]`),change=(name,value)=>{const input=field(name);assert.ok(input,name);input.value=value;input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));};
 $('.dp-layer-name').click();
 assert.deepEqual([...document.querySelectorAll('.dp-properties h3')].map(n=>n.textContent),['Дані','Вигляд','Взаємодія','Шар']);
 assert.equal(field('Цільова сторінка').value,'second');assert.equal(field('Цільова сторінка').selectedOptions[0].getAttribute('translate'),'no');assert.equal(field('Дія').value,'navigate');
 change('Назва','Existing');await api.save();assert.deepEqual(saved.pages[0].elements[0].action,button.action);
 change('Дія','none');assert.equal(field('Цільова сторінка'),null);change('Дія','gpio');assert.equal(field('Цільова сторінка'),null);assert.ok(field('GPIO'));
 change('Дія','navigate');assert.ok(field('Цільова сторінка'));change('Цільова сторінка','second');await api.save();assert.equal(saved.pages[0].elements[0].action.page,'second');
 change('Дія','none');assert.ok(![...field('Дія').options].some(o=>o.value==='custom'));
 const name=field('Назва');name.focus();name.value='Renamed';const add=$('[data-add=text]');add.dispatchEvent(new dom.window.Event('pointerdown',{bubbles:true}));name.dispatchEvent(new dom.window.Event('change',{bubbles:true}));add.click();await new Promise(r=>setTimeout(r,10));
 await api.save();assert.equal(saved.pages[0].elements.length,2);assert.equal(saved.pages[0].elements[0].name,'Renamed');assert.equal(saved.format,'pinway.display/1');
 for(const action of [{type:'custom',page:'',variable:'',value:1,pin:2,level:true},{type:'set',variable:'removed',value:23},{type:'gpio',pin:2,level:true,mode:'toggle'},{type:'set',variable:'locked',value:20}]){
  doc.pages[0].elements[0].action=clone(action);await api.setProject({root:'/test/Legacy-'+action.type+'-'+(action.variable||'')});$('.dp-layer-name').click();
  if(action.type==='set'){assert.equal(document.querySelector('[data-field="Змінна для запису:0"]').value,action.variable);if(action.variable==='locked')assert.equal(field('Значення'),null);}
  if(action.type==='custom')assert.equal(field('Дія').value,'custom');
  change('Назва','Preserved');await api.save();assert.deepEqual(saved.pages[0].elements[0].action,action);
 }
 doc.pages[0].elements[0].action={type:'set',variable:'disp',value:0};
 doc.pages[0].elements[0].events={press:{type:'set',variable:'disp',value:1},hold:{type:'set',variable:'disp',value:2}};doc.pages[0].elements[0].holdMs=200;
 await api.setProject({root:'/test/Events'});$('.dp-layer-name').click();
 assert.equal(field('Подія').value,'release');change('Подія','press');assert.equal(field('Значення').value,'1');change('Подія','hold');assert.equal(field('Поріг утримання · мс').value,'200');
 $('[data-do="preview"]').click();const screen=$('.dp-screen');screen.setPointerCapture=()=>{};screen.hasPointerCapture=()=>false;
 screen.onpointerdown({target:screen.querySelector('[data-element]'),button:0,pointerId:1,clientX:0,clientY:0});
 assert.match($('.dp-properties').textContent,/disp: 1/);await new Promise(r=>setTimeout(r,240));assert.match($('.dp-properties').textContent,/disp: 2/);
 screen.onpointercancel();assert.match($('.dp-properties').textContent,/disp: 0/);
 screen.onpointerdown({target:screen.querySelector('[data-element]'),button:0,pointerId:1,clientX:0,clientY:0});assert.match($('.dp-properties').textContent,/disp: 1/);
 api.activate(false);assert.match($('.dp-properties').textContent,/disp: 0/);dom.window.close();
});
