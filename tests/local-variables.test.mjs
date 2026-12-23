import test from 'node:test';
import assert from 'node:assert/strict';
import {scanLocalVariables} from '../src/code/local-variables.mjs';
test('local discovery distinguishes setup and loop lifetimes without exposing globals',()=>{
 const source='int global=5; void setup(){int disp=0;} void loop(){int disp=1; int red=0,green=2; int *pointer=nullptr; int array[2];}';
 const result=scanLocalVariables(source);assert.deepEqual(result.map(v=>[v.scope,v.name,v.value]),[['setup','disp',0],['loop','disp',1],['loop','red',0],['loop','green',2]]);
 for(const v of result)assert.equal(source.slice(v.from,v.to),v.name);
});
test('local discovery ignores conditionals, lambdas and member scopes and marks unknown initializers',()=>{
 const source='void f(){const int fixed{3}; float measured=readSensor(); auto fn=[](){int hidden=0;};\n#ifdef X\nint conditional=0;\n#endif\n}\nnamespace X {void g(){int hidden=2;}}';
 assert.deepEqual(scanLocalVariables(source).map(v=>[v.name,v.value,v.initialKnown,v.readonly]),[['fixed',3,true,true],['measured',null,false,false]]);
});

test('preparation targets exactly one local and retains the other function and all hooks',async()=>{
 const {prepareLocalVariable}=await import('../src/code/local-variables.mjs');
 const source='#include "src/pinway_web/runtime.h"\nvoid setup(){int disp=0; /* PinwayWeb:setup */ pinwayWebSetup();}\nvoid loop(){int disp=0; /* PinwayWeb:tick */ pinwayWebTick();}';
 const plan=prepareLocalVariable(source,scanLocalVariables(source)[0]);assert.match(plan.after,/int pw_setup_disp = 0;/);assert.match(plan.after,/auto& disp = ::pw_setup_disp;/);assert.match(plan.after,/loop\(\)\{int disp=0;/);assert.ok(plan.after.includes('/* PinwayWeb:setup */ pinwayWebSetup();'));
 assert.throws(()=>prepareLocalVariable('void setup(){}',plan.local));
});
test('preparation refuses unknown initializers, nested blocks and grouped declarations',async()=>{
 const {prepareLocalVariable}=await import('../src/code/local-variables.mjs');
 const source='void f(){int sensor=readSensor();int a=0,b=1;{int nested=0;}}';
 for(const variable of scanLocalVariables(source)){assert.equal(variable.canPrepare,false);assert.throws(()=>prepareLocalVariable(source,variable));}
});
test('preparation avoids collisions and preserves nested shadowing through a local reference',async()=>{
 const {prepareLocalVariable}=await import('../src/code/local-variables.mjs');const source='int pw_f_disp=9;void f(){int disp=0;{int disp=3;}disp++;}';
 const plan=prepareLocalVariable(source,scanLocalVariables(source)[0]);assert.equal(plan.name,'pw_f_disp_2');assert.match(plan.after,/\{int disp=3;\}/);assert.match(plan.after,/auto& disp = ::pw_f_disp_2;/);
});

test('hexadecimal F digits remain part of the value and constexpr requires manual preparation',()=>{
 const vars=scanLocalVariables('void f(){int a=0x1F;int b=0xFF;constexpr int n=4;}');assert.equal(vars[0].value,31);assert.equal(vars[1].value,255);assert.equal(vars[2].canPrepare,false);
});
