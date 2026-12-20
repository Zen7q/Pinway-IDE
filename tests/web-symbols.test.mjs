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
