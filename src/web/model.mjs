import {canonical, clone, uid} from '../document-utils.mjs';
import {actionProblems,identifier,validateManualSymbol,matches} from './bindings.mjs';
import {defaultNetwork,networkIssues} from './network.mjs';
export {canonical, clone, uid};
export const kinds = {text:'Текст',image:'Зображення',button:'Кнопка',toggle:'Перемикач',slider:'Повзунок',input:'Поле введення',select:'Список вибору',value:'Індикатор',chart:'Лінійний графік',joystick:'Джойстик'};
export const navigationKinds=['button','text','image','value','chart'];
export const fonts = {sans:'system-ui, sans-serif',mono:'monospace',serif:'serif'};
const action = () => ({type:'none'});
export function fresh() {
  return {format:'pinway.web/1',pages:[{id:uid(),name:'Головна',blocks:[]}],navigation:false,
    theme:{background:'#101419',surface:'#1c232b',text:'#eef1f7',accent:'#75dfbc',font:'sans',spacing:16,radius:12,width:420},
    updateMs:250,network:defaultNetwork(),symbols:[]};
}
export function component(kind) {
  if(!Object.hasOwn(kinds,kind))throw Error('Невідомий компонент Web.');
  return {id:uid(),kind,name:kinds[kind],text:kind==='text'?'Текст':kinds[kind],layout:'column',span:1,
    min:kind==='joystick'?-100:0,max:100,step:1,neutral:0,updateMs:0,binding:'',target:'',options:['Перший','Другий'],series:[],
    events:{press:action(),release:action(),hold:action(),change:action(),disconnect:action()},holdMs:600};
}
export function validate(doc) {
  const fail=()=>{throw Error('Некоректний документ Web.');};
  if(doc?.format!=='pinway.web/1'||!Array.isArray(doc.pages)||!doc.pages.length||doc.pages.length>40)fail();
  const ids=new Set(),id=value=>{if(typeof value!=='string'||!/^[\w-]{1,80}$/.test(value)||ids.has(value))fail();ids.add(value);};
  const text=v=>typeof v==='string'&&v.length<=1000;
  const num=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
  const t=doc.theme;
  if(!t||!Object.hasOwn(fonts,t.font)||!['background','surface','text','accent'].every(k=>/^#[a-f\d]{6}$/i.test(t[k]))||!num(t.spacing,0,48)||!num(t.radius,0,48)||!num(t.width,280,600)||!num(doc.updateMs,50,10000)||typeof doc.navigation!=='boolean')fail();
  if(!doc.network||!['ap','sta'].includes(doc.network.mode)||typeof doc.network.passwordEnabled!=='boolean'||!Array.isArray(doc.symbols)||doc.symbols.length>200)fail();
  const symbolNames=new Set();for(const s of doc.symbols){validateManualSymbol(s);if(symbolNames.has(s.name))fail();symbolNames.add(s.name);}
  if(doc.sharedPins!==undefined&&(!Array.isArray(doc.sharedPins)||doc.sharedPins.length>100||doc.sharedPins.some(p=>!Number.isInteger(p)||p<0||p>99)))fail();
  for(const p of doc.pages){id(p.id);if(!text(p.name)||!Array.isArray(p.blocks)||p.blocks.length>200)fail();
    if(p.groups!==undefined){if(!Array.isArray(p.groups)||p.groups.length>40)fail();for(const g of p.groups){id(g.id);if(!text(g.name)||!['row','column'].includes(g.layout))fail();}}
    for(const e of p.blocks){id(e.id);if(!Object.hasOwn(kinds,e.kind)||!['row','column'].includes(e.layout)||!text(e.name)||!text(e.text)||!text(e.binding)||!text(e.target)||!num(e.min,-1000000,1000000)||!num(e.max,-1000000,1000000)||e.min>=e.max||!num(e.step,.000001,1000000)||!num(e.neutral,e.kind==='joystick'?e.min:-1000000,e.kind==='joystick'?e.max:1000000)||!num(e.span,1,12)||!Number.isInteger(e.span)||!num(e.updateMs,0,10000)||!num(e.holdMs,100,10000))fail();
      if(e.history!==undefined&&(!Number.isInteger(e.history)||!num(e.history,2,120)))fail();
      if(!Array.isArray(e.options)||e.options.length>100||!e.options.every(text)||!Array.isArray(e.series)||e.series.length>8)fail();
      for(const s of e.series)if(!s||!identifier(s.binding)||!text(s.label)||!/^#[\da-f]{6}$/i.test(s.color))fail();
      if(e.image&&(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(e.image)||e.image.length>2800000))fail();
      for(const key of ['press','release','hold','change','disconnect']){const a=e.events?.[key];if(!a||!['none','set','call','gpio'].includes(a.type))fail();if(['set','call'].includes(a.type)&&a.name!==''&&!identifier(a.name))fail();if(a.type==='call'&&(!Array.isArray(a.args)||a.args.length>8||a.args.some(arg=>!arg||!['literal','value','x','y'].includes(arg.source))))fail();}
    }
  }
  return doc;
}
export function duplicatePage(doc,id) {
  if(doc.pages.length>=40)return null;
  const index=doc.pages.findIndex(p=>p.id===id);if(index<0)return null;
  const p=clone(doc.pages[index]);p.id=uid();p.name=(p.name+' · копія').slice(0,1000);
  const groupIds=new Map((p.groups||[]).map(g=>[g.id,uid()]));for(const g of p.groups||[])g.id=groupIds.get(g.id);
  for(const e of p.blocks){e.id=uid();if(e.target===id)e.target=p.id;}
  for(const e of p.blocks)if(e.group)e.group=groupIds.get(e.group)||'';
  doc.pages.splice(index+1,0,p);return p.id;
}
export function removePage(doc,id,name='Нова сторінка'){
 const index=doc.pages.findIndex(p=>p.id===id);if(index<0)return null;
 doc.pages.splice(index,1);if(!doc.pages.length)doc.pages.push({id:uid(),name,blocks:[]});
 return doc.pages[Math.min(index,doc.pages.length-1)].id;
}
export function issues(doc,symbols=doc.symbols) {
  const result=[],catalog=new Map(symbols.map(s=>[s.name,s]));
  for(const text of networkIssues(doc.network))result.push({page:doc.pages[0].id,component:'',code:'network',text,severity:'critical'});
  for(const p of doc.pages)for(const e of p.blocks){
    const add=(code,text,severity='critical')=>result.push({page:p.id,component:e.id,code,text,severity});
    if(e.target&&!navigationKinds.includes(e.kind))add('navigation','Для переходу використай кнопку, текст, зображення, індикатор або графік.');
    if(e.target&&!doc.pages.some(p=>p.id===e.target))add('page','Сторінку переходу видалено. Вибери заміну.');
    if(e.group&&!(p.groups||[]).some(g=>g.id===e.group))add('group','Блок компонування видалено. Вибери інший блок.');
    for(const s of e.series){const v=catalog.get(s.binding);if(!v||v.kind==='function'||v.type!=='number')add('chart','Показник графіка не знайдено або його тип несумісний.');}
    if(e.binding){const s=catalog.get(e.binding);if(!s)add('binding','Змінну не знайдено. Вибери заміну.');else if(s.kind==='function'||(['slider','value','chart','joystick'].includes(e.kind)&&s.type!=='number')||(e.kind==='toggle'&&s.type!=='boolean')||(['input','select'].includes(e.kind)&&s.type==='boolean'))add('type','Тип змінної несумісний із компонентом. Для bool використай перемикач.');else if(s.readonly&&['toggle','slider','input','select','joystick'].includes(e.kind))add('readonly','Цю змінну можна лише читати.');}
    if(e.kind==='select'&&e.binding){const s=catalog.get(e.binding);if(s&&s.type==='number'&&e.options.some(v=>!v.trim()||!matches(Number(v),s)))add('type','Для числової змінної варіанти списку мають бути числами відповідного типу.');}
    for(const [event,a]of Object.entries(e.events)){
      for(const text of actionProblems(a,e,symbols))add(a.type==='call'?'arguments':a.type==='gpio'?'gpio':'binding',text);
      if(event==='hold'&&a.type!=='none')add('hold','Утримання викликає дію один раз після заданої паузи.','warning');
    }
    if(e.kind==='joystick'&&e.events.disconnect.type==='none')add('disconnect','Признач дію нейтралі або зупинки при втраті зв’язку.');
  }
  return result;
}
