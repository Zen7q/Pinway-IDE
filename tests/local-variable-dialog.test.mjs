import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {prepareVariableDialog} from '../src/code/prepare-variable.js';
import {scanLocalVariables} from '../src/code/local-variables.mjs';
test('local preparation writes only after explicit confirmation and keeps conflicts open',async()=>{
 const dom=new JSDOM('<!doctype html><html><body></body></html>');globalThis.document=dom.window.document;
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new dom.window.Event('close'));};
 const source='void setup(){int disp=0;}',entry=scanLocalVariables(source)[0];let writes=0;
 const cancelled=prepareVariableDialog({source,entry,commit:async()=>{writes++;}});assert.equal(writes,0);document.querySelector('dialog button').click();assert.equal(await cancelled,null);assert.equal(writes,0);
 const confirmed=prepareVariableDialog({source,entry,commit:async plan=>{writes++;assert.equal(plan.before,source);assert.match(plan.after,/pw_setup_disp/);}});
 document.querySelector('dialog button:last-child').click();assert.equal(await confirmed,'pw_setup_disp');assert.equal(writes,1);
 const conflict=prepareVariableDialog({source,entry,commit:async()=>{throw Error('Code changed');}});document.querySelector('dialog button:last-child').click();await new Promise(r=>setTimeout(r,0));assert.equal(document.querySelector('dialog').open,true);assert.match(document.querySelector('dialog').textContent,/Code changed/);document.querySelector('dialog button').click();assert.equal(await conflict,null);dom.window.close();
});
