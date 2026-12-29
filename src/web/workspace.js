import {checkBase,version} from '../automation-version.mjs';
import {scanLocalVariables} from '../code/local-variables.mjs';
import {appendLocalVariables} from '../code/local-variable-controls.js';
import {bindSidebarResize,panelHeading} from '../workspace-panels';
import {createWebSession} from './session.mjs';
import {component,kinds,duplicatePage,removePage,issues,fonts,canonical,navigationKinds} from './model.mjs';
import {scanCodeSymbols} from './code-symbols.mjs';
import {cppTypes,typedSymbol,mergeSymbols,validateManualSymbol,previewEvent,componentValueType} from './bindings.mjs';
import {randomPassword} from './network.mjs';
import {generate} from './generate.mjs';
import {capability,resourceIssues} from './capabilities.mjs';
import {pinClaims,gpioIssues} from './pins.mjs';
import {renderMap} from './map.mjs';
import {renderPanel} from './preview.mjs';
import {icon,phoneCanvas,componentMenu} from './editor-view.mjs';
import {translate} from '../i18n.mjs';
const t=text=>translate(text,document.documentElement.lang);
const node=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
const button=(label,fn)=>{const b=node('button','',label);b.type='button';b.onclick=fn;return b;};
export function mountWeb({call,preferences,onChange,onSave,onVisibility,codeSource,onNew,onOpen,board=()=>'',onChooseBoard=()=>{},onPrepareVariable=async()=>null,onApplied=async()=>{}}){
 const root=node('main');root.id='web-editor';root.hidden=true;document.querySelector('.statusbar').before(root);
 const left=node('aside','pw-left pw-surface'),right=node('aside','pw-right pw-surface'),stage=node('section','pw-stage'),frame=node('div','pw-frame'),toolbar=node('nav','pw-toolbar workspace-toolbar'),message=node('div','pw-message'),panel=node('div'),properties=node('div','pw-properties');
 let automationPlan=null;
 let active=false,pageId='',selected='',mode='edit',wide=false,zoom=null,mapScale=1,closeContext=()=>{},clipboard=null,codeLocals=[],symbols=[],discovered=[],values={},histories={},claims=[],transientIssues=[],scanTicket=0,primary='',applying=false,renderer=null,lastBytes=0,appliedSource='';
 // A field's blur can commit during pointerdown. Keep its clicked destination
 // alive until click completes; then rebuild and restore keyboard field focus.
 let pointerActive=false,renderPending=false;
 const flushRender=()=>{pointerActive=false;if(!renderPending)return;renderPending=false;
  const focused=root.contains(document.activeElement)?document.activeElement:null,key=focused?.dataset.field;
  const selection=focused&&typeof focused.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;
  const scroll=properties.scrollTop;render();
  if(key){const control=[...properties.querySelectorAll('[data-field]')].find(n=>n.dataset.field===key);control?.focus({preventScroll:true});if(selection&&control?.setSelectionRange)control.setSelectionRange(...selection);properties.scrollTop=scroll;}
 };
 const requestRender=()=>{if(pointerActive){renderPending=true;return;}render();};
 root.addEventListener('pointerdown',()=>{pointerActive=true;},true);
 root.addEventListener('click',()=>queueMicrotask(flushRender),true);
 document.addEventListener('pointerup',()=>{if(pointerActive)setTimeout(flushRender,0);},true);
 document.addEventListener('pointercancel',flushRender,true);
 root.addEventListener('keydown',ev=>{if(ev.key==='Tab'&&ev.target.matches('input,select')){pointerActive=true;setTimeout(flushRender,0);}},true);
 let toolbarFrame=0;new ResizeObserver(()=>{if(toolbarFrame)return;toolbarFrame=requestAnimationFrame(()=>{toolbarFrame=0;const height=toolbar.offsetHeight+'px';if(root.style.getPropertyValue('--pw-toolbar-height')!==height)root.style.setProperty('--pw-toolbar-height',height);});}).observe(toolbar);
 const session=createWebSession({call,storage:localStorage,restore:()=>preferences().restore,changed:()=>{transientIssues=[];lastBytes=0;onChange();requestRender();}});
 const generateButton=button('Generate code',()=>void applyCode());generateButton.prepend(icon('export'));generateButton.className='pw-generate';
 const canvasButton=button('',()=>{selected='';render();});canvasButton.append(icon('grid'));canvasButton.title='Параметри полотна';canvasButton.setAttribute('aria-label','Параметри полотна');
 const generationHelp=node('div','pw-generation-help');const heading=panelHeading('Web');heading.append(generateButton,generationHelp);left.append(heading);right.append(panelHeading('Полотно',canvasButton),properties);frame.append(panel);stage.append(frame);root.append(left,toolbar,stage,right,message);
 panel.setAttribute('translate','no');const phone=phoneCanvas(frame,panel,stage,()=>renderToolbar());toolbar.setAttribute('aria-label','Інструменти Web');stage.setAttribute('aria-label','Полотно Web');
 const sash=node('div','pw-sash');sash.setAttribute('aria-label','Ширина бічної панелі Web');root.append(sash);bindSidebarResize(sash);
 const error=e=>{message.textContent=e.message||String(e);};
 const edit=fn=>{try{session.edit(fn);}catch(e){error(e);render();}};
 const doc=()=>session.document;
 const current=()=>doc().pages.find(p=>p.id===pageId)||doc().pages[0];
 const element=()=>current().blocks.find(e=>e.id===selected);
 function selectPage(id){pageId=id;selected='';render();left.querySelector(`[data-page="${CSS.escape(pageId)}"]`)?.focus({preventScroll:true});}
 function deletePage(id=current().id){edit(d=>{pageId=removePage(d,id,t('Нова сторінка'))||current().id;selected='';});stage.focus({preventScroll:true});}
 function pageContext(id,point){closeContext();selectPage(id);closeContext=componentMenu(root,point,[{label:'Дублювати сторінку',run:()=>edit(d=>{pageId=duplicatePage(d,id)||id;}),disabled:doc().pages.length>=40},{label:'Копіювати сторінку',run:()=>{clipboard={type:'page',value:structuredClone(current())};}},{label:'Зробити стартовою',run:()=>edit(d=>{const i=d.pages.findIndex(p=>p.id===id);d.pages.unshift(...d.pages.splice(i,1));}),disabled:doc().pages[0].id===id},{label:'Видалити сторінку',run:()=>deletePage(id),danger:true}],()=>stage.focus({preventScroll:true}),'Дії зі сторінкою');}
 stage.addEventListener('click',ev=>{if(mode==='edit'&&selected&&!ev.target.closest('.pw-block')){selected='';render();}});
 function selectElement(id){selected=id;render();stage.focus({preventScroll:true});}
 function removeSelected(){if(!element())return;edit(d=>{const p=d.pages.find(p=>p.id===current().id);p.blocks=p.blocks.filter(e=>e.id!==selected);selected='';});stage.focus({preventScroll:true});}
 function duplicateSelected(){if(!element())return;clipboard=structuredClone(element());paste();}
 function moveSelected(direction){edit(d=>{const p=d.pages.find(p=>p.id===current().id),i=p.blocks.findIndex(e=>e.id===selected),next=i+direction;if(i>=0&&next>=0&&next<p.blocks.length)[p.blocks[i],p.blocks[next]]=[p.blocks[next],p.blocks[i]];});}
 function context(id,point){if(mode!=='edit')return;closeContext();selectElement(id);const index=current().blocks.findIndex(e=>e.id===selected);closeContext=componentMenu(root,point,[{label:'Копіювати',run:()=>{clipboard=structuredClone(element());}},{label:'Дублювати',run:duplicateSelected},{label:'Перемістити вище',run:()=>moveSelected(-1),disabled:index===0},{label:'Перемістити нижче',run:()=>moveSelected(1),disabled:index===current().blocks.length-1},{label:'Видалити',run:removeSelected,danger:true}],()=>stage.focus({preventScroll:true}));}
 function renderToolbar(){
  toolbar.replaceChildren();const group=(cls='')=>{const g=node('div',cls);toolbar.append(g);return g;},separator=()=>toolbar.append(node('i'));
  const tool=(parent,label,fn,glyph,pressed)=>{const b=button(glyph?'':label,fn);b.title=label;b.setAttribute('aria-label',label);if(glyph)b.append(icon(glyph));if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));parent.append(b);return b;};
  const history=group();tool(history,'Скасувати · ⌘Z',()=>session.travel(),'undo').disabled=!session.canUndo;tool(history,'Повторити · ⇧⌘Z',()=>session.travel(false),'redo').disabled=!session.canRedo;separator();
  const modes=group('pw-modes');for(const [value,label]of [['edit','Редактор'],['preview','Прев’ю'],['map','Мапа']])tool(modes,label,()=>{closeContext();mode=value;if(value==='preview')message.textContent='Локальна симуляція без підключення до плати.';render();},null,mode===value);separator();
  const scale=group(),changeZoom=amount=>{zoom=Math.max(.25,Math.min(2,Math.round(((mode==='map'?mapScale:phone.scale)+amount)*100)/100));draw();renderToolbar();};
  tool(scale,'Зменшити',()=>changeZoom(-.1),'minus');const reset=tool(scale,Math.round((mode==='map'?mapScale:phone.scale)*100)+'%',()=>{zoom=1;draw();renderToolbar();});reset.className='pw-zoom';tool(scale,'Збільшити',()=>changeZoom(.1),'plus');tool(scale,'Вписати полотно',()=>{zoom=null;draw();renderToolbar();},'fit');separator();
  tool(toolbar,'Широкий екран',()=>{wide=!wide;zoom=null;draw();renderToolbar();},'monitor',wide);
 }
 async function applyCode(){
  if(applying||!session.owner)return false;applying=true;
  try{
   await onSave();await refreshCode({strict:true});const source=await codeSource(),snapshot=doc(),owner=session.owner;const conflicts=gpioIssues(snapshot,board(),claims).filter(i=>i.severity==='critical');if(conflicts.length)throw Error(conflicts.map(i=>i.text).join('\n'));const plan=generate(snapshot,symbols,board(),source,primary);
   const proposed=await call('web',{op:'preview',root:owner,source:snapshot,files:plan.files});
   const dialog=node('dialog','pw-apply-dialog'),title=node('h2','','Застосувати Web до Code'),summary=node('p','',`Ресурси панелі: ${plan.bytes} байтів. ${plan.profile.name}. ${proposed.changes.length} змінених файлів.`),body=node('div','pw-diff-list'),confirmations=[];
   for(const change of proposed.changes){const details=node('details'),heading=node('summary','',change.file+(change.manual?' · ручні зміни':'')),grid=node('div','pw-diff'),old=node('pre','',change.current||'Новий файл'),next=node('pre','',change.proposed);details.append(heading,grid);grid.append(old,next);if(change.manual){const label=node('label','pw-confirm'),box=node('input');box.type='checkbox';label.append(box,node('span','','Підтверджую заміну ручних змін у цьому файлі'));confirmations.push({box,file:change.file});details.append(label);}body.append(details);}
   body.prepend(node('p','','Ліворуч поточна версія, праворуч запропонована. setup()/loop() отримають виклики Web. Блокувальний код має регулярно викликати pinwayWebTick(), щоб тайм-аут керування обслуговувався. Паролі присутні тільки у приватній конфігурації.'));
   const warning=node('p'),cancel=button('Скасувати',()=>dialog.close()),apply=button('Застосувати',async()=>{
    if(confirmations.some(c=>!c.box.checked)){warning.textContent='Підтверди кожен файл із ручними змінами або скасуй застосування.';return;}
    if(session.owner!==owner||board()!==plan.board||JSON.stringify(doc())!==JSON.stringify(snapshot)||await codeSource()!==source){warning.textContent='Проєкт, плата, макет або Code змінилися. Відкрий перегляд знову.';return;}
    apply.disabled=true;cancel.disabled=true;
    try{const result=await call('web',{op:'apply',board:plan.board,root:owner,source:snapshot,files:plan.files,base:proposed.base,confirmed:confirmations.map(c=>c.file)});await onApplied(result);appliedSource=JSON.stringify(snapshot);lastBytes=plan.bytes;message.textContent='Web застосовано до Code. Файли доступні в src/pinway_web. Завантаження виконується через USB.';dialog.returnValue='applied';dialog.close();}catch(e){warning.textContent=e.message;apply.disabled=false;cancel.disabled=false;}
   });dialog.append(title,summary,body,warning,cancel,apply);root.append(dialog);dialog.showModal();
   return await new Promise(resolve=>dialog.addEventListener('close',()=>{const ok=dialog.returnValue==='applied';dialog.remove();resolve(ok);},{once:true}));
  }catch(e){error(e);transientIssues=[{page:current().id,component:selected,code:'generation',severity:'critical',text:e.message}];return false;}finally{applying=false;render();}
 }
 function changeElement(key,value){edit(d=>{const e=d.pages.find(p=>p.id===current().id)?.blocks.find(e=>e.id===selected);if(e)e[key]=value;});}
 function field(label,value,change,{type='text',options,authoredOptions=false}={}){
  const row=node('label','pw-field'),name=node('span','',label),control=node(options?'select':'input');
  if(options)for(const [key,text]of options){const o=node('option','',text);o.value=key;if(authoredOptions&&key)o.setAttribute('translate','no');control.append(o);}else control.type=type;
  if(type==='checkbox')control.checked=Boolean(value);else control.value=value??'';
  control.dataset.field=label+':'+[...properties.querySelectorAll('[data-field]')].filter(n=>n.dataset.field.startsWith(label+':')).length;
  control.onchange=()=>change(type==='checkbox'?control.checked:type==='number'?Number(control.value):control.value);row.append(name,control);properties.append(row);
 }
 function actionFields(e,key,label){
  properties.append(node('h3','pw-event-title',label));const a=e.events[key];
  const update=next=>changeElement('events',{...e.events,[key]:next});
  field('Дія',a.type,type=>update(type==='none'?{type}:type==='gpio'?{type,pin:2,level:false}:type==='call'?{type,name:'',args:[]}:{type,name:'',value:0}),{options:[['none','Без дії'],['set','Записати змінну'],['call','Викликати функцію'],['gpio','GPIO']]});
  if(a.type==='none')return;
  if(a.type==='gpio'){field('GPIO',a.pin,v=>update({...a,pin:v}),{type:'number'});field('Рівень',a.mode==='value'?'value':String(a.level),v=>update({...a,level:v==='true',mode:v==='value'?'value':'fixed'}),{options:[['false','LOW'],['true','HIGH'],...(e.kind==='toggle'&&key==='change'?[['value','Значення перемикача']]:[])]});if(claims.some(c=>c.pin===a.pin&&!c.reserved))field('Підтверджую спільний GPIO '+a.pin,(doc().sharedPins||[]).includes(a.pin),value=>edit(d=>{d.sharedPins=value?[...new Set([...(d.sharedPins||[]),a.pin])]:(d.sharedPins||[]).filter(p=>p!==a.pin);}),{type:'checkbox'});return;}
  const choices=symbols.filter(s=>a.type==='call'?s.kind==='function':s.kind!=='function'&&!s.readonly);
  field(a.type==='call'?'Функція':'Змінна',a.name,name=>{const s=choices.find(s=>s.name===name);update(a.type==='call'?{...a,name,args:s?.parameters.map(p=>({source:'literal',value:p.type==='boolean'?false:p.type==='text'?'':0}))||[]}:{...a,name,value:s?.type==='boolean'?false:s?.type==='text'?'':0});},{options:[['','Вибери символ'],...choices.map(s=>[s.name,s.name]),...(a.name&&!choices.some(s=>s.name===a.name)?[[a.name,a.name+' · не знайдено']]:[])]});
  const symbol=choices.find(s=>s.name===a.name);
  if(a.type==='set'){field('Значення',a.value,v=>update({...a,value:v}),{type:symbol?.type==='boolean'?'checkbox':symbol?.type==='text'?'text':'number'});return;}
  for(const [i,p]of (symbol?.parameters||[]).entries()){
   const arg=a.args[i]||{source:'literal',value:p.type==='boolean'?false:p.type==='text'?'':0},setArg=value=>{const args=[...a.args];args[i]=value;update({...a,args});};
   const sources=[['literal','Стале значення'],...(['slider','toggle','input','select'].includes(e.kind)&&key==='change'?[['value','Значення компонента']]:[]),...(e.kind==='joystick'?[['x','Координата x'],['y','Координата y']]:[])];
   field(`${p.name} (${p.cppType})`,arg.source,source=>setArg({source,...(source==='literal'?{value:p.type==='boolean'?false:p.type==='text'?'':0}:{})}),{options:sources});
   if(arg.source==='literal')field('Значення '+p.name,arg.value,value=>setArg({...arg,value}),{type:p.type==='boolean'?'checkbox':p.type==='text'?'text':'number'});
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
    if(s.kind==='function')s.parameters=inputs.parameters.value.trim()?inputs.parameters.value.split(',').map(value=>{const parts=value.trim().split(/\s+/),name=parts.pop(),cppType=parts.join(' ');return typedSymbol({cppType,name});}):[];
    else Object.assign(s,typedSymbol({cppType:s.cppType}),{readonly:false,value:s.cppType==='bool'?false:s.cppType==='String'?'':0});
    validateManualSymbol(s);if(symbols.some(x=>x.name===s.name))throw Error('Такий символ уже є в каталозі.');
    edit(d=>{d.symbols.push(s);});void refreshCode();dialog.close();
   }catch(e){warning.textContent=e.message;}
  });form.append(warning,cancel,submit);dialog.append(title,form);dialog.onclose=()=>dialog.remove();root.append(dialog);dialog.showModal();inputs.name.focus();
 }
 async function refreshCode({strict=false}={}){try{const ticket=++scanTicket,owner=session.owner,source=await codeSource();const [bundle,circuit]=owner?await Promise.all([call('displayLvgl',{op:'load',root:owner}),call('designer',{op:'projectLoad',root:owner})]):[null,null];const display=bundle?.data?await call('displayLvgl',{op:'document',root:owner,data:bundle.data}):null;if(ticket!==scanTicket||owner!==session.owner)return;const scanned=scanCodeSymbols(source);transientIssues=[];discovered=scanned.symbols;codeLocals=scanLocalVariables(source);symbols=mergeSymbols(discovered,doc().symbols);claims=pinClaims(source,display,circuit,symbols);for(const s of symbols.filter(s=>s.kind!=='function'))if(!Object.hasOwn(values,s.name))values[s.name]=s.value;if(active)render();}catch(e){error(e);if(strict)throw e;}}
 function localControls(e){
  const owner=session.owner,id=e?.id;
  const locals=codeLocals.map(local=>({...local,bindingCompatible:!e||(e.kind==='toggle'?local.type==='boolean'&&!local.readonly:['slider','value'].includes(e.kind)?local.type==='number'&&(e.kind!=='slider'||!local.readonly):['input','select'].includes(e.kind)?local.type!=='boolean'&&!local.readonly:true)}));
  appendLocalVariables(properties,locals,async local=>{try{const name=await onPrepareVariable(local);if(!name||session.owner!==owner)return;await refreshCode();if(id)edit(d=>{const item=d.pages.flatMap(p=>p.blocks).find(item=>item.id===id);if(item)item.binding=name;});}catch(e){error(e);}},{open:!symbols.some(s=>s.kind!=='function')});
 }
 function event(e,name,value){
  // Preview values are kept in this workspace and never sent to the host.
  const result=previewEvent(e,name,value,values,symbols);values=result.values;
  if(result.accepted&&!e.binding&&name==='change'&&typeof value!=='object')values['@component/'+e.id]=value;
  if(result.messages.length)message.textContent=result.messages.join(' ');
  if(!result.accepted){draw();return;}
  renderer?.update?.(values,histories);
  if(!['button','joystick','input','slider'].includes(e.kind))draw();
 }
 function draw(){renderer?.dispose?.();phone.hide();stage.classList.toggle('pw-wide',wide&&mode!=='map');stage.classList.toggle('pw-map-mode',mode==='map');panel.replaceChildren();
  root.classList.toggle('pw-no-project',!session.owner);if(!session.owner){frame.replaceChildren(panel);panel.className='design-welcome';panel.append(node('h1','','Створи вебпанель свого пристрою.'),node('p','','Відкрий або створи проєкт Pinway.'),button('Новий проєкт',onNew),button('Відкрити проєкт',onOpen));return;}
  if(mode==='map'){frame.replaceChildren(panel);renderMap(panel,doc(),{openPage:id=>{pageId=id;selected='';mode='edit';render();},openComponent:(page,id)=>{pageId=page;selected=id;mode='edit';render();}});const svg=panel.querySelector('svg'),w=Number(svg.getAttribute('width')),h=Number(svg.getAttribute('height'));mapScale=zoom??Math.min(1,Math.max(.2,(stage.clientWidth-40)/w),Math.max(.2,(stage.clientHeight-40)/h));svg.style.width=w*mapScale+'px';svg.style.height=h*mapScale+'px';return;}
  const view=doc();for(const e of view.pages.flatMap(p=>p.blocks))e.valueType=componentValueType(e,symbols);
  renderer=renderPanel(panel,view,{pageId,values,history:histories,interactive:mode==='preview',selected:mode==='edit'?selected:'',emptyMessage:t('Додай перший компонент із лівої панелі.'),componentLabel:name=>t(name+' · елемент'),contextMenu:context,select:selectElement,event,navigate:id=>{pageId=id;selected='';render();}});phone.show(view,current(),mode,wide,zoom);
 }
 function render(){
  closeContext();
  symbols=mergeSymbols(discovered,doc().symbols);
  left.querySelectorAll('section,footer').forEach(n=>n.remove());toolbar.replaceChildren();properties.replaceChildren();
  const palette=node('section','pw-palette');for(const [kind,label]of Object.entries(kinds))palette.append(button(label,()=>edit(d=>{const e=component(kind);e.name=t(e.name);e.text=t(e.text);e.options=e.options.map(t);d.pages.find(p=>p.id===current().id).blocks.push(e);selected=e.id;mode='edit';})));left.append(palette);
  const pages=node('section','pw-list');pages.append(node('h3','','Сторінки'),button('Додати сторінку',()=>edit(d=>{if(d.pages.length>=40)return;const p={id:crypto.randomUUID(),name:t('Нова сторінка'),blocks:[]};d.pages.push(p);pageId=p.id;selected='';})));
  for(const p of doc().pages){const row=node('div','pw-page-row'),b=button(p.name,()=>selectPage(p.id)),more=button('⋯',()=>{const r=more.getBoundingClientRect();pageContext(p.id,{x:r.left,y:r.bottom});});b.dataset.page=p.id;b.setAttribute('translate','no');b.setAttribute('aria-current',String(p.id===current().id));more.setAttribute('aria-label','Дії зі сторінкою');more.title='Дії зі сторінкою';more.setAttribute('aria-haspopup','menu');row.oncontextmenu=ev=>{ev.preventDefault();pageContext(p.id,{x:ev.clientX,y:ev.clientY});};b.onkeydown=ev=>{if(['Delete','Backspace'].includes(ev.key)){ev.preventDefault();ev.stopPropagation();deletePage(p.id);}if(ev.key==='ContextMenu'||ev.shiftKey&&ev.key==='F10'){ev.preventDefault();const r=b.getBoundingClientRect();pageContext(p.id,{x:r.left,y:r.bottom});}};row.append(b,more);pages.append(row);}left.append(pages);
  const layers=node('section','pw-list');layers.append(node('h3','','Компоненти'));for(const e of current().blocks){const item=button(e.name,()=>selectElement(e.id));item.setAttribute('translate','no');item.setAttribute('aria-current',String(e.id===selected));item.oncontextmenu=ev=>{ev.preventDefault();context(e.id,{x:ev.clientX,y:ev.clientY});};layers.append(item);}left.append(layers);
  left.append(node('footer','',session.dirty?'Незбережені зміни':'Збережено в проєкті'));
  const e=element();
  const inspectorTitle=right.querySelector('.workspace-panel-heading h2');inspectorTitle.setAttribute('translate',e?'no':'yes');inspectorTitle.firstChild.textContent=e?e.name:'Полотно';
  if(e){
   field('Назва',e.name,v=>changeElement('name',v));field('Текст',e.text,v=>changeElement('text',v));
   properties.append(node('h3','pw-event-title','Дані'));
   field('Змінна Code',e.binding,v=>changeElement('binding',v),{authoredOptions:true,options:[['','Без прив’язки'],...symbols.filter(s=>s.kind!=='function').map(s=>[s.name,s.name]),...(e.binding&&!symbols.some(s=>s.name===e.binding)?[[e.binding,e.binding+' · не знайдено']]:[])]});
   if(['text','toggle','slider','input','select','value'].includes(e.kind))localControls(e);
   properties.append(node('h3','pw-event-title','Вигляд'));
   if(!['text','button'].includes(e.kind))field('Компонування',e.layout,v=>changeElement('layout',v),{options:[['column','Колонка'],['row','Рядок']]});
   field('Блок',e.group||'',v=>changeElement('group',v),{authoredOptions:true,options:[['','Окремий компонент'],...(current().groups||[]).map(g=>[g.id,g.name])]});
   if((current().groups||[]).some(g=>g.id===e.group&&g.layout==='row'))field('Частка ширини',e.span,v=>changeElement('span',v),{type:'number'});
   field('Оновлення, мс (0 = загальне)',e.updateMs,v=>changeElement('updateMs',v),{type:'number'});
   if(navigationKinds.includes(e.kind)||e.target)field('Перехід',e.target,v=>changeElement('target',v),{authoredOptions:true,options:[['','Без переходу'],...doc().pages.map(p=>[p.id,p.name])]});
   const numericFields=[...(['slider','chart','joystick'].includes(e.kind)?[['min','Мінімум'],['max','Максимум']]:[]),...(['slider','joystick'].includes(e.kind)?[['step','Крок']]:[]),...(e.kind==='joystick'?[['neutral','Нейтраль']]:[])];
   for(const [key,label]of numericFields)field(label,e[key],v=>changeElement(key,v),{type:'number'});
   if(e.kind==='select')field('Варіанти через кому',e.options.join(', '),v=>changeElement('options',v.split(',').map(s=>s.trim())));
   if(e.kind==='chart'){
    properties.append(node('h3','pw-event-title','Показники графіка'));field('Діапазон історії, вимірювань',e.history||capability(board()).history||120,v=>changeElement('history',v),{type:'number'});
    for(const [index,s]of e.series.entries()){
     const update=next=>changeElement('series',e.series.map((value,i)=>i===index?next:value));
     field('Показник',s.binding,v=>update({...s,binding:v}),{options:symbols.filter(s=>s.kind!=='function'&&s.type==='number').map(s=>[s.name,s.name])});
     field('Підпис',s.label,v=>update({...s,label:v}));field('Колір',s.color,v=>update({...s,color:v}),{type:'color'});
     properties.append(button('Прибрати показник',()=>changeElement('series',e.series.filter((_,i)=>i!==index))));
    }
    properties.append(button('Додати показник',()=>{const s=symbols.find(s=>s.kind!=='function'&&s.type==='number');if(!s)return error('Спочатку оголоси числову змінну в Code.');if(e.series.length>=8)return;changeElement('series',[...e.series,{binding:s.name,label:s.name,color:doc().theme.accent}]);}));
   }
   if(e.kind==='button')field('Утримання, мс',e.holdMs,v=>changeElement('holdMs',v),{type:'number'});
   for(const [key,label]of (e.kind==='button'?[['press','Натиснуто'],['release','Відпущено'],['hold','Утримання'],['disconnect','Втрачено зв’язок']]:e.kind==='joystick'?[['change','Рух x/y'],['release','Відпущено'],['disconnect','Втрачено зв’язок']]:['toggle','slider','input','select'].includes(e.kind)?[['change','Зміна значення']]:[]))actionFields(e,key,label);
   if(e.kind==='image'){const input=node('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.onchange=async()=>{const file=input.files[0];if(!file)return;if(file.size>2000000)return error('Зображення має бути менше 2 МБ.');const reader=new FileReader();reader.onload=()=>changeElement('image',reader.result);reader.readAsDataURL(file);};properties.append(input);}
   properties.append(button('Копіювати',()=>{clipboard=structuredClone(e);}),button('Дублювати',duplicateSelected),button('Видалити',removeSelected));
   for(const [label,direction]of [['Перемістити вище',-1],['Перемістити нижче',1]])properties.append(button(label,()=>moveSelected(direction)));
  }else{
   field('Назва сторінки',current().name,v=>edit(d=>{d.pages.find(p=>p.id===current().id).name=v;}));
   properties.append(button('Дублювати сторінку',()=>edit(d=>{pageId=duplicatePage(d,current().id)||pageId;})));
   properties.append(button('Копіювати сторінку',()=>{clipboard={type:'page',value:structuredClone(current())};}),button('Вставити з буфера',paste));
   properties.append(button('Видалити сторінку',()=>deletePage()));
   properties.append(button('Зробити стартовою',()=>edit(d=>{const i=d.pages.findIndex(p=>p.id===current().id);d.pages.unshift(...d.pages.splice(i,1));})));
   properties.append(node('h3','pw-event-title','Блоки компонування'),button('Додати блок',()=>edit(d=>{const p=d.pages.find(p=>p.id===current().id);(p.groups||=[]).push({id:crypto.randomUUID(),name:t('Новий блок'),layout:'row'});})));
   for(const group of current().groups||[]){field('Назва блока',group.name,value=>edit(d=>{d.pages.find(p=>p.id===current().id).groups.find(g=>g.id===group.id).name=value;}));field('Напрям',group.layout,value=>edit(d=>{d.pages.find(p=>p.id===current().id).groups.find(g=>g.id===group.id).layout=value;}),{options:[['row','Рядок'],['column','Колонка']]});properties.append(button('Видалити блок',()=>edit(d=>{const p=d.pages.find(p=>p.id===current().id);p.groups=p.groups.filter(g=>g.id!==group.id);for(const e of p.blocks)if(e.group===group.id)e.group='';})));}
   field('Загальне оновлення, мс',doc().updateMs,v=>edit(d=>{d.updateMs=v;}),{type:'number'});
   field('Нижня навігація',doc().navigation,v=>edit(d=>{d.navigation=v;}),{type:'checkbox'});
   for(const [key,label]of [['background','Тло'],['surface','Блоки'],['text','Текст'],['accent','Акцент']])field(label,doc().theme[key],v=>edit(d=>{d.theme[key]=v;}),{type:'color'});
   field('Шрифт',doc().theme.font,v=>edit(d=>{d.theme.font=v;}),{options:Object.keys(fonts).map(k=>[k,k])});
   for(const [key,label]of [['spacing','Відступи'],['radius','Заокруглення'],['width','Ширина панелі']])field(label,doc().theme[key],v=>edit(d=>{d.theme[key]=v;}),{type:'number'});
   localControls();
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
  if(mode==='preview')for(const s of symbols.filter(s=>s.kind!=='function'))field('Тестове '+s.name,values[s.name]??s.value,v=>{values[s.name]=v;draw();},{type:s.type==='boolean'?'checkbox':s.type==='text'?'text':'number'});
  const profile=capability(board()),list=node('section','pw-issues');list.append(node('h3','','Проблеми'));const pendingIssues=[...issues(doc(),symbols),...resourceIssues(doc(),profile,lastBytes),...gpioIssues(doc(),board(),claims),...transientIssues];generateButton.disabled=!session.owner||applying||pendingIssues.some(i=>i.severity==='critical');for(const issue of pendingIssues){const item=button((issue.severity==='warning'?'Увага: ':'Помилка: ')+issue.text,()=>{pageId=issue.page;selected=issue.component;mode='edit';render();});item.dataset.severity=issue.severity;list.append(item);}properties.append(list);
  const critical=pendingIssues.filter(i=>i.severity==='critical');generationHelp.replaceChildren();generateButton.removeAttribute('title');
  if(session.owner&&critical.length){generateButton.title=critical[0].text;const reason=node('p','pw-generation-reason',critical[0].text);reason.title=critical[0].text;generationHelp.append(reason,button(t('Проблеми')+': '+critical.length,()=>{const issue=critical[0];pageId=issue.page;selected=issue.component;render();properties.querySelector('.pw-issues')?.scrollIntoView({block:'nearest'});properties.querySelector('.pw-issues button')?.focus();}));if(profile.id==='unsupported')generationHelp.append(button('Вибрати плату в Code',onChooseBoard));}
  properties.append(node('p','',profile.name),node('p','',`Клієнтів: ${profile.clients}. Мінімальний інтервал: ${profile.minUpdateMs} мс. Історія: ${profile.history} вимірювань/канал.`),node('p','',profile.notes));if(lastBytes)properties.append(node('p','',`Остання оцінка ресурсів: ${lastBytes} байтів.`));
  if(session.warning)properties.append(node('p','',session.warning),button('Відновити чернетку',()=>{try{session.recoverDraft();render();}catch(e){error(e);}}));
  for(const b of left.querySelectorAll('button:not(.pw-generate)'))b.disabled=!session.owner;
  draw();renderToolbar();
 }
 function paste(){if(!clipboard)return;edit(d=>{if(clipboard.type==='page'){if(d.pages.length>=40)return;const temp={pages:[structuredClone(clipboard.value)]};duplicatePage(temp,temp.pages[0].id);const p=temp.pages[1];d.pages.push(p);pageId=p.id;selected='';return;}const e=structuredClone(clipboard);e.id=crypto.randomUUID();e.name=t(e.name+' · копія');const p=d.pages.find(p=>p.id===current().id);if(!(p.groups||[]).some(g=>g.id===e.group))e.group='';p.blocks.push(e);selected=e.id;});}
 setInterval(()=>{if(!active||mode!=='preview')return;const limit=capability(board()).history||120;for(const e of doc().pages.flatMap(p=>p.blocks).filter(e=>e.kind==='chart'))for(const s of e.series){const value=values[s.binding];if(typeof value==='number'){const samples=histories[s.binding]||=[];samples.push(value);if(samples.length>limit)samples.shift();}}renderer?.update?.(values,histories);},500);
 window.addEventListener('pinway:languagechange',()=>{if(active)render();});
 document.addEventListener('keydown',ev=>{if(!active||document.querySelector('dialog[open]')||ev.target.closest('input,select,textarea,[contenteditable=true],[role=menu]'))return;if(mode==='edit'&&selected&&['Delete','Backspace'].includes(ev.key)){ev.preventDefault();removeSelected();return;}if(!(ev.metaKey||ev.ctrlKey))return;const key=ev.key.toLowerCase();if(!['z','c','v','d'].includes(key))return;ev.preventDefault();if(key==='z')session.travel(!ev.shiftKey);if(key==='c')clipboard=element()||{type:'page',value:structuredClone(current())};if(key==='v')paste();if(key==='d')duplicateSelected();});
 return {async automation(op,args={}){
   if(!session.owner||applying)throw Error('Web is busy or no project is open.');
   if(op==='get')return {document:doc(),base:await version(doc())};
   if(op==='templates')return Object.fromEntries(Object.keys(kinds).map(k=>[k,component(k)]));
   if(op==='replace'){const owner=session.owner,snapshot=doc(),before=canonical(snapshot);await checkBase(snapshot,args.base);if(owner!==session.owner||before!==canonical(doc()))throw Error('Web changed.');session.edit(next=>{for(const key of Object.keys(next))delete next[key];Object.assign(next,structuredClone(args.document));});pageId=current().id;selected='';render();return {document:doc(),base:await version(doc())};}
   if(op==='generate'){
    await onSave();await refreshCode({strict:true});const owner=session.owner,source=await codeSource(),snapshot=doc(),plan=generate(snapshot,symbols,board(),source,primary);
    let proposed,confirmed=[],reviewedFiles=plan.files;
    if(args.reviewToken){
     const review=automationPlan;
     if(!review||review.token!==args.reviewToken||review.owner!==owner||review.board!==plan.board||JSON.stringify(review.snapshot)!==JSON.stringify(snapshot)||review.source!==source)throw Error('Generation review expired. Generate a fresh preview.');
     proposed=review.proposed;reviewedFiles=review.files;confirmed=Array.isArray(args.confirmedFiles)?args.confirmedFiles:[];
     if(proposed.changes.some(c=>c.manual&&!confirmed.includes(c.file)))throw Error('Confirm each reviewed manual file explicitly.');
    }else{
     proposed=await call('web',{op:'preview',root:owner,source:snapshot,files:plan.files});
     if(proposed.changes.some(c=>c.manual)){const token=crypto.randomUUID();automationPlan={token,owner,board:plan.board,snapshot,source,proposed,files:plan.files};return {requiresReview:true,reviewToken:token,changes:proposed.changes};}
    }
    if(owner!==session.owner||JSON.stringify(doc())!==JSON.stringify(snapshot)||await codeSource()!==source||board()!==plan.board)throw Error('Project changed during generation.');
    const result=await call('web',{op:'apply',board:plan.board,root:owner,source:snapshot,files:reviewedFiles,base:proposed.base,confirmed});automationPlan=null;await onApplied(result);appliedSource=JSON.stringify(snapshot);lastBytes=plan.bytes;return result;
   }
   throw Error('Unknown Web operation.');
  },get active(){return active;},get dirty(){return session.dirty;},async setProject(p){automationPlan=null;closeContext();zoom=null;primary=p?.primary||'';appliedSource='';lastBytes=0;transientIssues=[];await session.setProject(p);pageId=current().id;selected='';codeLocals=[];values={};histories={};await refreshCode();render();},refreshCode,applyCode,async beforeBuild(){await session.save();const state=await call('web',{op:'status',root:session.owner});if(!state.applied&&!doc().pages.some(p=>p.blocks.length))return true;if(state.applied&&state.board===board()&&canonical(state.source)===canonical(doc()))return true;message.textContent='Макет Web ще не застосовано до Code.';return applyCode();},async save(){if(session.owner){await session.save();render();}},discardChanges(){session.discardChanges();},activate(value){closeContext();active=value;root.hidden=!value;onVisibility(value);if(value){void refreshCode();render();stage.tabIndex=0;stage.focus();}},shortcut(){return false;},showMessage(text){message.textContent=text;}};
}
