import {renderPanel} from './preview.mjs';
const panel=document.querySelector('#panel'),status=document.querySelector('#connection');
let doc,pageId,session='',connected=false,values={},history={},owners=[],period=250,inflight=false,localValues={};
const pending=new Map(),held=new Set(),sentAt=new Map();
const chains=new Map(),depth=new Map();
let renderer;
const eventNames=['press','release','hold','change','disconnect'];
function connection(value,text){connected=value;status.dataset.connected=String(value);status.textContent=text;panel.classList.toggle('pw-stale',!value);panel.querySelectorAll('input,select,button').forEach(el=>el.disabled=!value);if(!value){pending.clear();held.clear();session='';}}
function updateOwners(){for(const [i,e]of doc.pages.flatMap(p=>p.blocks).entries()){const element=panel.querySelector(`[data-component="${e.id}"]`);if(!element)continue;const locked=owners[i]===2;element.classList.toggle('pw-locked',locked);element.querySelectorAll('input,button,select').forEach(control=>control.disabled=!connected||locked);const stick=element.querySelector('.pw-joystick');if(stick){stick.setAttribute('aria-disabled',String(!connected||locked));stick.tabIndex=connected&&!locked?0:-1;}}}
function draw(){if(!doc)return;renderer?.dispose?.();renderer=renderPanel(panel,doc,{pageId,values,history,interactive:connected,event:send,navigate:id=>{pageId=id;draw();}});if(!connected)panel.classList.add('pw-stale');updateOwners();}
async function request(path,options={}){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),1500);try{const response=await fetch(path,{...options,headers:{...options.headers,'X-Pinway-Client':session},signal:controller.signal,cache:'no-store'});if(!response.ok){const error=Error(await response.text());error.status=response.status;throw error;}return response;}finally{clearTimeout(timer);}}
async function transmit(e,name,value){if(!connected)return;const attemptSession=session,all=doc.pages.flatMap(p=>p.blocks),index=all.findIndex(x=>x.id===e.id);const body=new URLSearchParams({component:String(index),event:String(eventNames.indexOf(name))});if(typeof value==='object'&&value){body.set('x',String(value.x));body.set('y',String(value.y));}else if(typeof value==='string')body.set('text',value);else body.set('value',String(typeof value==='boolean'?Number(value):value??0));
 try{await request('/api/command',{method:'POST',body});sentAt.set(e.id,Date.now());}catch(error){if(session!==attemptSession||!connected)return;if(error.status===429){sentAt.set(e.id,Date.now());if(name==='change'&&!pending.has(e.id)&&(e.kind!=='joystick'||held.has(e.id)))pending.set(e.id,{e,name,value});if(name==='press')held.delete(e.id);return;}if(error.status===409){status.textContent='Цим компонентом керує інший клієнт.';held.delete(e.id);return;}connection(false,'Зв’язок втрачено. Показники неактуальні.');draw();}
}
function enqueue(e,name,value){const token=session;if((depth.get(e.id)||0)>=3)return;depth.set(e.id,(depth.get(e.id)||0)+1);const chain=(chains.get(e.id)||Promise.resolve()).then(()=>{if(connected&&session===token)return transmit(e,name,value);}).finally(()=>{depth.set(e.id,Math.max(0,(depth.get(e.id)||1)-1));if(chains.get(e.id)===chain)chains.delete(e.id);});chains.set(e.id,chain);return chain;}
function send(e,name,value){if(!connected||name==='hold')return;if(!e.binding&&name==='change'&&typeof value!=='object')localValues['@component/'+e.id]=value;if(name==='press'&&(depth.get(e.id)||0)>0)return;if(name==='release'&&!held.has(e.id))return;if(name==='press'||e.kind==='joystick'&&name==='change')held.add(e.id);if(name==='release'){held.delete(e.id);pending.delete(e.id);void enqueue(e,name,value);return;}
 if(name==='change'){pending.set(e.id,{e,name,value});return;}void enqueue(e,name,value);
}
setInterval(()=>{if(!connected||inflight)return;const now=Date.now();for(const [id,item]of pending){if(now-(sentAt.get(id)||0)<Math.max(period,item.e.updateMs||doc.updateMs))continue;pending.delete(id);inflight=true;Promise.resolve(enqueue(item.e,item.name,item.value)).finally(()=>{inflight=false;});break;}},25);
async function poll(){
 try{if(!doc){doc=await (await request('/panel.json')).json();pageId=doc.pages[0].id;document.documentElement.style.setProperty('--pw-bg',doc.theme.background);document.documentElement.style.setProperty('--pw-text',doc.theme.text);document.documentElement.style.setProperty('--pw-surface',doc.theme.surface);const rgb=doc.theme.background.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));document.documentElement.style.colorScheme=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>140?'light':'dark';document.documentElement.style.setProperty('--pw-accent',doc.theme.accent);draw();}
 if(!session){const data=await (await request('/api/session',{method:'POST'})).json();session=data.token;period=data.period;}
 const state=await (await request('/api/state')).json();values={...state.values,...localValues};history=state.history;owners=state.owners;
 const wasConnected=connected;connection(true,`Підключено · ${state.ip}${state.mdns?' · '+state.mdns:''}`);
 if(!wasConnected)draw();else{renderer?.update?.(values,history);updateOwners();}
 }catch(error){connection(false,error.status===503&&error.message==='Client limit reached'?'Досягнуто ліміт клієнтів. Повторне підключення…':'Зв’язок втрачено. Показники неактуальні. Перепідключення…');draw();}
 setTimeout(poll,connected?period:1000);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){pending.clear();for(const id of held){const e=doc?.pages.flatMap(p=>p.blocks).find(e=>e.id===id);if(e)void enqueue(e,'release',false);}held.clear();}});
void poll();
