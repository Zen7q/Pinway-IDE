import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {catalogLocation,catalogItems,catalogSections,catalogVisible,compareCatalogItems} from '../src/designer/catalog.mjs';
const esp=JSON.parse(await readFile(new URL('../assets/build-esp/catalog.json',import.meta.url),'utf8'));
const defs=[...JSON.parse(await readFile(new URL('../assets/build-boards/catalog.json',import.meta.url),'utf8')),...esp];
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
 assert.ok(catalogItems(defs,['boards','arduino']).every(d=>d.group==='Arduino boards'||/^Arduino\b/.test(d.title)));
});

test('sourced ESP boards have illustrations, unique contact names and valid provenance',async()=>{
 const expected={'board-esp32-devkit-v1':30,'board-esp32-devkitc-v4':38,'board-esp32-c3-devkitc-02':30,'board-esp32-c3-supermini':16,'board-esp32-s3-devkitc-1':44,'board-esp32-s3-supermini':18,'board-seeed-xiao-esp32c5':14,'board-seeed-xiao-esp32c3':14,'board-seeed-xiao-esp32s3':14,'board-seeed-xiao-esp32c6':14};
 assert.equal(esp.length,Object.keys(expected).length);
 for(const def of esp){
  assert.equal(def.pins.length,expected[def.kind],def.title);
  assert.equal(new Set(def.pins.map(p=>p.id)).size,def.pins.length);
  assert.deepEqual(catalogLocation(def),['boards','esp']);
  const svg=await readFile(new URL('../assets/build-esp/'+def.file,import.meta.url),'utf8');
  assert.ok(svg.includes('<svg')||svg.includes('<ns0:svg')||svg.includes('<svg:svg'));
  assert.ok(!/<script|<foreignObject|<image\b/i.test(svg));
  assert.match(def.source,/github\.com\/[^/]+\/[^/]+\/blob\/[0-9a-f]{40}\//);
  assert.ok(['MIT','CC-BY-SA-3.0','CC-BY-SA-4.0','GPL-3.0-only'].includes(def.license));
  for(const p of def.pins)assert.ok(p.x>=0&&p.x<=def.width&&p.y>=0&&p.y<=def.height);
  for(const power of ['GND','3V3','5V']){const pins=def.pins.filter(p=>p.id===power||p.id.startsWith(power+' ('));if(pins.length>1){assert.ok(pins[0].bus);assert.ok(pins.every(p=>p.bus===pins[0].bus));}}
 }
 assert.equal(esp.find(d=>d.kind==='board-esp32-s3-supermini').pins[0].id,'TX/GPIO43');
 assert.ok(esp.find(d=>d.kind==='board-seeed-xiao-esp32c5').pins.some(p=>p.id==='D2/GPIO25'));
 assert.ok(esp.find(d=>d.kind==='board-esp32-c3-devkitc-02').pins.some(p=>p.id==='TX/GPIO21'));
});
test('ESP searches accept spaces and hyphens; legacy placeholders are hidden',()=>{
 for(const query of ['ESP32 C3','ESP32C3','ESP32-C3'])assert.ok(catalogItems(defs,[],query).some(d=>d.kind==='board-esp32-c3-supermini'));
 assert.ok(catalogItems(defs,[],'ESP32 WROOM').some(d=>d.kind==='board-esp32-devkit-v1'));
 assert.ok(!catalogVisible({kind:'uno'}));assert.ok(!catalogVisible({kind:'esp32'}));
 assert.ok(catalogItems([...defs,{kind:'uno',title:'Arduino Uno'},{kind:'esp32',title:'ESP32 DevKit'}]).every(catalogVisible));
 assert.ok(catalogItems(defs,[],'Arduino Uno').length);
});

test('Adafruit ESP boards stay with their manufacturer and common ESP boards come first',()=>{
 const adafruit=defs.filter(d=>d.group==='ESP boards'&&/adafruit|huzzah/i.test(d.title));assert.ok(adafruit.length>10);
 for(const d of adafruit)assert.deepEqual(catalogLocation(d),['boards','adafruit'],d.title);
 const items=catalogItems(defs,['boards','esp']).sort((a,b)=>compareCatalogItems(a,b,['boards','esp']));
 assert.deepEqual(items.slice(0,2).map(d=>d.kind),['board-esp32-devkit-v1','board-esp32-c3-supermini']);
 assert.ok(items.every(d=>!/adafruit|huzzah|^Arduino\b/i.test(d.title)));
});
