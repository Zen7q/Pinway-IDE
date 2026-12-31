import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {sameSerialDevice,serialControls} from '../src/serial-session.mjs';

const source=await readFile(new URL('../src/ui.js',import.meta.url),'utf8');
const device=(serial='',vid='0x1A86',pid='0x55D3',address='/dev/cu.usbmodem1')=>({address,key:`${address}|${vid}|${pid}|${serial}`});
test('discovery metadata enrichment keeps the same selected USB device',()=>{
  assert(sameSerialDevice(device(),device('ABC','1a86','55d3')));
  assert(sameSerialDevice(device('ABC'),device()));
  for(const other of [device('OTHER'),device('ABC','303a'),device('ABC','1a86','0001'),device('ABC','1a86','55d3','/dev/cu.usbmodem2')])assert(!sameSerialDevice(device('ABC'),other));
  assert(!sameSerialDevice({address:'x'},{address:'x'}));
});
test('an existing monitor can send and close while a long compile runs, but not reopen a busy port',()=>{
  assert.deepEqual(serialControls('build','p','p'),{send:true,toggle:true});
  assert.deepEqual(serialControls('build','p',''),{send:false,toggle:false});
  assert.deepEqual(serialControls('probe','p','p'),{send:false,toggle:false});
});
test('actual submit handler sends during compilation and preserves unsent text on errors',async()=>{
  const handler=source.slice(source.indexOf("$('serial-send').onsubmit"),source.indexOf("$('clear').onclick"));
  for(const fail of [false,true]){
    const elements={'serial-send':{},'serial-command':{value:'hello'},'serial-ending':{value:'crlf'}};
    const calls=[],state={$:id=>elements[id],monitorPort:'p',devicePort:'p',task:'build',serialControls,error(){},call:async(action,p)=>{calls.push([action,p]);if(fail)throw Error('Port closed');}};
    vm.runInNewContext(handler,state);await elements['serial-send'].onsubmit({preventDefault(){}});
    assert.equal(calls.length,1);assert.equal(calls[0][0],'serialSend');assert.equal(calls[0][1].text,'hello\r\n');assert.equal(elements['serial-command'].value,fail?'hello':'');
  }
});

function buildHarness({close=false,disconnect=false,webPending=false}={}){
  const calls=[],port=device('ABC'),elements={baud:{value:'115200'}};
  let resolveWeb;
  const waiting=webPending?new Promise(r=>resolveWeb=r):null;
  const state={project:{root:'/test'},task:'',changing:false,board:{id:'esp32:esp32:esp32'},options:{},devicePort:port.address,devices:[port],monitorPort:port.address,serialCloseRevision:0,
    files:new Map(),report:[],installation:{has:()=>true},web:{dirty:false},display:{prepareBuild:async()=>null},sameSerialDevice,
    $:id=>elements[id]||{hidden:true},showPanel(){},error(e){throw e;},closeMenus(){},status(){},clearLog(){},renderProblems(){},showDiagnostics(){},append(){},renderTree(){},loadFolder:async()=>{},save:async()=>{},
    setTask(value){state.task=value;},refreshPorts:async()=>{if(disconnect)state.devices=[];return true;},
    call:async(action,p)=>{calls.push([action,p]);if(action==='web'){if(waiting)await waiting;return null;}if(action==='build'){state.monitorPort='';if(close)state.serialCloseRevision++;return {diagnostics:[],ok:true,message:'done'};}}
  };
  vm.createContext(state);vm.runInContext(source.slice(source.indexOf('async function build(upload)'),source.indexOf('async function toggleSerial()')),state);
  return {state,calls,resolveWeb:()=>resolveWeb?.(null),run:()=>vm.runInContext('build(true)',state)};
}
test('upload restores a previously open monitor after releasing the port',async()=>{
  const h=buildHarness();await h.run();assert.equal(h.state.task,'');assert(h.calls.some(([a])=>a==='serialOpen'));
});
test('upload never reopens a monitor explicitly closed by the user or a missing device',async()=>{
  for(const options of [{close:true},{disconnect:true}]){const h=buildHarness(options);await h.run();assert(!h.calls.some(([a])=>a==='serialOpen'));}
});
test('Upload reserves busy state before asynchronous Web preparation to prevent duplicate builds',async()=>{
  const h=buildHarness({webPending:true}),first=h.run();assert.equal(h.state.task,'build');await h.run();h.resolveWeb();await first;assert.equal(h.calls.filter(([a])=>a==='build').length,1);
});
test('a slow pre-upload discovery reply cannot clear the port after the upload finishes',async()=>{
  let complete;
  const state={task:'',portScanRevision:0,call:()=>new Promise(r=>complete=r),devices:[device('ABC')],devicePort:'/dev/cu.usbmodem1',lastPorts:'initial',seen:new Set(),project:{},sameSerialDevice,
    $:()=>({}),renderPorts(){},libraryControls(){}};
  vm.createContext(state);
  vm.runInContext(source.slice(source.indexOf('function setTask(value)'),source.indexOf('async function detect(device)')),state);
  vm.runInContext(source.slice(source.indexOf('async function refreshPorts()'),source.indexOf('async function poll()')),state);
  const pending=vm.runInContext('refreshPorts()',state);
  vm.runInContext("setTask('build');setTask('');",state);
  complete([]);assert.equal(await pending,false);assert.equal(state.devicePort,'/dev/cu.usbmodem1');assert.equal(state.lastPorts,'initial');
});
