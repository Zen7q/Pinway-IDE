import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fresh,component} from '../src/web/model.mjs';
import {scanCodeSymbols} from '../src/web/code-symbols.mjs';
const bundle=await build({entryPoints:['src/web/generate.mjs'],bundle:true,write:false,format:'esm',loader:{'.in':'text','.css':'text'}});
const {generate,integrateSketch}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const source='int brightness=20;\nvoid setBrightness(int value){brightness=value;}\nvoid setup(){}\nvoid loop(){delay(10);}\n';
test('portable generation has actual integration and keeps credentials out of assets',()=>{
 const d=fresh(),e=component('slider');e.binding='brightness';d.pages[0].blocks.push(e);const symbols=scanCodeSymbols(source).symbols;
 e.events.change={type:'call',name:'setBrightness',args:[{source:'value'}]};const result=generate(d,symbols,'esp32:esp32:esp32',source,'/tmp/Demo/Demo.ino','console.log("offline");');
 assert.match(result.files['Demo.ino'],/pinwayWebSetup/);assert.match(result.files['Demo.ino'],/pinwayWebDelay\(10\)/);assert.match(result.files['src/pinway_web/bindings.h'],/::setBrightness\(static_cast<int>\(value\)\)/);
 for(const name of ['index.html','panel.css','panel.js','panel.json'])assert.equal(result.files['src/pinway_web/'+name].includes(d.network.webPassword),false);
 assert.equal(result.files['src/pinway_web/runtime.cpp'].includes('OTA'),false);assert.ok(result.bytes>0);
});
test('integration is idempotent and does not rewrite comments, literals or members',()=>{
 const code='void setup(){const char* s="delay(10);";}\nvoid loop(){/* delay(3); */ device.delay(4);delay(5);}';
 const once=integrateSketch(code),twice=integrateSketch(once);assert.equal(once,twice);assert.equal((twice.match(/pinwayWebSetup\(\)/g)||[]).length,1);assert.equal((twice.match(/pinwayWebTick\(\)/g)||[]).length,2);assert.match(once,/device.delay\(4\)/);assert.match(once,/"delay\(10\);"/);assert.match(once,/\/\* delay\(3\); \*\//);
 assert.throws(()=>integrateSketch('void setup(){}'));
});
test('unsupported boards and missing bindings block generation',()=>{
 const d=fresh(),e=component('slider');e.binding='deleted';d.pages[0].blocks.push(e);assert.throws(()=>generate(d,[],'esp32:esp32:esp32',source,'Demo.ino','x'));
 e.binding='';assert.throws(()=>generate(d,[],'arduino:avr:uno',source,'Demo.ino','x'));
});
test('chart window remains selected and board memory limits are enforced',()=>{
 const d=fresh(),e=component('chart');e.series=[{binding:'brightness',label:'Brightness',color:'#75dfbc'}];e.history=20;d.pages[0].blocks.push(e);const symbols=scanCodeSymbols(source).symbols;
 const result=generate(d,symbols,'esp32:esp32:esp32',source,'Demo.ino','x');assert.equal(JSON.parse(result.files['src/pinway_web/panel.json']).pages[0].blocks[0].history,20);
 e.history=100;assert.throws(()=>generate(d,symbols,'esp8266:esp8266:nodemcuv2',source,'Demo.ino','x'),/60/);
});
test('GPIO controls read physical state and never expose arbitrary pin commands',()=>{
 const d=fresh(),e=component('toggle');e.events.change={type:'gpio',pin:2,mode:'value',level:false};d.pages[0].blocks.push(e);const result=generate(d,[],'esp32:esp32:esp32',source,'Demo.ino','x');const cpp=result.files['src/pinway_web/bindings.h'];assert.match(cpp,/digitalRead\(2\)/);assert.match(cpp,/pinMode\(2,OUTPUT\)/);assert.equal(cpp.includes('digitalWrite(value'),false);e.events.change.pin=99;assert.throws(()=>generate(d,[],'esp32:esp32:esp32',source,'Demo.ino','x'));
});
test('integration preserves reserved marker text inside literals and custom delay definitions',()=>{
 const code='const char* text="/* PinwayWeb:tick */ pinwayWebTick();";\nconst char* raw=R"tag(\n#include "src/pinway_web/runtime.h"\n)tag";\n#define delay(x) userDelay(x)\nvoid setup(){}\nvoid loop(){delay(5);}';const result=integrateSketch(code);assert.match(result,/text="\/\* PinwayWeb:tick \*\/ pinwayWebTick\(\);"/);assert.match(result,/#define delay\(x\) userDelay\(x\)/);assert.match(result,/loop\(\)\{[\s\S]*delay\(5\)/);assert.equal((result.match(/#include "src\/pinway_web\/runtime.h"/g)||[]).length,2);
});
