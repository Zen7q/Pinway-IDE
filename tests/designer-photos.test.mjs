import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundled=await build({entryPoints:['src/designer/photo-boards.js'],bundle:true,format:'esm',write:false,platform:'node'});
const {photoBounds,photoDefinition,removePhotoBackground,illustratePhoto}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
test('photo trim keeps foreground and leaves non-uniform backgrounds intact',()=>{
 const width=100,height=80,data=new Uint8ClampedArray(width*height*4).fill(255);
 for(let y=20;y<60;y++)for(let x=30;x<70;x++){const i=(y*width+x)*4;data[i]=0;data[i+1]=100;data[i+2]=70;}
 const box=photoBounds({data,width,height});assert.deepEqual(box,{x:28,y:18,width:44,height:44});
 data[0]=0;assert.deepEqual(photoBounds({data,width,height}),{x:0,y:0,width,height});
 assert.deepEqual(photoBounds({data:new Uint8ClampedArray(16),width:2,height:2}),{x:0,y:0,width:2,height:2});
});
test('photo definitions expose contacts only in Breadboard',()=>{
 const photo={id:'photo-one',name:'Board',width:200,height:100,pins:[{id:'GND',x:10,y:10,bus:''}]};
 const def=photoDefinition(photo);assert.equal(def.kind,photo.id);assert.equal(def.shapes.breadboard.terminals[0].id,'GND');
 for(const mode of ['schematic','pcb'])assert.deepEqual(def.shapes[mode],{width:0,height:0,terminals:[]});
});

test('background becomes transparent while white markings inside a green board remain',()=>{
 const width=20,height=20,data=new Uint8ClampedArray(width*height*4).fill(255);
 for(let y=4;y<16;y++)for(let x=4;x<16;x++){const i=(y*width+x)*4;data[i]=20;data[i+1]=100;data[i+2]=55;}
 const white=(10*width+10)*4;data.set([255,255,255,255],white);
 const result=removePhotoBackground({data,width,height});
 assert.equal(result.data[3],0);assert.equal(result.data[(4*width+4)*4+3],255);assert.equal(result.data[white+3],255);assert.equal(data[3],255);
});

test('illustration flattens photo colours and keeps cutout transparency',()=>{
 const width=5,height=5,data=new Uint8ClampedArray(width*height*4);
 for(let n=0;n<width*height;n++)data.set([24+n%3,108+n%4,65+n%2,255],n*4);
 data[3]=0;const out=illustratePhoto({data,width,height});
 assert.equal(out.data[3],0);assert.deepEqual([...out.data.slice(48,51)],[56,104,56]);assert.equal(data[48],24);
});
