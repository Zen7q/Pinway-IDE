import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ledStarter} from '../src/designer/starter.mjs';
const catalog=JSON.parse(await readFile(new URL('../assets/build-boards/catalog.json',import.meta.url),'utf8'));
const uno=catalog.find(d=>d.kind==='board-8a07a2fb8fc0');
test('welcome LED circuit uses Uno Rev3 and a current-limited 3V3 → 150Ω → anode → cathode → GND loop',()=>{
 let n=0;const c=ledStarter({shapes:{breadboard:{terminals:uno.pins}}},()=>`id-${++n}`);const [board,r,led]=c.parts;
 assert.equal(board.kind,uno.kind);assert.equal(r.value,150);assert.equal(c.parts.length,3);
 assert.deepEqual(c.links.map(l=>[l.a.part,l.a.pin,l.b.part,l.b.pin]),[[board.uid,'3V3',r.uid,'1'],[r.uid,'2',led.uid,'A'],[led.uid,'K',board.uid,'GND (3)']]);
 for(const link of c.links)for(const contact of [link.a,link.b])if(contact.part===board.uid)assert.ok(uno.pins.some(p=>p.id===contact.pin));
 assert.ok(r.poses.breadboard.y>board.poses.breadboard.y+uno.height);
 assert.ok(led.poses.breadboard.x>board.poses.breadboard.x+uno.width);assert.ok(led.poses.breadboard.y<board.poses.breadboard.y);
 for(const route of Object.values(c.routing))for(const point of route.points.breadboard)assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y));
 assert.equal(new Set([...c.parts,...c.links].map(p=>p.uid)).size,6);
});
