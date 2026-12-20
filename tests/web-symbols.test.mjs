import test from 'node:test';
import assert from 'node:assert/strict';
import {scanCodeSymbols} from '../src/web/code-symbols.mjs';
test('suggests scalar free functions and arguments while rejecting complex signatures',()=>{
 const {symbols}=scanCodeSymbols(`int brightness=20;
 void setBrightness(int value) { brightness=value; }
 void moveJoystick(float x, float y) {}
 void startMotor() {}
 void unsupported(int *value) {}
 namespace Device { void hidden() {} }
 void setup() { int local=0; }
 void loop() {}
 // void fake() {}
 `);
 assert.deepEqual(symbols.map(s=>s.name),['brightness','setBrightness','moveJoystick','startMotor']);
 assert.deepEqual(symbols[2].parameters.map(p=>p.name),['x','y']);
});
test('conditional definitions and overloads require an explicit adapter',()=>{
 const {symbols,warnings}=scanCodeSymbols(`#ifdef BOARD\nvoid conditional() {}\n#endif\nvoid f(int v) {}\nvoid f(bool v) {}`);
 assert.deepEqual(symbols,[]);assert.equal(warnings.length,1);
});
test('simple String globals and typed text function parameters are discovered',()=>{const {symbols}=scanCodeSymbols('String title="Lamp"; void setTitle(String value) {title=value;} void setup(){String local="no";}');assert.equal(symbols.find(s=>s.name==='title').value,'Lamp');assert.equal(symbols.find(s=>s.name==='setTitle').parameters[0].type,'text');assert.ok(!symbols.some(s=>s.name==='local'));});
test('multi-word scalar function types are preserved',()=>{const {symbols}=scanCodeSymbols('unsigned long measure(unsigned int count, unsigned short pin) {return count+pin;}');assert.equal(symbols[0].cppType,'unsigned long');assert.deepEqual(symbols[0].parameters.map(p=>p.cppType),['unsigned int','unsigned short']);});
