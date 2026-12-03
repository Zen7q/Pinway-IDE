import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState, Compartment } from '@codemirror/state';
import { indentUnit } from '@codemirror/language';
import { codeScheme, editorExtensions, preferenceDefaults } from '../src/editor-appearance.mjs';

test('automatic syntax colors follow each interface palette, including dark-to-dark changes',()=>{
 const p={...preferenceDefaults,syntax:'auto'};
 const colors=['dark','midnight','nord','graphite'].map(theme=>codeScheme({...p,theme},false).keyword);
 assert.equal(new Set(colors).size,4);
 assert.notEqual(codeScheme({...p,theme:'system'},true).keyword,codeScheme({...p,theme:'system'},false).keyword);
});
test('explicit syntax choices survive interface palette changes and adapt contrast to light surfaces',()=>{
 const p={...preferenceDefaults,syntax:'dracula'};
 assert.equal(codeScheme({...p,theme:'nord'},false).keyword,codeScheme({...p,theme:'graphite'},false).keyword);
 assert.notEqual(codeScheme(p,true).keyword,codeScheme(p,false).keyword);
 assert.notEqual(codeScheme({...p,syntax:'github'},false).string,codeScheme({...p,syntax:'github'},true).string);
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
