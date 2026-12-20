import test from 'node:test';
import assert from 'node:assert/strict';
import {pinClaims,gpioIssues} from '../src/web/pins.mjs';
import {fresh,component,duplicatePage,validate,issues} from '../src/web/model.mjs';
test('Code, Display and Build GPIO conflicts require explicit sharing',()=>{
 const claims=pinClaims('pinMode(2,OUTPUT); // pinMode(3,OUTPUT);',{hardware:{pins:{LCD_CS:5}},pages:[{elements:[{name:'LED',action:{type:'gpio',pin:4}}]}]},{parts:[{uid:'board',kind:'esp32'}],links:[{a:{part:'board',pin:'GPIO12'},b:{part:'led',pin:'A'}}]});assert.deepEqual(claims.map(c=>c.pin),[2,5,4,12]);
 const d=fresh(),e=component('button');e.events.press={type:'gpio',pin:2,level:true};d.pages[0].blocks.push(e);assert.ok(gpioIssues(d,'esp32:esp32:esp32',claims).some(i=>i.severity==='critical'));d.sharedPins=[2];assert.ok(!gpioIssues(d,'esp32:esp32:esp32',claims).some(i=>i.severity==='critical'));e.events.press.pin=5;d.sharedPins=[5];assert.ok(gpioIssues(d,'esp32:esp32:esp32',claims).some(i=>i.severity==='critical'));
});
test('group duplication preserves membership without duplicate identifiers',()=>{
 const d=fresh(),p=d.pages[0];p.groups=[{id:'group',name:'Controls',layout:'row'}];const e=component('toggle');e.group='group';p.blocks.push(e);duplicatePage(d,p.id);validate(d);assert.notEqual(d.pages[1].groups[0].id,'group');assert.equal(d.pages[1].blocks[0].group,d.pages[1].groups[0].id);assert.deepEqual(issues(d),[]);
});
test('graph channels retain broken bindings as visible issues',()=>{
 const d=fresh(),e=component('chart');e.series=[{binding:'missing',color:'#75dfbc',label:'Sensor'}];d.pages[0].blocks.push(e);validate(d);assert.ok(issues(d).some(i=>i.code==='chart'));assert.equal(e.series.length,1);
});
