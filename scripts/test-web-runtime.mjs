import {build} from 'esbuild';
import {mkdtemp,mkdir,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fresh,component} from '../src/web/model.mjs';
import {scanCodeSymbols} from '../src/web/code-symbols.mjs';
const bundled=await build({entryPoints:['src/web/generate.mjs'],bundle:true,write:false,format:'esm',loader:{'.in':'text','.css':'text'}});
const {generate}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
const dir=await mkdtemp(join(tmpdir(),'pinway-web-runtime-test-'));await mkdir(join(dir,'src/pinway_web'),{recursive:true});
const doc=fresh();doc.network.mode='sta';doc.network.ssid='TestNetwork';doc.network.staPassword='test-pass';doc.updateMs=100;
const source='int brightness=20;\nfloat motorX=0;\nfloat motorY=0;\nint holds=0;\ndouble precise=20;\ndouble tiny=1e-8;\nint calls=0;\nvoid integerArgument(int value){calls++;}\nvoid move(float x,float y){motorX=x;motorY=y;}\nvoid start(){motorX=100;}\nvoid stop(){motorX=0;motorY=0;}\nvoid hold(){holds++;}\nvoid setup(){}\nvoid loop(){}\n';
for(const kind of ['slider','value','button','joystick']){const e=component(kind);if(kind==='slider'||kind==='value')e.binding='brightness';if(kind==='button'){e.events.press={type:'call',name:'start',args:[]};e.events.release={type:'call',name:'stop',args:[]};e.events.hold={type:'call',name:'hold',args:[]};}if(kind==='joystick'){e.events.change={type:'call',name:'move',args:[{source:'x'},{source:'y'}]};e.events.disconnect={type:'call',name:'stop',args:[]};}doc.pages[0].blocks.push(e);}
const input=component('input');input.binding='precise';input.events.change={type:'call',name:'integerArgument',args:[{source:'value'}]};doc.pages[0].blocks.push(input);
const chart=component('chart');chart.series=[{binding:'tiny',label:'Tiny',color:'#75dfbc'}];doc.pages[0].blocks.push(chart);
const result=generate(doc,scanCodeSymbols(source).symbols,'esp32:esp32:esp32',source,'Demo.ino','/* host test */');for(const [file,text]of Object.entries(result.files))await writeFile(join(dir,file),text);
await writeFile(join(dir,'stubs.h'),await readFile('tests/web-runtime-host/stubs.h'));
for(const name of ['Arduino.h','WiFi.h','WebServer.h','ESPmDNS.h','LittleFS.h','Preferences.h','DNSServer.h','esp_random.h','ESP8266WiFi.h','ESP8266WebServer.h','ESP8266mDNS.h','user_interface.h'])await writeFile(join(dir,name),'#pragma once\n#include "stubs.h"\n');
const main=await readFile('tests/web-runtime-host/main.cpp','utf8');await writeFile(join(dir,'main.cpp'),main);
for(const platform of ['ESP32','ESP8266']){
 let out=spawnSync('clang++',['-std=c++17','-D'+platform,'-ferror-limit=3','-I'+dir,'main.cpp','-o','runtime-test-'+platform],{cwd:dir,encoding:'utf8'});if(out.status!==0){console.error(out.stderr?.slice(-5000),out.error?.message,out.signal);process.exit(1);}out=spawnSync(join(dir,'runtime-test-'+platform),[],{encoding:'utf8'});console.log(platform+': '+out.stdout);if(out.status!==0){console.error(out.stderr,out.error?.message,out.signal);process.exit(out.status||1);}
}
console.log('Actual generated C++ runtime passed with host-only Wi-Fi/HTTP substitutes. '+dir);
