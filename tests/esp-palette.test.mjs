import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {styleEspArtwork,espPalette} from '../src/designer/esp-palette.mjs';
const esp=JSON.parse(await readFile(new URL('../assets/build-esp/catalog.json',import.meta.url),'utf8'));
const boards=JSON.parse(await readFile(new URL('../assets/build-boards/catalog.json',import.meta.url),'utf8'));
const extra=['board-d1b3e7aa017e','board-777b38272688','board-02f929201369','board-40c5f483a96f'];
const files=[...esp.map(d=>({...d,folder:'build-esp'})),...boards.filter(d=>extra.includes(d.kind)).map(d=>({...d,folder:'build-boards'}))];
const paint=new Set(['fill','stroke','stop-color']);
const stripPaint=style=>style.split(';').filter(s=>!/^\s*(fill|stroke|stop-color)\s*:/.test(s)).join(';');
test('ESP material styling preserves all board geometry, text and pin anchors; Seeed stays byte-identical',async()=>{
 for(const def of files){
  const source=await readFile(new URL('../assets/'+def.folder+'/'+def.file,import.meta.url),'utf8');const styled=styleEspArtwork(def.kind,source);
  if(def.kind.includes('seeed')){assert.equal(styled,source);continue;}
  assert.notEqual(styled,source,def.kind);if(!extra.includes(def.kind))assert.ok(styled.includes(espPalette.pcb),def.kind);
  const a=new JSDOM(source,{contentType:'image/svg+xml'}),b=new JSDOM(styled,{contentType:'image/svg+xml'});
  try{
   const old=[...a.window.document.querySelectorAll('*')],next=[...b.window.document.querySelectorAll('*')];assert.equal(next.length,old.length);
   old.forEach((node,i)=>{const current=next[i];assert.equal(current.tagName,node.tagName);assert.equal(current.textContent,node.textContent);
    const attrs=e=>Object.fromEntries([...e.attributes].filter(x=>!paint.has(x.name)).map(x=>[x.name,x.name==='style'?stripPaint(x.value):x.value]));
    assert.deepEqual(attrs(current),attrs(node),`${def.kind}: ${node.id||node.tagName}`);
   });
  }finally{a.window.close();b.window.close();}
 }
});
test('styling is scoped to ESP and preserves RGB LED colors and transparent contacts',()=>{
 const svg='<svg><path fill="#ff0000"/><path fill="#001fff"/><path fill="#00db2e"/><circle id="contact0" cx="1" cy="2" fill="none" opacity="0"/></svg>';
 assert.equal(styleEspArtwork('board-esp32-s3-supermini',svg),svg);assert.equal(styleEspArtwork('custom-photo',svg),svg);
 assert.equal(styleEspArtwork('board-seeed-xiao-esp32c6','<svg fill="#333333"/>'),'<svg fill="#333333"/>');
});

test('original blue, red and pale blue PCB finishes are retained',async()=>{
 for(const [kind,color] of [['board-40c5f483a96f','#0d4c75'],['board-777b38272688','#0d4c75'],['board-02f929201369','#c62717'],['board-d1b3e7aa017e','#ebf5fe']]){
  const source=await readFile(new URL('../assets/build-boards/'+kind+'.svg',import.meta.url),'utf8');
  const styled=styleEspArtwork(kind,source);assert.ok(source.includes(color));assert.ok(styled.includes(color),kind);
 }
});
