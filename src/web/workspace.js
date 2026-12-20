import {bindSidebarResize,panelHeading} from '../workspace-panels';
import {createWebSession} from './session.mjs';
import {component,kinds,duplicatePage,issues,fonts} from './model.mjs';
import {scanCodeVariables} from '../display/code-variables.mjs';
import {renderPanel} from './preview.mjs';
const node=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
const button=(label,fn)=>{const b=node('button','',label);b.type='button';b.onclick=fn;return b;};
export function mountWeb({call,preferences,onChange,onSave,onVisibility,codeSource}){
 const root=node('main');root.id='web-editor';root.hidden=true;document.querySelector('.statusbar').before(root);
 const left=node('aside','pw-left pw-surface'),right=node('aside','pw-right pw-surface'),stage=node('section','pw-stage'),toolbar=node('nav','pw-toolbar workspace-toolbar'),message=node('div','pw-message'),panel=node('div'),properties=node('div','pw-properties');
 let active=false,pageId='',selected='',mode='edit',wide=false,clipboard=null,symbols=[],values={};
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
 function event(e,name,value){
  // Preview values are kept in this workspace and never sent to the host.
  if(e.binding)values[e.binding]=value;
  const a=e.events[name];if(a.type==='set')values[a.name]=a.value;
  if(a.type==='call')message.textContent=`Симуляція виклику ${a.name}. C++ у прев’ю не виконується.`;
  if(a.type==='gpio')message.textContent=`Симуляція GPIO ${a.pin}.`;
  if(!['button','joystick','input','slider'].includes(e.kind))draw();
 }
 function draw(){stage.classList.toggle('pw-wide',wide);panel.replaceChildren();
  if(mode==='map'){panel.className='pw-map';for(const p of doc().pages){const card=node('section','pw-map-card');card.append(button(p.name,()=>{pageId=p.id;mode='edit';render();}));for(const e of p.blocks.filter(e=>e.target))card.append(node('p','',`${e.name} → ${doc().pages.find(p=>p.id===e.target)?.name||'Сторінку видалено'}`));panel.append(card);}return;}
  renderPanel(panel,doc(),{pageId,values,interactive:mode==='preview',select:id=>{selected=id;render();},event,navigate:id=>{pageId=id;draw();}});
 }
 function render(){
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
   field('Змінна',e.binding,v=>changeElement('binding',v),{options:[['','Без прив’язки'],...symbols.map(s=>[s.name,s.name]),...(e.binding&&!symbols.some(s=>s.name===e.binding)?[[e.binding,e.binding+' · не знайдено']]:[])]});
   field('Перехід',e.target,v=>changeElement('target',v),{options:[['','Без переходу'],...doc().pages.map(p=>[p.id,p.name])]});
   if(['slider','value','chart','joystick'].includes(e.kind))for(const [key,label]of [['min','Мінімум'],['max','Максимум'],['step','Крок'],['neutral','Нейтраль']])field(label,e[key],v=>changeElement(key,v),{type:'number'});
   if(e.kind==='select')field('Варіанти через кому',e.options.join(', '),v=>changeElement('options',v.split(',').map(s=>s.trim())));
   if(e.kind==='image'){const input=node('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.onchange=async()=>{const file=input.files[0];if(!file)return;if(file.size>2000000)return error('Зображення має бути менше 2 МБ.');const reader=new FileReader();reader.onload=()=>changeElement('image',reader.result);reader.readAsDataURL(file);};properties.append(input);}
   properties.append(button('Копіювати',()=>{clipboard=structuredClone(e);}),button('Дублювати',()=>{clipboard=structuredClone(e);paste();}),button('Видалити',()=>edit(d=>{const p=d.pages.find(p=>p.id===current().id);p.blocks=p.blocks.filter(x=>x.id!==selected);selected='';})));
  }else{
   field('Назва сторінки',current().name,v=>edit(d=>{d.pages.find(p=>p.id===current().id).name=v;}));
   properties.append(button('Дублювати сторінку',()=>edit(d=>{pageId=duplicatePage(d,current().id)||pageId;})));
   field('Нижня навігація',doc().navigation,v=>edit(d=>{d.navigation=v;}),{type:'checkbox'});
   for(const [key,label]of [['background','Тло'],['surface','Блоки'],['text','Текст'],['accent','Акцент']])field(label,doc().theme[key],v=>edit(d=>{d.theme[key]=v;}),{type:'color'});
   field('Шрифт',doc().theme.font,v=>edit(d=>{d.theme.font=v;}),{options:Object.keys(fonts).map(k=>[k,k])});
   for(const [key,label]of [['spacing','Відступи'],['radius','Заокруглення'],['width','Ширина панелі']])field(label,doc().theme[key],v=>edit(d=>{d.theme[key]=v;}),{type:'number'});
  }
  if(mode==='preview')for(const s of symbols)field('Тестове '+s.name,values[s.name]??s.value,v=>{values[s.name]=v;draw();},{type:s.type==='boolean'?'checkbox':'number'});
  const list=node('section','pw-issues');list.append(node('h3','','Проблеми'));for(const issue of issues(doc(),symbols))list.append(button(issue.text,()=>{pageId=issue.page;selected=issue.component;mode='edit';render();}));properties.append(list);
  if(session.warning)properties.append(node('p','',session.warning),button('Відновити чернетку',()=>{try{session.recoverDraft();render();}catch(e){error(e);}}));
  for(const b of left.querySelectorAll('button'))b.disabled=!session.owner;
  draw();
 }
 function paste(){if(!clipboard)return;edit(d=>{const e=structuredClone(clipboard);e.id=crypto.randomUUID();e.name+=' · копія';d.pages.find(p=>p.id===current().id).blocks.push(e);selected=e.id;});}
 root.addEventListener('keydown',ev=>{if(ev.target.matches('input,select,textarea')||!(ev.metaKey||ev.ctrlKey))return;const key=ev.key.toLowerCase();if(!['z','c','v'].includes(key))return;ev.preventDefault();if(key==='z')session.travel(!ev.shiftKey);if(key==='c'&&element())clipboard=element();if(key==='v')paste();});
 return {get active(){return active;},get dirty(){return session.dirty;},async setProject(p){await session.setProject(p);pageId=current().id;selected='';values={};await this.refreshCode();render();},async refreshCode(){symbols=scanCodeVariables(await codeSource()).variables;for(const s of symbols)if(!Object.hasOwn(values,s.name))values[s.name]=s.value;if(active)render();},async save(){if(session.owner){await session.save();render();}},discardChanges(){session.discardChanges();},activate(value){active=value;root.hidden=!value;onVisibility(value);if(value){void this.refreshCode();render();}},shortcut(){return false;},showMessage(text){message.textContent=text;}};
}
