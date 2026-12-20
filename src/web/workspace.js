import {bindSidebarResize,panelHeading} from '../workspace-panels';
import {createWebSession} from './session.mjs';
import {component,kinds,duplicatePage,issues,fonts} from './model.mjs';
import {scanCodeSymbols} from './code-symbols.mjs';
import {cppTypes,typedSymbol,mergeSymbols,validateManualSymbol,previewEvent} from './bindings.mjs';
import {randomPassword} from './network.mjs';
import {renderPanel} from './preview.mjs';
const node=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
const button=(label,fn)=>{const b=node('button','',label);b.type='button';b.onclick=fn;return b;};
export function mountWeb({call,preferences,onChange,onSave,onVisibility,codeSource}){
 const root=node('main');root.id='web-editor';root.hidden=true;document.querySelector('.statusbar').before(root);
 const left=node('aside','pw-left pw-surface'),right=node('aside','pw-right pw-surface'),stage=node('section','pw-stage'),toolbar=node('nav','pw-toolbar workspace-toolbar'),message=node('div','pw-message'),panel=node('div'),properties=node('div','pw-properties');
 let active=false,pageId='',selected='',mode='edit',wide=false,clipboard=null,symbols=[],discovered=[],values={},scanTicket=0;
 const session=createWebSession({call,storage:localStorage,restore:()=>preferences().restore,changed:()=>{onChange();render();}});
 left.append(panelHeading('Web',button('Зберегти',()=>onSave().then(render).catch(error))));right.append(panelHeading('Властивості'),properties);stage.append(panel);root.append(left,toolbar,stage,right,message);
 const sash=node('div','pw-sash');sash.setAttribute('aria-label','Ширина бічної панелі Web');root.append(sash);bindSidebarResize(sash);
 const error=e=>{message.textContent=e.message||String(e);};
 const edit=fn=>{try{session.edit(fn);}catch(e){error(e);}};
 const doc=()=>session.document;
 const current=()=>doc().pages.find(p=>p.id===pageId)||doc().pages[0];
 const element=()=>current().blocks.find(e=>e.id===selected);
 function changeElement(key,value){edit(d=>{const e=d.pages.flatMap(p=>p.blocks).find(e=>e.id===selected);if(e)e[key]=value;});}
 function field(label,value,change,{type='text',options}={}){
  const row=node('label','pw-field'),name=node('span','',label),control=node(options?'select':'input');
  if(options)for(const [key,text]of options){const o=node('option','',text);o.value=key;control.append(o);}else control.type=type;
  if(type==='checkbox')control.checked=Boolean(value);else control.value=value??'';
  control.onchange=()=>change(type==='checkbox'?control.checked:type==='number'?Number(control.value):control.value);row.append(name,control);properties.append(row);
 }
 function actionFields(e,key,label){
  properties.append(node('h3','pw-event-title',label));const a=e.events[key];
  const update=next=>changeElement('events',{...e.events,[key]:next});
  field('Дія',a.type,type=>update(type==='none'?{type}:type==='gpio'?{type,pin:2,level:false}:type==='call'?{type,name:'',args:[]}:{type,name:'',value:0}),{options:[['none','Без дії'],['set','Записати змінну'],['call','Викликати функцію'],['gpio','GPIO']]});
  if(a.type==='none')return;
  if(a.type==='gpio'){field('GPIO',a.pin,v=>update({...a,pin:v}),{type:'number'});field('Рівень',String(a.level),v=>update({...a,level:v==='true'}),{options:[['false','LOW'],['true','HIGH']]});return;}
  const choices=symbols.filter(s=>a.type==='call'?s.kind==='function':s.kind!=='function'&&!s.readonly);
  field(a.type==='call'?'Функція':'Змінна',a.name,name=>{const s=choices.find(s=>s.name===name);update(a.type==='call'?{...a,name,args:s?.parameters.map(p=>({source:'literal',value:p.type==='boolean'?false:0}))||[]}:{...a,name,value:s?.type==='boolean'?false:0});},{options:[['','Вибери символ'],...choices.map(s=>[s.name,s.name]),...(a.name&&!choices.some(s=>s.name===a.name)?[[a.name,a.name+' · не знайдено']]:[])]});
  const symbol=choices.find(s=>s.name===a.name);
  if(a.type==='set'){field('Значення',a.value,v=>update({...a,value:v}),{type:symbol?.type==='boolean'?'checkbox':'number'});return;}
  for(const [i,p]of (symbol?.parameters||[]).entries()){
   const arg=a.args[i]||{source:'literal',value:p.type==='boolean'?false:0},setArg=value=>{const args=[...a.args];args[i]=value;update({...a,args});};
   const sources=[['literal','Стале значення'],...(['slider','toggle','input','select'].includes(e.kind)&&key==='change'?[['value','Значення компонента']]:[]),...(e.kind==='joystick'?[['x','Координата x'],['y','Координата y']]:[])];
   field(`${p.name} (${p.cppType})`,arg.source,source=>setArg({source,...(source==='literal'?{value:p.type==='boolean'?false:0}:{})}),{options:sources});
   if(arg.source==='literal')field('Значення '+p.name,arg.value,value=>setArg({...arg,value}),{type:p.type==='boolean'?'checkbox':'number'});
  }
 }
 function manualSymbol(){
  const dialog=node('dialog','pw-symbol-dialog'),title=node('h2','','Додати прив’язаний символ'),form=node('form');
  const inputs={};
  for(const [key,label,value,choices]of [['kind','Символ','variable',[['variable','Змінна'],['function','Функція']]],['name','Ім’я C++',''],['cppType','Тип C++','int',[...Object.keys(cppTypes),'void'].map(v=>[v,v])],['parameters','Аргументи функції','']]){
   const row=node('label','pw-field'),input=node(choices?'select':'input');row.append(node('span','',label),input);if(choices)for(const [v,text]of choices){const o=node('option','',text);o.value=v;input.append(o);}input.value=value;inputs[key]=input;form.append(row);
  }
  form.append(node('p','','Для аргументів вкажи тип та ім’я через кому, наприклад float x, float y. Підтверди оголошення в Code. Ручний символ буде перевірений компілятором.'));
  const warning=node('p');const cancel=button('Скасувати',()=>dialog.close()),submit=button('Додати',()=>{
   try{const s={kind:inputs.kind.value,name:inputs.name.value.trim(),cppType:inputs.cppType.value,manual:true};
    if(s.kind==='function')s.parameters=inputs.parameters.value.trim()?inputs.parameters.value.split(',').map(value=>{const [cppType,name,...rest]=value.trim().split(/\s+/);if(rest.length)throw Error('Вкажи скалярний тип та ім’я кожного аргументу.');return typedSymbol({cppType,name});}):[];
    else Object.assign(s,typedSymbol({cppType:s.cppType}),{readonly:false,value:s.cppType==='bool'?false:0});
    validateManualSymbol(s);if(symbols.some(x=>x.name===s.name))throw Error('Такий символ уже є в каталозі.');
    edit(d=>{d.symbols.push(s);});void refreshCode();dialog.close();
   }catch(e){warning.textContent=e.message;}
  });form.append(warning,cancel,submit);dialog.append(title,form);dialog.onclose=()=>dialog.remove();root.append(dialog);dialog.showModal();inputs.name.focus();
 }
 async function refreshCode(){try{const ticket=++scanTicket,owner=session.owner,source=await codeSource();if(ticket!==scanTicket||owner!==session.owner)return;const scanned=scanCodeSymbols(source);discovered=scanned.symbols;symbols=mergeSymbols(discovered,doc().symbols);for(const s of symbols.filter(s=>s.kind!=='function'))if(!Object.hasOwn(values,s.name))values[s.name]=s.value;if(active)render();}catch(e){error(e);}}
 function event(e,name,value){
  // Preview values are kept in this workspace and never sent to the host.
  const result=previewEvent(e,name,value,values,symbols);values=result.values;
  if(result.messages.length)message.textContent=result.messages.join(' ');
  if(!['button','joystick','input','slider'].includes(e.kind))draw();
 }
 function draw(){stage.classList.toggle('pw-wide',wide);panel.replaceChildren();
  if(mode==='map'){panel.className='pw-map';for(const p of doc().pages){const card=node('section','pw-map-card');card.append(button(p.name,()=>{pageId=p.id;mode='edit';render();}));for(const e of p.blocks.filter(e=>e.target))card.append(node('p','',`${e.name} → ${doc().pages.find(p=>p.id===e.target)?.name||'Сторінку видалено'}`));panel.append(card);}return;}
  renderPanel(panel,doc(),{pageId,values,interactive:mode==='preview',select:id=>{selected=id;render();},event,navigate:id=>{pageId=id;draw();}});
 }
 function render(){
  symbols=mergeSymbols(discovered,doc().symbols);
  left.querySelectorAll('section,footer').forEach(n=>n.remove());toolbar.replaceChildren();properties.replaceChildren();
  const palette=node('section','pw-palette');for(const [kind,label]of Object.entries(kinds))palette.append(button(label,()=>edit(d=>{const e=component(kind);d.pages.find(p=>p.id===current().id).blocks.push(e);selected=e.id;})));left.append(palette);
  const pages=node('section','pw-list');pages.append(node('h3','','Сторінки'),button('Додати сторінку',()=>edit(d=>{if(d.pages.length>=40)return;const p={id:crypto.randomUUID(),name:'Нова сторінка',blocks:[]};d.pages.push(p);pageId=p.id;selected='';})));
  for(const p of doc().pages){const b=button(p.name,()=>{pageId=p.id;selected='';render();});b.setAttribute('aria-current',String(p.id===current().id));pages.append(b);}left.append(pages);
  const layers=node('section','pw-list');layers.append(node('h3','','Компоненти'));for(const e of current().blocks)layers.append(button(e.name,()=>{selected=e.id;render();}));left.append(layers);
  left.append(node('footer','',session.dirty?'Незбережені зміни':'Збережено в проєкті'));
  for(const [label,fn]of [['↶',()=>session.travel()],['↷',()=>session.travel(false)],['Редактор',()=>{mode='edit';render();}],['Прев’ю',()=>{mode='preview';message.textContent='Локальна симуляція без підключення до плати.';render();}],['Мапа',()=>{mode='map';render();}],['Широкий екран',()=>{wide=!wide;draw();}],['Панель',()=>{selected='';render();}]])toolbar.append(button(label,fn));
  const e=element();
  if(e){
   field('Назва',e.name,v=>changeElement('name',v));field('Текст',e.text,v=>changeElement('text',v));
   field('Компонування',e.layout,v=>changeElement('layout',v),{options:[['column','Колонка'],['row','Рядок']]});
   field('Змінна',e.binding,v=>changeElement('binding',v),{options:[['','Без прив’язки'],...symbols.filter(s=>s.kind!=='function').map(s=>[s.name,s.name]),...(e.binding&&!symbols.some(s=>s.name===e.binding)?[[e.binding,e.binding+' · не знайдено']]:[])]});
   field('Перехід',e.target,v=>changeElement('target',v),{options:[['','Без переходу'],...doc().pages.map(p=>[p.id,p.name])]});
   if(['slider','value','chart','joystick'].includes(e.kind))for(const [key,label]of [['min','Мінімум'],['max','Максимум'],['step','Крок'],['neutral','Нейтраль']])field(label,e[key],v=>changeElement(key,v),{type:'number'});
   if(e.kind==='select')field('Варіанти через кому',e.options.join(', '),v=>changeElement('options',v.split(',').map(s=>s.trim())));
   if(e.kind==='button')field('Утримання, мс',e.holdMs,v=>changeElement('holdMs',v),{type:'number'});
   for(const [key,label]of (e.kind==='button'?[['press','Натиснуто'],['release','Відпущено'],['hold','Утримання'],['disconnect','Втрачено зв’язок']]:e.kind==='joystick'?[['change','Рух x/y'],['release','Відпущено'],['disconnect','Втрачено зв’язок']]:['toggle','slider','input','select'].includes(e.kind)?[['change','Зміна значення']]:[]))actionFields(e,key,label);
   if(e.kind==='image'){const input=node('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.onchange=async()=>{const file=input.files[0];if(!file)return;if(file.size>2000000)return error('Зображення має бути менше 2 МБ.');const reader=new FileReader();reader.onload=()=>changeElement('image',reader.result);reader.readAsDataURL(file);};properties.append(input);}
   properties.append(button('Копіювати',()=>{clipboard=structuredClone(e);}),button('Дублювати',()=>{clipboard=structuredClone(e);paste();}),button('Видалити',()=>edit(d=>{const p=d.pages.find(p=>p.id===current().id);p.blocks=p.blocks.filter(x=>x.id!==selected);selected='';})));
  }else{
   field('Назва сторінки',current().name,v=>edit(d=>{d.pages.find(p=>p.id===current().id).name=v;}));
   properties.append(button('Дублювати сторінку',()=>edit(d=>{pageId=duplicatePage(d,current().id)||pageId;})));
   field('Нижня навігація',doc().navigation,v=>edit(d=>{d.navigation=v;}),{type:'checkbox'});
   for(const [key,label]of [['background','Тло'],['surface','Блоки'],['text','Текст'],['accent','Акцент']])field(label,doc().theme[key],v=>edit(d=>{d.theme[key]=v;}),{type:'color'});
   field('Шрифт',doc().theme.font,v=>edit(d=>{d.theme.font=v;}),{options:Object.keys(fonts).map(k=>[k,k])});
   for(const [key,label]of [['spacing','Відступи'],['radius','Заокруглення'],['width','Ширина панелі']])field(label,doc().theme[key],v=>edit(d=>{d.theme[key]=v;}),{type:'number'});
   properties.append(node('h3','pw-event-title','Мережа й доступ'));
   const net=doc().network,setNetwork=(key,value)=>edit(d=>{d.network[key]=value;});
   field('Режим Wi-Fi',net.mode,v=>setNetwork('mode',v),{options:[['ap','Власна мережа ESP'],['sta','Наявна Wi-Fi мережа']]});
   field('Ім’я пристрою',net.hostname,v=>setNetwork('hostname',v));
   field('Назва AP',net.apSsid,v=>setNetwork('apSsid',v));
   field('Пароль AP',net.apPassword,v=>setNetwork('apPassword',v),{type:'password'});
   properties.append(button('Створити пароль AP',()=>setNetwork('apPassword',randomPassword())));
   if(net.mode==='sta'){
    field('SSID мережі',net.ssid,v=>setNetwork('ssid',v));field('Пароль Wi-Fi',net.staPassword,v=>setNetwork('staPassword',v),{type:'password'});
    properties.append(node('p','','Порожній SSID залишає вибір мережі для першого запуску ESP. Якщо підключення не вдасться, ESP використає захищену AP з налаштувань вище.'));
   }
   field('Пароль вебпанелі',net.passwordEnabled,v=>setNetwork('passwordEnabled',v),{type:'checkbox'});
   if(net.passwordEnabled){field('Пароль доступу',net.webPassword,v=>setNetwork('webPassword',v),{type:'password'});properties.append(button('Створити пароль доступу',()=>setNetwork('webPassword',randomPassword(16))));}
   properties.append(node('p','','Паролі зберігаються в проєкті й конфігурації прошивки. Перед поширенням проєкту прибери облікові дані. Зміни мережі й доступу набудуть чинності після застосування та завантаження через USB.'));
  }
  properties.append(button('Додати символ вручну',manualSymbol));
  if(mode==='preview')for(const s of symbols.filter(s=>s.kind!=='function'))field('Тестове '+s.name,values[s.name]??s.value,v=>{values[s.name]=v;draw();},{type:s.type==='boolean'?'checkbox':'number'});
  const list=node('section','pw-issues');list.append(node('h3','','Проблеми'));for(const issue of issues(doc(),symbols))list.append(button(issue.text,()=>{pageId=issue.page;selected=issue.component;mode='edit';render();}));properties.append(list);
  if(session.warning)properties.append(node('p','',session.warning),button('Відновити чернетку',()=>{try{session.recoverDraft();render();}catch(e){error(e);}}));
  for(const b of left.querySelectorAll('button'))b.disabled=!session.owner;
  draw();
 }
 function paste(){if(!clipboard)return;edit(d=>{const e=structuredClone(clipboard);e.id=crypto.randomUUID();e.name+=' · копія';d.pages.find(p=>p.id===current().id).blocks.push(e);selected=e.id;});}
 root.addEventListener('keydown',ev=>{if(ev.target.matches('input,select,textarea')||!(ev.metaKey||ev.ctrlKey))return;const key=ev.key.toLowerCase();if(!['z','c','v'].includes(key))return;ev.preventDefault();if(key==='z')session.travel(!ev.shiftKey);if(key==='c'&&element())clipboard=element();if(key==='v')paste();});
 return {get active(){return active;},get dirty(){return session.dirty;},async setProject(p){await session.setProject(p);pageId=current().id;selected='';values={};await refreshCode();render();},refreshCode,async save(){if(session.owner){await session.save();render();}},discardChanges(){session.discardChanges();},activate(value){active=value;root.hidden=!value;onVisibility(value);if(value){void refreshCode();render();}},shortcut(){return false;},showMessage(text){message.textContent=text;}};
}
