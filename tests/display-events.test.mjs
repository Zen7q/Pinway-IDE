import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,element,validate,interact,issues,duplicatePage,removePage} from '../src/display/model.mjs';
import {scenePlan,displayPresets} from '../src/display/hardware.mjs';
import {setEventAction} from '../src/display/interaction.mjs';
function fixture(){const d=fresh();d.hardware=structuredClone(displayPresets[0].hardware);Object.assign(d.canvas,{width:240,height:280,touch:true});d.variables=[{name:'disp',type:'number',source:'code',cppType:'int',value:0}];const e=element('button',d);e.input='touch';d.pages[0].elements=[e];for(const [event,value]of [['press',1],['release',0],['hold',2]])setEventAction(e,event,{type:'set',variable:'disp',value});return {d,e};}
test('Display independently previews and generates pressed/released/held writes to actual Code state',()=>{
 const {d,e}=fixture();validate(d);assert.deepEqual(issues(d),[]);
 let values={disp:0};for(const [event,value]of [['press',1],['hold',2],['release',0]]){values=interact(d,e,values,undefined,{},event).values;assert.equal(values.disp,value);}
 const plan=scenePlan(d),b=plan.pages[0].buttons[0];assert.equal(plan.variable.name,'disp');assert.deepEqual(b.press,{kind:4,target:1});assert.deepEqual(b.release,{kind:4,target:0});assert.deepEqual(b.hold,{kind:4,target:2});assert.equal(b.holdMs,600);
 d.variables[0].readonly=true;assert.throws(()=>scenePlan(d));assert.ok(issues(d).some(i=>i.text.includes('лише для читання')));assert.equal(interact(d,e,{disp:9},undefined,{},'press').values.disp,9);
});
test('all event bindings validate ranges, missing targets and GPIO sharing, preserving legacy release',()=>{
 const {d,e}=fixture();e.events.press.value=300;assert.throws(()=>scenePlan(d),/ціле значення/);e.events.press.value=1;e.holdMs=1;assert.throws(()=>validate(d));delete e.holdMs;
 e.events.hold={type:'set',variable:'missing',value:2};assert.ok(issues(d).some(i=>i.text.includes('змінної дії немає')));assert.throws(()=>scenePlan(d));
 delete e.events;setEventAction(e,'release',{type:'gpio',pin:14,level:false});setEventAction(e,'press',{type:'gpio',pin:14,level:true});let plan=scenePlan(d);assert.equal(plan.mode,'gpio');assert.equal(plan.pages[0].buttons[0].press.kind,3);assert.equal(plan.pages[0].buttons[0].release.target,0);
 e.events.press.pin=13;assert.throws(()=>scenePlan(d),/одним виходом|зайнятий/);
});
test('event navigation survives page duplication and incoming links are removed consistently',()=>{
 const {d,e}=fixture();setEventAction(e,'press',{type:'navigate',page:d.pages[0].id});const copy=duplicatePage(d,d.pages[0].id);assert.equal(d.pages[1].elements[0].events.press.page,copy);removePage(d,copy);assert.ok(validate(d));
 e.events.hold={type:'navigate',page:'missing'};assert.ok(issues(d).some(i=>i.text.includes('сторінки переходу немає')));
});
