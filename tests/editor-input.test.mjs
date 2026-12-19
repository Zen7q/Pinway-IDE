import test from 'node:test';
import assert from 'node:assert/strict';
import {EditorState} from '@codemirror/state';
import {indentWithTab} from '@codemirror/commands';
import {pastePlainText} from '../src/editor-input.mjs';

function view(doc='',anchor=0) {
  const target={state:EditorState.create({doc,selection:{anchor}})};
  target.dispatch=spec=>{target.state=target.state.update(spec).state;};
  return target;
}

test('pasting keeps the complete clipboard payload beyond 100 lines',()=>{
  const target=view();
  const text=Array.from({length:350},(_,index)=>`line ${index+1}`).join('\n');
  let prevented=false;
  assert.equal(pastePlainText(target,{clipboardData:{getData:type=>type==='text/plain'?text:''},preventDefault(){prevented=true;}}),true);
  assert.equal(target.state.doc.lines,350);
  assert.equal(target.state.doc.toString(),text);
  assert.equal(prevented,true);
});

test('Tab inserts the configured indentation and Shift-Tab removes it',()=>{
  const target=view('void setup() {\nSerial.begin(115200);\n}',15);
  assert.equal(indentWithTab.run(target),true);
  assert.equal(target.state.doc.line(2).text,'  Serial.begin(115200);');
  assert.equal(indentWithTab.shift(target),true);
  assert.equal(target.state.doc.line(2).text,'Serial.begin(115200);');
});
