import test from 'node:test';
import assert from 'node:assert/strict';
import {actionProblems,previewEvent,matches,mergeSymbols,validateManualSymbol,componentValueType} from '../src/web/bindings.mjs';
import {component,fresh,validate} from '../src/web/model.mjs';
const symbols=[{kind:'variable',name:'enabled',type:'boolean',cppType:'bool'},{kind:'variable',name:'level',type:'number',cppType:'uint8_t'},{kind:'function',name:'setBrightness',parameters:[{name:'value',cppType:'uint8_t',type:'number'}]},{kind:'function',name:'moveJoystick',parameters:[{name:'x',cppType:'float',type:'number'},{name:'y',cppType:'float',type:'number'}]}];
test('scalar writes reject type coercion, fractions, nonfinite and out of bounds',()=>{
 assert.equal(matches('1',symbols[1]),false);assert.equal(matches(256,symbols[1]),false);assert.equal(matches(.5,symbols[1]),false);assert.equal(matches(Infinity,symbols[1]),false);assert.equal(matches(255,symbols[1]),true);
 const e=component('slider');e.binding='level';assert.equal(previewEvent(e,'change',400,{level:20},symbols).values.level,20);
 assert.equal(previewEvent(e,'change',50,{level:20},symbols).values.level,50);
});
test('function argument sources require matching component and declared range',()=>{
 const e=component('slider'),a={type:'call',name:'setBrightness',args:[{source:'value'}]};assert.deepEqual(actionProblems(a,e,symbols),[]);
 e.max=300;assert.equal(actionProblems(a,e,symbols).length,1);e.max=100;
 a.args=[{source:'x'}];assert.equal(actionProblems(a,e,symbols).length,1);
 const joystick=component('joystick');const move={type:'call',name:'moveJoystick',args:[{source:'x'},{source:'y'}]};assert.deepEqual(actionProblems(move,joystick,symbols),[]);
});
test('preview describes calls without executing C++ or transport',()=>{
 const e=component('joystick');e.events.change={type:'call',name:'moveJoystick',args:[{source:'x'},{source:'y'}]};
 const r=previewEvent(e,'change',{x:10,y:20},{level:4},symbols);assert.deepEqual(r.values,{level:4});assert.match(r.messages[0],/moveJoystick\(10, 20\)/);
});
test('manual symbols persist and discovered declarations override manual signatures',()=>{
 const manual={name:'setBrightness',kind:'function',cppType:'void',parameters:[],manual:true};validateManualSymbol(manual);
 assert.deepEqual(mergeSymbols(symbols,[manual]),symbols);
 assert.throws(()=>validateManualSymbol({...manual,name:'run();'}));
 const d=fresh();d.symbols.push(manual);validate(d);d.symbols.push(manual);assert.throws(()=>validate(d));
});
test('incomplete editor actions remain saveable and visible as issues',()=>{
 const d=fresh(),e=component('button');e.events.press={type:'call',name:'',args:[]};d.pages[0].blocks.push(e);validate(d);assert.equal(actionProblems(e.events.press,e,symbols).length,1);
});
test('unbound numeric inputs infer payload types from function parameters',()=>{const e=component('input');e.events.change={type:'call',name:'setBrightness',args:[{source:'value'}]};assert.equal(componentValueType(e,symbols),'number');const select=component('select');select.events.change=e.events.change;assert.ok(actionProblems(select.events.change,select,symbols).length);select.options=['0','100'];assert.deepEqual(actionProblems(select.events.change,select,symbols),[]);});

test('preview rejects the complete command before any bound write or action',()=>{
 const e=component('input');e.binding='precise';e.events.change={type:'call',name:'integerArgument',args:[{source:'value'}]};
 const catalog=[{kind:'variable',name:'precise',cppType:'double',type:'number'},{kind:'function',name:'integerArgument',parameters:[{name:'value',cppType:'int',type:'number'}]}];
 const rejected=previewEvent(e,'change',20.5,{precise:20},catalog);assert.equal(rejected.accepted,false);assert.equal(rejected.values.precise,20);
 const accepted=previewEvent(e,'change',21,{precise:20},catalog);assert.equal(accepted.accepted,true);assert.equal(accepted.values.precise,21);
 e.binding='missing';e.events.change={type:'set',name:'precise',value:50};assert.equal(previewEvent(e,'change',21,{precise:20},catalog).values.precise,20);
});
