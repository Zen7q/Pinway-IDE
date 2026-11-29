import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {catalogLocation,catalogItems,catalogSections} from '../src/designer/catalog.mjs';
const defs=JSON.parse(await readFile(new URL('../assets/build-boards/catalog.json',import.meta.url),'utf8'));
test('all bundled components have one reachable category and subsection',()=>{
 const categories=catalogSections(defs);assert.equal(categories.reduce((n,s)=>n+s.count,0),defs.length);
 assert.ok(categories.some(s=>s.id==='boards'));assert.ok(categories.some(s=>s.id==='sensors'));
 for(const category of categories){const sections=catalogSections(defs,category.path);assert.equal(sections.reduce((n,s)=>n+s.count,0),category.count);for(const section of sections)assert.equal(catalogItems(defs,section.path).length,section.count);}
 assert.deepEqual(catalogLocation({kind:'uno',group:'Development boards'}),['boards','arduino']);
 assert.deepEqual(catalogLocation({photo:{},group:'My boards'}),['mine','imported']);
});
test('global search finds sensors while browsing boards',()=>{
 const found=catalogItems(defs,['boards','arduino'],'HC-SR04');assert.ok(found.length);assert.ok(found.every(d=>d.title.includes('HC-SR04')));
 assert.ok(catalogItems(defs,[],'датчики').length>100);
 assert.ok(catalogItems(defs,['boards','arduino']).every(d=>d.group==='Arduino boards'));
});
