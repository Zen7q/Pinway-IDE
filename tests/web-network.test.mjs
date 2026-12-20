import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultNetwork,networkIssues,publicDocument,randomPassword} from '../src/web/network.mjs';
import {fresh} from '../src/web/model.mjs';
test('new panels have separate generated passwords and protected defaults',()=>{
 const n=defaultNetwork();assert.match(n.apPassword,/^[a-z0-9]{8}$/);assert.match(n.webPassword,/^[a-z0-9]{16}$/);assert.equal(n.passwordEnabled,true);assert.deepEqual(networkIssues(n),[]);
});
test('SSID validation counts bytes and AP passwords obey PSK requirements',()=>{
 const n=defaultNetwork();n.apSsid='я'.repeat(17);assert.equal(networkIssues(n).length,1);n.apSsid='я'.repeat(16);assert.deepEqual(networkIssues(n),[]);n.apPassword='short';assert.equal(networkIssues(n).length,1);n.apPassword='a'.repeat(64);assert.deepEqual(networkIssues(n),[]);n.hostname='bad.local';assert.equal(networkIssues(n).length,1);
});
test('generated public assets contain no network credentials or manual symbols',()=>{
 const d=fresh();d.network.ssid='PRIVATE_SSID';d.network.staPassword='private-password';d.symbols=[{name:'privateSymbol'}];const text=JSON.stringify(publicDocument(d));for(const s of [d.network.apPassword,d.network.webPassword,'PRIVATE_SSID','private-password','privateSymbol'])assert.equal(text.includes(s),false);assert.ok(d.network.apPassword);
});
test('password generation discards bytes outside its uniform alphabet range',()=>{
 const rng={getRandomValues(array){array.set([255,254,253,252,0,35,36,71,...Array(24).fill(1)]);return array;}};assert.equal(randomPassword(4,rng),'a9a9');
});
