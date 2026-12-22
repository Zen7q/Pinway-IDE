import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,component,kinds,validate,duplicatePage,removePage,issues,canonical} from '../src/web/model.mjs';
test('page deletion removes the requested page and keeps broken links visible',()=>{
 const d=fresh(),first=d.pages[0],second={id:'second',name:'Second',blocks:[]},button=component('button');button.target=second.id;first.blocks.push(button);d.pages.push(second);
 assert.equal(removePage(d,second.id),first.id);assert.equal(d.pages.length,1);assert.equal(first.blocks[0].target,'second');assert.ok(issues(d).some(i=>i.code==='page'));validate(d);
});
test('deleting the last page replaces it with an empty page without changing project settings',()=>{
 const d=fresh(),old=d.pages[0].id;d.pages[0].blocks.push(component('text'));const network=structuredClone(d.network),theme=structuredClone(d.theme);
 const next=removePage(d,old,'New page');assert.notEqual(next,old);assert.equal(d.pages[0].name,'New page');assert.deepEqual(d.pages[0].blocks,[]);assert.deepEqual(d.network,network);assert.deepEqual(d.theme,theme);validate(d);
});
test('empty document and all ten components roundtrip without shared state',()=>{
 const a=fresh(),b=fresh();assert.equal(a.pages[0].blocks.length,0);assert.notEqual(a.pages[0].id,b.pages[0].id);
 for(const kind of Object.keys(kinds))a.pages[0].blocks.push(component(kind));
 assert.equal(a.pages[0].blocks.length,10);assert.equal(canonical(validate(JSON.parse(JSON.stringify(a)))),canonical(a));
 a.pages[0].blocks[0].events.press={type:'gpio',pin:2};assert.equal(b.pages[0].blocks.length,0);
 assert.equal(a.pages[0].blocks[1].events.press.type,'none');
});
test('duplicating pages preserves destinations and remaps self navigation',()=>{
 const d=fresh(),p=d.pages[0],e=component('button');e.target=p.id;p.blocks.push(e);
 const id=duplicatePage(d,p.id);assert.equal(d.pages[1].blocks[0].target,id);assert.notEqual(d.pages[1].blocks[0].id,e.id);
 assert.equal(e.target,p.id);
});
test('deleted and readonly bindings retain components and expose actionable issues',()=>{
 const d=fresh(),e=component('slider');e.binding='brightness';d.pages[0].blocks.push(e);
 assert.equal(issues(d)[0].code,'binding');assert.equal(e.binding,'brightness');
 assert.equal(issues(d,[{name:'brightness',type:'number',readonly:true}])[0].code,'readonly');
 assert.deepEqual(issues(d,[{name:'brightness',type:'number'}]),[]);
});
test('function argument count, scalar type and declared bounds are checked',()=>{
 const d=fresh(),e=component('button');d.pages[0].blocks.push(e);
 const symbols=[{name:'setBrightness',kind:'function',parameters:[{type:'number',min:0,max:255}]}];
 e.events.press={type:'call',name:'setBrightness',args:[]};assert.equal(issues(d,symbols)[0].code,'arguments');
 e.events.press.args=[{source:'literal',value:256}];assert.equal(issues(d,symbols)[0].code,'arguments');
 e.events.press.args=[{source:'literal',value:100}];assert.deepEqual(issues(d,symbols),[]);
});
test('invalid geometry, external images and duplicate IDs are rejected',()=>{
 const d=fresh(),e=component('image');d.pages[0].blocks.push(e);e.image='https://example.com/a.png';assert.throws(()=>validate(d));
 delete e.image;d.pages[0].blocks.push(structuredClone(e));assert.throws(()=>validate(d));
});
test('joystick requires an explicit disconnect action',()=>{
 const d=fresh(),e=component('joystick');d.pages[0].blocks.push(e);assert.equal(issues(d)[0].code,'disconnect');
 e.events.disconnect={type:'gpio',pin:2,level:false};assert.deepEqual(issues(d),[]);
});

test('static navigation is supported while interactive controls retain explicit issues',()=>{
 const d=fresh(),text=component('text'),slider=component('slider');d.pages.push({id:'details',name:'Details',blocks:[]});text.target='details';slider.target='details';d.pages[0].blocks.push(text,slider);
 assert.equal(issues(d,[]).filter(i=>i.code==='navigation').length,1);slider.target='';assert.equal(issues(d,[]).filter(i=>i.code==='navigation').length,0);
});
test('irrelevant neutral does not prevent editing a chart or slider positive range',()=>{
 for(const kind of ['chart','slider']){const d=fresh(),e=component(kind);e.min=10;e.max=20;d.pages[0].blocks.push(e);assert.doesNotThrow(()=>validate(d));}
 const d=fresh(),e=component('joystick');e.min=10;e.max=20;d.pages[0].blocks.push(e);assert.throws(()=>validate(d));
});
