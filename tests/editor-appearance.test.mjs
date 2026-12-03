import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState, Compartment } from '@codemirror/state';
import { indentUnit } from '@codemirror/language';
import { codeScheme, editorExtensions, preferenceDefaults } from '../src/editor-appearance.mjs';

test('an explicit code palette stays independent of the interface brightness',()=>{
 const p={...preferenceDefaults,syntax:'dracula'};
 assert.equal(codeScheme(p,true),codeScheme(p,false));
 assert.notEqual(codeScheme(preferenceDefaults,true),codeScheme(preferenceDefaults,false));
});
test('changing editor appearance preserves text and cursor while applying indentation',()=>{
 const appearance=new Compartment();
 let state=EditorState.create({doc:'void setup() {}',extensions:[appearance.of(editorExtensions(preferenceDefaults,false))]});
 state=state.update({changes:{from:14,insert:'\n// unsaved'},selection:{anchor:17}}).state;
 const content=state.doc.toString(),cursor=state.selection.main.head;
 state=state.update({effects:appearance.reconfigure(editorExtensions({...preferenceDefaults,syntax:'github',tabSize:4},false))}).state;
 assert.equal(state.doc.toString(),content);assert.equal(state.selection.main.head,cursor);
 assert.equal(state.tabSize,4);assert.equal(state.facet(indentUnit),'    ');
});
