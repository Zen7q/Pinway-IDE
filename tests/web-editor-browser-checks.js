// Actual editor DOM/stylesheet regression against display-harness.cjs (no device).
(async()=>{
 const $=s=>document.querySelector(s),wait=()=>new Promise(r=>setTimeout(r,80)),assert=(v,m)=>{if(!v)throw Error(m);},click=s=>{assert($(s),'Missing '+s);$(s).click();};
 try{
  while(!$('#caption').textContent)await wait();click('#workspace-toggle');click('[data-workspace=web]');while(!$('.pw-palette'))await wait();
  $('.pw-palette').children[4].click();await wait();assert(!!$('.pw-component-selected'),'New component selected');
  assert($('.pw-device-screen').clientHeight>0,'Phone has a scrollable viewport');
  const header=$('.pw-left header').getBoundingClientRect(),generate=$('.pw-generate').getBoundingClientRect();assert(generate.bottom<=header.bottom,'Generate stays in left header');assert(!$('.pw-toolbar .pw-generate'),'No duplicate generation action in toolbar');
  $('.pw-component-selected').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:500,clientY:250}));await wait();
  const menu=$('.pw-context-menu');assert(menu&&menu.querySelectorAll('[role=menuitem]').length===5,'Context menu actions');menu.children[1].click();await wait();assert(document.querySelectorAll('.pw-panel .pw-block').length===2,'Duplicate component');
  $('.pw-stage').dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true,cancelable:true}));await wait();assert(document.querySelectorAll('.pw-panel .pw-block').length===1,'Keyboard delete');
  $('.pw-stage').dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));await wait();assert(document.querySelectorAll('.pw-panel .pw-block').length===2,'Undo restores deleted component');
  $('.pw-panel .pw-block').firstElementChild.click();await wait();assert($('.pw-component-selected'),'Canvas click selects');
  const authoredText=$('.pw-panel').textContent;
  const labels={en:'Layout',uk:'Компонування',ru:'Компоновка',es:'Disposición',de:'Anordnung',fr:'Disposition',pt:'Disposição',pl:'Układ','zh-CN':'布局',ja:'レイアウト'};
  await testSubscriber('shortcut','settings');click('[data-settings-tab=general]');
  for(const [lang,label]of Object.entries(labels)){
   $('#setting-language').value=lang;$('#setting-language').dispatchEvent(new Event('change',{bubbles:true}));await wait();
   assert(document.documentElement.lang===lang,'Language applied '+lang);assert($('.pw-properties').textContent.includes(label),'Web inspector translated '+lang);assert($('.pw-panel').textContent===authoredText,'User panel text preserved '+lang);
   assert($('.pw-toolbar').getAttribute('aria-label')!== 'Інструменти Web'||lang==='uk','Toolbar translated '+lang);
  }
  $('#setting-language').value='en';$('#setting-language').dispatchEvent(new Event('change',{bubbles:true}));$('#settings-dialog').close();await wait();
  $('.pw-left .pw-list>button').click();await wait();assert(document.querySelectorAll('[data-page]').length===2,'Add second page');
  $('.pw-page-row [aria-haspopup]').click();await wait();$('.pw-context-menu').lastElementChild.click();await wait();assert(document.querySelectorAll('[data-page]').length===1,'Delete targeted inactive page');
  $('.pw-stage').dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));await wait();assert(document.querySelectorAll('[data-page]').length===2,'Undo restores page');
  document.querySelectorAll('[data-page]')[1].dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true,cancelable:true}));await wait();assert(document.querySelectorAll('[data-page]').length===1,'Keyboard deletes focused page');
  $('.pw-page-row [aria-haspopup]').click();await wait();$('.pw-context-menu').lastElementChild.click();await wait();assert(document.querySelectorAll('[data-page]').length===1&&!$('.pw-panel .pw-block'),'Last page replaced by empty page');
  $('.pw-stage').dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));await wait();assert(document.querySelectorAll('.pw-panel .pw-block').length===2,'Undo restores last page and all contents');
  const firstPage=$('[data-page]').dataset.page;
  $('.pw-left .pw-list>button').click();await wait();const destination=$('[data-page][aria-current=true]').dataset.page;
  $('[data-page="'+firstPage+'"]').click();$('.pw-palette').children[0].click();await wait();
  const target=$('[data-field="Перехід:0"]');assert(target,'Text offers navigation');assert([...target.options].some(o=>o.textContent==='Головна'),'Authored page option is not translated');target.value=destination;target.dispatchEvent(new Event('change'));await wait();
  [...$('.pw-toolbar').querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Preview').click();await wait();
  $('.pw-panel [role=link]').click();await wait();assert($('[data-page][aria-current=true]').dataset.page===destination,'Preview updates selected page');assert(!$('.pw-left .pw-list:last-of-type>button'),'Preview updates layers');assert($('[data-field="Назва сторінки:0"]'),'Preview clears previous component inspector');
  [...$('.pw-toolbar').querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Editor').click();await wait();
  // Reproduce the actual event order: pointerdown -> field blur/change -> click.
  const before=document.querySelectorAll('.pw-panel .pw-block').length,field=$('[data-field="Назва сторінки:0"]'),add=$('.pw-palette').children[0];
  field.focus();field.value='Renamed once';add.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));field.dispatchEvent(new Event('change'));add.click();await wait();
  assert(document.querySelectorAll('.pw-panel .pw-block').length===before+1,'First click after blur adds component');
  $('.pw-palette').children[8].click();await wait();assert(!$('[data-field="Крок:0"]')&&!$('[data-field="Нейтраль:0"]'),'Chart hides irrelevant fields');
  assert($('.pw-generation-help').textContent.includes('Choose board in Code'),'Blocked generation offers board remedy');
  assert([...$('.pw-toolbar').querySelectorAll('button')].some(b=>b.getAttribute('aria-label')==='Undo · ⌘Z'),'Undo label');
  assert([...$('.pw-toolbar').querySelectorAll('button')].some(b=>b.getAttribute('aria-label')==='Fit to canvas'),'Fit label');
  assert(!window.testErrors.length,testErrors.join('\n'));document.body.dataset.webEditorResult='pass';document.body.dataset.webEditorReport='phone, selection, context duplicate, keyboard delete/undo, Display toolbar and generation placement, all 10 languages, authored text preserved, page menu/delete/last-page/undo';
 }catch(e){document.body.dataset.webEditorResult='fail';document.body.dataset.webEditorReport=e.stack;console.error(e);}
})();
