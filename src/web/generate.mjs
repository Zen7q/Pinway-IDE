import {validate,issues} from './model.mjs';
import {cppTypes,typedSymbol,matches,componentValueType} from './bindings.mjs';
import {publicDocument} from './network.mjs';
import {capability,resourceIssues} from './capabilities.mjs';
import {gpioIssues} from './pins.mjs';
import runtimeHeader from './runtime.h.in';
import runtimeSource from './runtime.cpp.in';
import panelCss from './panel.css';
const encoded=value=>new TextEncoder().encode(value);
export const cppString=value=>'"'+[...encoded(String(value))].map(n=>'\\'+n.toString(8).padStart(3,'0')).join('')+'"';
const number=value=>{if(!Number.isFinite(value))throw Error('Некоректне число C++.');return String(value);};
const literal=value=>typeof value==='string'?`String(${cppString(value)})`:typeof value==='boolean'?String(value):number(value);
const events=['press','release','hold','change','disconnect'];
const quotedOrComment=/R"([^ ()\\\t\r\n]{0,16})\([\s\S]*?\)\1"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
function removeHooks(source){
 const spans=[...source.matchAll(quotedOrComment)],edits=[];
 for(const m of spans){const marker=m[0].match(/^\/\* PinwayWeb:(setup|tick) \*\/$/);if(!marker)continue;const call=source.slice(m.index+m[0].length).match(new RegExp('^[ \\t]*pinwayWeb'+(marker[1]==='setup'?'Setup':'Tick')+'\\(\\);\\n?'));if(call)edits.push([m.index>0&&source[m.index-1]==='\n'?m.index-1:m.index,m.index+m[0].length+call[0].length]);}
 for(const m of source.matchAll(/^#include "src\/pinway_web\/(?:runtime|bindings)\.h"[ \t]*\r?\n?/gm))if(!spans.some(s=>m.index>=s.index&&m.index<s.index+s[0].length))edits.push([m.index,m.index+m[0].length]);
 edits.sort((a,b)=>b[0]-a[0]);for(const [start,end]of edits)source=source.slice(0,start)+source.slice(end);return source;
}
export function integrateSketch(source){
 const include='#include "src/pinway_web/runtime.h"',footer='#include "src/pinway_web/bindings.h"';
 // Only our exact hook statements are removed. Surrounding user code is retained.
 let code=removeHooks(source);
 const clean=code.replace(/R"([^ ()\\\t\r\n]{0,16})\([\s\S]*?\)\1"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' '));
 const tokens=[...clean.matchAll(/[A-Za-z_]\w*|[^\s]/g)],edits=[];
 for(const name of ['setup','loop']){
  let depth=0,found=[];
  for(let i=0;i<tokens.length-4;i++){
   const t=tokens[i][0];if(t==='{')depth++;if(t==='}')depth--;
   if(depth||t!=='void'||tokens[i+1][0]!==name||tokens[i+2][0]!=='(')continue;
   let j=i+3;if(tokens[j]?.[0]==='void')j++;if(tokens[j]?.[0]!==')'||tokens[j+1]?.[0]!=='{')continue;
   const open=tokens[j+1].index;let nested=1,k=j+2;for(;k<tokens.length;k++){if(tokens[k][0]==='{')nested++;if(tokens[k][0]==='}')nested--;if(!nested)break;}if(!nested)found.push({open,close:tokens[k].index});
  }
  if(found.length!==1)throw Error(`Для інтеграції потрібна однозначна void ${name}() у головному скетчі.`);
  const f=found[0];edits.push([f.close,`\n/* PinwayWeb:${name==='setup'?'setup':'tick'} */ pinwayWeb${name==='setup'?'Setup':'Tick'}();\n`]);if(name==='loop')edits.push([f.open+1,'\n/* PinwayWeb:tick */ pinwayWebTick();\n']);
 }
 // Built-in delay calls keep the server and lease timeouts serviced.
 const customDelay=/^\s*#\s*define\s+delay\b/m.test(clean)||/\b(?:void|int|long|float|double)\s+delay\s*\(/.test(clean);
 if(!customDelay)for(let i=0;i<tokens.length-1;i++)if(tokens[i][0]==='delay'&&tokens[i+1][0]==='('&&!['.',':','>'].includes(tokens[i-1]?.[0]))edits.push([tokens[i].index,'pinwayWebDelay',5]);
 edits.sort((a,b)=>b[0]-a[0]||(b[2]||0)-(a[2]||0));for(const [at,text,length=0]of edits)code=code.slice(0,at)+text+code.slice(at+length);
 return include+'\n'+code.trim()+'\n\n'+footer+'\n';
}
function rangeGuard(expression,s){const t=typedSymbol(s);if(t.type==='text')return `${expression}.length()<=1000`;if(t.type==='boolean')return `(${expression}==0||${expression}==1)`;return `isfinite(${expression})${t.min!==undefined?`&&${expression}>=${number(t.min)}`:''}${t.max!==undefined?`&&${expression}<=${number(t.max)}`:''}${t.integer?`&&floor(${expression})==${expression}`:''}`;}
function actionCode(a,catalog){
 if(a.type==='none')return {checks:[],code:''};
 if(a.type==='gpio')return {checks:[],code:`pinMode(${a.pin},OUTPUT);digitalWrite(${a.pin},${a.mode==='value'?'value?HIGH:LOW':a.level?'HIGH':'LOW'});`};
 const symbol=catalog.find(s=>s.name===a.name);if(!symbol)throw Error('Прив’язаний символ видалено.');
 if(a.type==='set'){if(!matches(a.value,symbol))throw Error('Несумісне значення змінної.');return {checks:[],code:`::${a.name}=${literal(a.value)};`};}
 const checks=[],args=a.args.map((arg,i)=>{const p=symbol.parameters[i],t=typedSymbol(p);if(arg.source==='literal')return literal(arg.value);const expression=arg.source==='value'?(t.type==='text'?'text':'value'):arg.source;checks.push(rangeGuard(expression,p));return t.type==='text'?expression:`static_cast<${p.cppType}>(${expression})`;});
 return {checks,code:`::${a.name}(${args.join(',')});`};
}
export function bindingSource(doc,symbols){
 const components=structuredClone(doc.pages.flatMap(p=>p.blocks)),gpioSymbols=[];for(const e of components){const a=e.events.change;if(e.kind==='toggle'&&a.type==='gpio'&&a.mode==='value'&&!e.binding){e.binding='@gpio/'+a.pin;if(!gpioSymbols.some(s=>s.name===e.binding))gpioSymbols.push({name:e.binding,type:'boolean',cppType:'bool',source:'gpio',pin:a.pin});}}symbols=[...symbols,...gpioSymbols];
 const used=new Set();for(const e of components){if(e.binding)used.add(e.binding);for(const s of e.series)used.add(s.binding);}
 const fields=symbols.filter(s=>s.kind!=='function'&&used.has(s.name)),charts=[...new Set(components.filter(e=>e.kind==='chart').flatMap(e=>e.series.map(s=>s.binding)))];
 const manual=symbols.filter(s=>s.manual).map(s=>s.kind==='function'?`extern ${s.cppType} ${s.name}(${s.parameters.map(p=>p.cppType).join(',')});`:`extern ${s.cppType} ${s.name};`).join('\n');
 let source=`#pragma once\n#include <math.h>\n#include "runtime.h"\n${manual}\nnamespace PinwayWeb {\nconst unsigned fieldCount=${fields.length},componentCount=${components.length},chartCount=${charts.length};\n`;
 source+=`const char* fieldName(unsigned n){switch(n){${fields.map((s,i)=>`case ${i}:return ${cppString(s.name)};`).join('')}default:return "";}}\n`;
 source+=`String fieldValue(unsigned n){switch(n){${fields.map((s,i)=>`case ${i}:return ${s.source==='gpio'?`digitalRead(${s.pin})?String("true"):String("false")`:s.type==='text'?`quote(::${s.name})`:s.type==='boolean'?`::${s.name}?String("true"):String("false")`:`numeric(double(::${s.name}))`};`).join('')}default:return "null";}}\n`;
 source+=`unsigned chartField(unsigned n){switch(n){${charts.map((name,i)=>`case ${i}:return ${fields.findIndex(s=>s.name===name)};`).join('')}default:return 0;}}\n`;
 source+=`unsigned componentPeriod(unsigned n){switch(n){${components.map((e,i)=>`case ${i}:return ${e.updateMs||doc.updateMs};`).join('')}default:return ${doc.updateMs};}}\n`;
 source+=`bool isJoystick(unsigned n){return ${components.map((e,i)=>e.kind==='joystick'?`n==${i}`:'').filter(Boolean).join('||')||'false'};}\nbool isButton(unsigned n){return ${components.map((e,i)=>e.kind==='button'?`n==${i}`:'').filter(Boolean).join('||')||'false'};}\n`;
 source+=`unsigned holdPeriod(unsigned n){switch(n){${components.map((e,i)=>`case ${i}:return ${e.holdMs};`).join('')}default:return 600;}}\n`;
 source+='bool command(unsigned component,unsigned event,double value,double x,double y,const String& text){switch(component){\n';
 for(const [i,e]of components.entries()){
  source+=`case ${i}:{`;
  if(e.kind==='joystick')source+=`if(event==1||event==4){x=${number(e.neutral)};y=${number(e.neutral)};}if(x<${number(e.min)}||x>${number(e.max)}||y<${number(e.min)}||y>${number(e.max)})return false;`;
  if(['slider','value'].includes(e.kind))source+=`if(value<${number(e.min)}||value>${number(e.max)})return false;`;
  source+='switch(event){';
  for(const [event,name]of events.entries()){
   source+=`case ${event}: `;
   if(event===3&&e.kind==='select'){const type=componentValueType(e,symbols);source+=`if(!(${e.options.map(option=>type==='number'?`value==${number(Number(option))}`:`text==${cppString(option)}`).join('||')||'false'}))return false;`;}
   const checks=[],effects=[];
   if(event===3&&e.binding&&['toggle','slider','input','select'].includes(e.kind)){
    const s=fields.find(s=>s.name===e.binding),expression=s?.type==='text'?'text':'value';if(!s||s.readonly)throw Error('Недоступна змінна запису.');checks.push(rangeGuard(expression,s));effects.push(s.source==='gpio'?`pinMode(${s.pin},OUTPUT);digitalWrite(${s.pin},value?HIGH:LOW);`:`::${s.name}=${s.type==='text'?expression:`static_cast<${s.cppType}>(${expression})`};`);
   }
   const actions=[...(e.kind==='joystick'&&(event===1||event===4)?[e.events.change]:[]),e.events[name]];
   for(const a of actions){const action=actionCode(a,symbols);checks.push(...action.checks);effects.push(action.code);}
   // Validate the entire command before any bound write, GPIO or function call.
   source+=(checks.length?`if(!(${checks.map(c=>'('+c+')').join('&&')}))return false;`:'')+effects.join('')+'return true;';
  }source+='default:return false;}}\n';
 }source+='default:return false;}}\nvoid disconnect(unsigned n){command(n,1,0,0,0,String());command(n,4,0,0,0,String());}\n}\n';
 return {source,fields,charts,components};
}
export function generate(doc,symbols,board,source,primary,runtime=typeof __PINWAY_WEB_CLIENT__==='undefined'?'':__PINWAY_WEB_CLIENT__){
 validate(doc);const profile=capability(board),problems=[...issues(doc,symbols),...resourceIssues(doc,profile),...gpioIssues(doc,board)];if(problems.some(i=>i.severity==='critical'))throw Error(problems.filter(i=>i.severity==='critical').map(i=>i.text).join('\n'));if(!runtime)throw Error('У цій збірці відсутній runtime браузера.');
 const binding=bindingSource(doc,symbols),panel=publicDocument(doc);for(const [i,e]of panel.pages.flatMap(p=>p.blocks).entries()){e.valueType=componentValueType(e,symbols);e.binding=binding.components[i].binding;e.history=e.history||profile.history;if(e.kind==='toggle')e.valueType='boolean';}
 const html='<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pinway Web</title><link rel="stylesheet" href="/panel.css"><div id="connection" role="status">Підключення…</div><main id="panel"></main><a id="network-link" href="/network">Налаштувати Wi-Fi</a><script src="/panel.js" defer></script></html>';
 const assets={'index.html':html,'panel.css':panelCss,'panel.js':runtime,'panel.json':JSON.stringify(panel)},bytes=Object.values(assets).reduce((n,s)=>n+encoded(s).length,0),resource=resourceIssues(doc,profile,bytes);if(resource.some(i=>i.severity==='critical'))throw Error(resource.map(i=>i.text).join('\n'));
 const n=doc.network,config=`#pragma once\n#define PW_CLIENTS ${profile.clients}\n#define PW_COMPONENTS ${binding.components.length}\n#define PW_CHARTS ${binding.charts.length}\n#define PW_HISTORY ${profile.history}\n#define PW_PERIOD ${Math.min(doc.updateMs,...binding.components.map(e=>e.updateMs||doc.updateMs))}\n#define PW_STA ${n.mode==='sta'?1:0}\n#define PW_AUTH ${n.passwordEnabled?1:0}\n#define PW_HOST ${cppString(n.hostname)}\n#define PW_AP_SSID ${cppString(n.apSsid)}\n#define PW_AP_PASSWORD ${cppString(n.apPassword)}\n#define PW_STA_SSID ${cppString(n.ssid||'')}\n#define PW_STA_PASSWORD ${cppString(n.staPassword||'')}\n#define PW_PASSWORD ${cppString(n.webPassword||'')}\n`;
 const files=Object.fromEntries(Object.entries({...assets,'runtime.h':runtimeHeader,'runtime.cpp':runtimeSource,'config.h':config,'bindings.h':binding.source,'assets.h':assetsHeader(assets),'embed_assets.py':`from pathlib import Path\nroot=Path(__file__).resolve().parent\nnames={'index.html':'PW_HTML','panel.css':'PW_CSS','panel.js':'PW_JS','panel.json':'PW_MODEL'}\ntext='#pragma once\\n#include <Arduino.h>\\n'\nfor file,name in names.items():\n    data=(root/file).read_bytes()\n    text+='const char '+name+'[] PROGMEM={'+','.join(str(n) if n<128 else 'char('+str(n)+')' for n in data)+',0};\\n'\n(root/'assets.h').write_text(text,encoding='utf-8')\n`,'README.md':`# Pinway Web\n\nGenerated offline panel. Board profile: ${profile.name}. USB upload only.\n\nOpen the sketch in Arduino IDE with the selected board core installed. No additional Web libraries are required. WebServer, WiFi, mDNS and LittleFS are supplied by ESP32/ESP8266 Arduino Core.\n\nsetup() calls pinwayWebSetup() after your initialization. loop() services pinwayWebTick(). Standard delay() calls become pinwayWebDelay(). Long blocking code must call pinwayWebTick() at least every 100 ms so the 1800 ms server lease can release controls. No arbitrary C++ is executed from HTTP requests.\n\nAP/STA and panel passwords are private in config.h and .pinway/web.json. Do not publish these files with credentials. Public HTML/CSS/JS/JSON contain no network credentials.\n\nEdit index.html, panel.css and panel.js manually if needed. Pinway preserves edits and requests confirmation before replacing them. During Pinway compilation, assets.h is rebuilt in the temporary build copy from current resources. In Arduino IDE regenerate assets.h using python3 embed_assets.py after editing web resources.\n\nGraph history is bounded to ${profile.history} samples per channel, ${profile.channels} channels, in RAM for the current ESP session. Up to ${profile.clients} active browser clients. Limits are Pinway budgets, not measurements of free heap.\n\nNetwork setup is at /network with the panel password (username pinway). Configure a filesystem partition for persistent first-run credentials. Otherwise set credentials in Pinway before USB upload. mDNS and captive portal opening depend on the client OS. The device prints its actual IP to Serial.\n`}).map(([name,text])=>['src/pinway_web/'+name,text]));
 files[primary.split(/[\\/]/).at(-1)]=integrateSketch(source);
 return {files,bytes,profile,source:doc,board};
}
export function assetsHeader(assets){return '#pragma once\n#include <Arduino.h>\n'+Object.entries({'index.html':'PW_HTML','panel.css':'PW_CSS','panel.js':'PW_JS','panel.json':'PW_MODEL'}).map(([file,name])=>`const char ${name}[] PROGMEM={${[...encoded(assets[file])].map(n=>n<128?n:`char(${n})`).join(',')},0};\n`).join('');}
