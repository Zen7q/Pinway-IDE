// Browser integration against a memory-only HTTP device mock. No hardware.
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {fresh,component} from '../src/web/model.mjs';
import {publicDocument} from '../src/web/network.mjs';
const client=await build({entryPoints:['src/web/client.js'],bundle:true,write:false,minify:true,format:'iife'});
const css=await readFile(new URL('../src/web/panel.css',import.meta.url),'utf8');
const doc=fresh();doc.updateMs=100;doc.navigation=true;
for(const [kind,text,binding]of [['slider','Brightness','brightness'],['value','Value','brightness'],['toggle','Enabled','enabled'],['button','Start',''],['chart','History',''],['joystick','Move','']]){const e=component(kind);e.text=text;e.binding=binding;e.valueType=kind==='toggle'?'boolean':'number';if(kind==='chart')e.series=[{binding:'brightness',color:'#75dfbc',label:'Brightness'}];doc.pages[0].blocks.push(e);}
doc.pages.push({id:'second',name:'Second',blocks:[]});doc.pages[0].blocks.find(e=>e.kind==='button').target='second';
const state={brightness:20,enabled:false,x:0,y:0},sessions=new Map(),owners=new Map(),commands=[];let offline=false,counter=0;
const html='<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/panel.css"><div id="connection"></div><main id="panel"></main><script src="/panel.js" defer></script>';
setInterval(()=>{const now=Date.now();for(const [id,control]of owners){const session=sessions.get(control.token);if(!session||now-session.seen>1800){owners.delete(id);state.x=0;state.y=0;commands.push({name:'disconnect',index:id});}}},50).unref();
createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost'),reply=(code,type,body)=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'});res.end(typeof body==='string'?body:JSON.stringify(body));};
 if(url.pathname==='/test/offline'){offline=url.searchParams.get('value')==='1';reply(200,'application/json',{offline});return;}
 if(url.pathname==='/test/state'){reply(200,'application/json',{state,commands,owners:[...owners.keys()]});return;}
 if(offline&&url.pathname.startsWith('/api/')){reply(503,'text/plain','Mock disconnected');return;}
 if(url.pathname==='/'){reply(200,'text/html',html);return;}
 if(url.pathname==='/panel.css'){reply(200,'text/css',css);return;}
 if(url.pathname==='/panel.js'){reply(200,'text/javascript',client.outputFiles[0].text);return;}
 if(url.pathname==='/panel.json'){reply(200,'application/json',publicDocument(doc));return;}
 if(url.pathname==='/api/session'){const token='test-session-'+(++counter);sessions.set(token,{seen:Date.now()});reply(200,'application/json',{token,period:100});return;}
 const token=req.headers['x-pinway-client'],session=sessions.get(token);if(!session||Date.now()-session.seen>1800){reply(401,'text/plain','Expired');return;}session.seen=Date.now();
 if(url.pathname==='/api/state'){reply(200,'application/json',{values:state,history:{brightness:[0,state.brightness]},owners:doc.pages[0].blocks.map((_,i)=>owners.has(i)?owners.get(i).token===token?1:2:0),ip:'127.0.0.1',mdns:null});return;}
 if(url.pathname==='/api/command'){let body='';for await(const part of req)body+=part;const data=new URLSearchParams(body),index=Number(data.get('component')),event=Number(data.get('event')),e=doc.pages[0].blocks[index];if(!e){reply(400,'text/plain','Invalid');return;}const owner=owners.get(index);if(owner&&owner.token!==token){reply(409,'text/plain','In use');return;}
  commands.push({index,event,value:data.get('value'),x:data.get('x'),y:data.get('y')});if(e.kind==='joystick'){if(event===1){owners.delete(index);state.x=0;state.y=0;}else{owners.set(index,{token});state.x=Number(data.get('x'));state.y=Number(data.get('y'));}}
  if(e.kind==='button'){if(event===0)owners.set(index,{token});if(event===1)owners.delete(index);}
  if(e.binding)state[e.binding]=e.kind==='toggle'?data.get('value')==='1':Number(data.get('value'));reply(200,'application/json',{ok:true});return;
 }reply(404,'text/plain','Not found');
}).listen(8469,'127.0.0.1',()=>console.log('Memory-only Web client harness http://127.0.0.1:8469'));
