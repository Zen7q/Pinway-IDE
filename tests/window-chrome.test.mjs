import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountWindowChrome} from '../src/window-chrome.mjs';
const settle = () => new Promise(resolve => setImmediate(resolve));
function harness(enabled = true) {
  const dom = new JSDOM('<header class="chrome"><div class="title drag"><span>Project</span></div><button id="verify">Verify</button></header><input id="editor">');
  const {document, MouseEvent, KeyboardEvent} = dom.window;
  const calls = [], errors = [];
  let maximized = false, resized;
  const chrome = enabled ? {
    async minimize(){calls.push('minimize');}, async close(){calls.push('requestClose');},
    async startDragging(){calls.push('drag');},
    async toggleMaximize(){maximized=!maximized;calls.push('maximize');},
    async isMaximized(){return maximized;}, async scaleFactor(){return 1.5;},
    async onResized(callback){resized=callback;}
  } : null;
  const mounted=mountWindowChrome({document,chrome,openMenu:async position=>calls.push(['menu',position]),reportError:error=>errors.push(error)});
  return {dom,document,MouseEvent,KeyboardEvent,calls,errors,mounted,resized:()=>resized()};
}
test('custom controls exist only on Windows and close requests preserve the host close flow', async()=>{
  const mac=harness(false);assert.equal(mac.mounted,null);assert.equal(mac.document.querySelector('.window-controls'),null);
  const h=harness();await settle();
  for(const id of ['minimize','maximize','close'])h.document.getElementById('window-'+id).click();
  await settle();
  assert.deepEqual(h.calls,['minimize','maximize','requestClose']);
  assert.equal(h.document.documentElement.hasAttribute('data-maximized'),true);
  assert.equal(h.document.getElementById('window-maximize').ariaLabel,'Відновити розмір вікна');
  h.document.getElementById('window-maximize').click();await settle();
  assert.equal(h.document.documentElement.hasAttribute('data-maximized'),false);
  assert.equal(h.document.getElementById('window-maximize').ariaLabel,'Розгорнути вікно');
  assert.equal(mountWindowChrome({document:h.document,chrome:{}}),null);
  assert.deepEqual(h.errors,[]);
});
test('dragging and double click ignore interactive controls; native menu keeps text focus and maps zoom/DPI',async()=>{
  const h=harness();await settle();
  const header=h.document.querySelector('header'),title=header.querySelector('.title span');
  title.dispatchEvent(new h.MouseEvent('mousedown',{button:0,detail:1,bubbles:true}));
  title.dispatchEvent(new h.MouseEvent('dblclick',{button:0,detail:2,bubbles:true}));
  const verify=h.document.getElementById('verify');
  verify.dispatchEvent(new h.MouseEvent('mousedown',{button:0,detail:1,bubbles:true}));
  verify.dispatchEvent(new h.MouseEvent('dblclick',{button:0,detail:2,bubbles:true}));
  await settle();assert.deepEqual(h.calls,['drag','maximize']);
  const input=h.document.getElementById('editor');input.focus();
  const menu=h.document.getElementById('application-menu');
  menu.getBoundingClientRect=()=>({left:12,bottom:48});
  Object.defineProperty(h.dom.window,'devicePixelRatio',{value:2.25});
  const event=new h.MouseEvent('mousedown',{button:0,bubbles:true,cancelable:true});menu.dispatchEvent(event);
  assert.equal(event.defaultPrevented,true);assert.equal(h.document.activeElement,input);
  menu.click();await settle();assert.deepEqual(h.calls.at(-1),['menu',{x:18,y:72}]);
  h.document.dispatchEvent(new h.KeyboardEvent('keydown',{key:'F10',bubbles:true,cancelable:true}));
  await settle();assert.equal(h.calls.filter(Array.isArray).length,2);
  assert.deepEqual(h.errors,[]);
});
