import {scanLocalVariables,prepareLocalVariable} from '../src/code/local-variables.mjs';
// Generates disposable projects and compiles them. Never uploads or opens ports.
import {build} from 'esbuild';
import {mkdtemp,mkdir,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {fresh,component,kinds} from '../src/web/model.mjs';
import {scanCodeSymbols} from '../src/web/code-symbols.mjs';
const client=await build({entryPoints:['src/web/client.js'],bundle:true,write:false,minify:true,format:'iife'});
const bundle=await build({entryPoints:['src/web/generate.mjs'],bundle:true,write:false,format:'esm',loader:{'.in':'text','.css':'text'}});
const {generate}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const root=await mkdtemp(join(tmpdir(),'pinway-web-compile-'));
let source='int brightness=20;\nbool enabled=false;\nString label="ready";\nvoid setBrightness(int value){brightness=value;}\nvoid moveJoystick(float x,float y){brightness=int(x+y);}\nvoid startMotor(){}\nvoid setup(){int disp=0;}\nvoid loop(){int disp=0;delay(10);}\n';
for(const scope of ['setup','loop'])source=prepareLocalVariable(source,scanLocalVariables(source).find(v=>v.scope===scope&&v.name==='disp')).after;
const symbols=scanCodeSymbols(source).symbols;
const doc=fresh();for(const kind of Object.keys(kinds)){const e=component(kind);if(['slider','value','text'].includes(kind))e.binding='brightness';if(kind==='text')e.binding='pw_setup_disp';if(kind==='slider')e.binding='pw_loop_disp';if(kind==='toggle')e.binding='enabled';if(kind==='input')e.binding='label';if(kind==='chart')e.series=[{binding:'brightness',color:'#75dfbc',label:'Brightness'}];if(kind==='slider')e.events.change={type:'call',name:'setBrightness',args:[{source:'value'}]};if(kind==='button')e.events.press={type:'call',name:'startMotor',args:[]};if(kind==='joystick'){e.events.change={type:'call',name:'moveJoystick',args:[{source:'x'},{source:'y'}]};e.events.disconnect={type:'call',name:'moveJoystick',args:[{source:'literal',value:0},{source:'literal',value:0}]};}doc.pages[0].blocks.push(e);}
const boards=process.argv.slice(2).length?process.argv.slice(2):['esp32:esp32:esp32','esp32:esp32:esp32c3','esp32:esp32:esp32s3'];
console.log('Fixtures: '+root);
for(const [index,board]of boards.entries()){
 const name='WebCheck'+index,dir=join(root,name);await mkdir(join(dir,'src/pinway_web'),{recursive:true});
 const result=generate(doc,symbols,board,source,name+'.ino',client.outputFiles[0].text);for(const [name,text]of Object.entries(result.files))await writeFile(join(dir,name),text);
 const env={...process.env,ARDUINO_DIRECTORIES_DATA:process.env.PINWAY_WEB_ARDUINO_DATA||join(process.env.HOME,'Library/Application Support/dev.binio.pinway.tauri/arduino-1.5.1-avr-1.8.8-esp-3.3.12'),ARDUINO_DIRECTORIES_USER:join(root,'Sketchbook')};
 const log=await new Promise(resolveResult=>{let output='';const p=spawn(resolve('.toolchain/runtime/arduino-cli'),['compile','--fqbn',board,'--build-path',join(root,'build'+index),dir],{env});p.stdout.on('data',b=>output+=b);p.stderr.on('data',b=>output+=b);p.on('error',e=>resolveResult({code:1,output:String(e)}));p.on('close',code=>resolveResult({code,output}));});
 await writeFile(join(root,name+'.log'),log.output);console.log(board+' '+(log.code?'FAIL':'PASS'));console.log(log.output.slice(-4000));if(log.code){process.exitCode=1;break;}
}
