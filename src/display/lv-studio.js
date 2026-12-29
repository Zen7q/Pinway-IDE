import lvglCatalog from '../../assets/lv-studio/catalog.json' with {type:'json'};
import {checkBase,version} from '../automation-version.mjs';
import {readDisplayPreferences,saveDisplayPreferences} from './preferences.mjs';
// LV Studio owns editing/rendering; Pinway owns project persistence and generated files.
import {bindSidebarResize,sidebarWidth} from '../workspace-panels.js';
export function mountLvglDisplay(options) {
 const {call,onChange,onSave,onVisibility}=options;
 const root=document.createElement('main');root.id='display-lvgl-editor';root.hidden=true;
 root.innerHTML='<span class="lvgl-save-state" role="status"></span><section class="lvgl-frame-wrap"><div class="lvgl-loading" role="status">Opening the display editor…</div></section><p class="lvgl-notice" role="status"></p>';
 const glyph=path=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
 const header=document.createElement('div');header.className='lvgl-header-tools';header.hidden=true;
 header.innerHTML=`<div class="lvgl-context" role="toolbar" aria-label="Display tools">
 <button data-command="undo" title="Undo" aria-label="Undo">${glyph('m9 5-5 5 5 5M4 10h10a6 6 0 0 1 6 6')}</button><button data-command="redo" title="Redo" aria-label="Redo">${glyph('m15 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6')}</button><i></i>
 <button data-command="display" class="lvgl-device" title="Display & device" aria-label="Display & device">${glyph('M3 4h18v13H3ZM8 21h8m-4-4v4')}<span data-device>320 × 240</span></button>
 <button data-command="app-theme" class="lvgl-app-theme" title="Theme of the designed display" aria-label="Theme of the designed display">${glyph('M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z')}<span data-app-theme>Light</span></button>
 <div class="lvgl-modes" role="group" aria-label="Display view"><button data-command="design" aria-pressed="true">Design</button><button data-command="code" aria-pressed="false">Code</button></div>
 <select data-screen aria-label="Screen"></select><button data-command="screen" title="New screen" aria-label="New screen">+</button><button data-command="shared" title="Shared layer" aria-label="Shared layer">${glyph('m3 7 9-4 9 4-9 4Zm0 5 9 4 9-4M3 17l9 4 9-4')}</button>
 </div><div class="lvgl-header-actions"><button type="button" class="lvgl-generate" data-generate>Generate code</button><button data-command="run" data-run aria-pressed="false">${glyph('m8 5 11 7-11 7Z')} Run</button></div>`;
 const chrome=document.querySelector('.chrome');if(chrome){chrome.insertBefore(header,chrome.querySelector('.zoom-controls'));}else root.append(header);
 let screenKey='',pendingPreferences=null;
 function applyEditorPreferences(){if(!ready)return;const prefs=readDisplayPreferences();pendingPreferences=JSON.stringify(prefs);request('editor-settings',{settings:prefs});}
 window.addEventListener('pinway-display-settings',()=>{try{applyEditorPreferences();}catch(error){showMessage(error);}});
 function command(action){try{request('command',{action});}catch(error){showMessage(error);}}
 header.querySelectorAll('[data-command]').forEach(button=>button.onclick=()=>command(button.dataset.command));
 header.querySelector('[data-screen]').onchange=event=>command('select:'+event.target.value);
 function syncControls(){if(!ready||!active)return;try{const info=request('state');
  if(info.view?.editor){const expected=readDisplayPreferences();const matches=Object.keys(expected).every(k=>expected[k]===info.view.editor[k]);if(!pendingPreferences||matches){pendingPreferences=null;saveDisplayPreferences(info.view.editor,false);}}
  const screens=info.screens||[],key=JSON.stringify(screens);const select=header.querySelector('[data-screen]');if(key!==screenKey){screenKey=key;select.replaceChildren(...screens.map(s=>{const o=document.createElement('option');o.value=s.id;o.textContent=s.name;return o;}));}select.value=String(info.screen??'');
  header.querySelector('[data-device]').textContent=`${info.width||320} × ${info.height||240}`;
  header.querySelector('[data-app-theme]').textContent=info.dark?'Dark':'Light';
  for(const name of ['undo','redo'])header.querySelector(`[data-command=${name}]`).disabled=!info[name==='undo'?'canUndo':'canRedo'];
  for(const name of ['design','code'])header.querySelector(`[data-command=${name}]`).setAttribute('aria-pressed',String((info.view?.mode||'design')===name));
  const running=!!info.view?.running;header.querySelector('[data-run]').innerHTML=glyph(running?'M6 6h12v12H6Z':'m8 5 11 7-11 7Z')+(running?' Stop':' Run');header.querySelector('[data-run]').setAttribute('aria-pressed',String(running));
  if(!loading&&seenRevision!==null&&info.revision!==seenRevision){seenRevision=info.revision;mark();}
 }catch(error){showMessage(error);}}
 const controlTimer=window.setInterval(()=>{if(active&&!document.hidden)syncControls();},400);
 window.addEventListener('pagehide',()=>window.clearInterval(controlTimer),{once:true});
 document.querySelector('.statusbar').before(root);
 const sash=document.createElement('div');sash.className='lvgl-sidebar-sash';sash.setAttribute('aria-label','Display sidebar width');sash.setAttribute('aria-controls','display-lvgl-editor');root.querySelector('.lvgl-frame-wrap').append(sash);bindSidebarResize(sash);
 let project=null,active=false,base=null,bundle=null,changed=false,frame=null,opening=null,ready=false,loading=false,epoch=0,saving=Promise.resolve(),generating=false,seenRevision=null;
 const status=root.querySelector('.lvgl-save-state'),notice=root.querySelector('.lvgl-notice');
 function showMessage(error){notice.textContent=error?.message||String(error||'');}
 function state(){status.textContent=!project?'Open a project to start':changed?'Unsaved changes':'Saved in project';header.querySelectorAll('button,select').forEach(b=>b.disabled=!project||!ready||loading||generating);if(ready)syncControls();}
 function mark(){changed=true;state();onChange();}
 function request(op,payload={}){if(!ready||!frame?.contentWindow?.pinwayRequest)throw Error('The display editor is still loading.');return frame.contentWindow.pinwayRequest({op,...payload});}
 function wake(){if(!frame||root.hidden)return;frame.style.width='calc(100% - 1px)';requestAnimationFrame(()=>{if(frame){frame.style.width='100%';frame.contentWindow?.dispatchEvent(new frame.contentWindow.Event('resize'));}});}
 function appearance(){if(!ready)return;const css=getComputedStyle(document.documentElement),colors={dark:document.documentElement.dataset.theme!=='light',sidebarWidth:sidebarWidth(),grid:options.preferences?.().grid!==false};for(const key of ['bg','surface','raised','inset','hover','border','text','sub','accent']){const probe=document.createElement('span');probe.style.color=css.getPropertyValue(key==='accent'?'--selected-text':'--'+key).trim();document.body.append(probe);const color=getComputedStyle(probe).color,rgb=color.match(/[\d.]+/g),factor=color.startsWith('color(')?255:1;probe.remove();if(rgb?.length>=3)colors[key]='#'+rgb.slice(0,3).map(v=>Math.max(0,Math.min(255,Math.round(Number(v)*factor))).toString(16).padStart(2,'0')).join('');}request('theme',colors);}
 new MutationObserver(()=>{try{appearance();}catch(e){showMessage(e);}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-palette','data-accent','style']});
 async function ensure(){
  if(ready)return;if(opening)return opening;if(!project)return;
  const ticket=epoch;loading=true;state();const currentFrame=document.createElement('iframe');frame=currentFrame;frame.title='Pinway Display visual editor';frame.src=new URL('lv-studio/index.html',document.baseURI).href;frame.setAttribute('allow','clipboard-read; clipboard-write');root.querySelector('.lvgl-frame-wrap').append(frame);
  opening=new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(Error('The display editor did not start. Reopen Display to retry.')),45000);
   const finish=error=>{clearTimeout(timer);window.removeEventListener('message',receive);if(error)reject(error);else resolve();};
   const receive=event=>{if(event.source!==currentFrame.contentWindow||event.data?.channel!=='pinway-lvgl')return;if(event.data.event==='ready'){finish();}else if(event.data.event==='error')finish(Error(event.data.message));};window.addEventListener('message',receive);
  }).then(()=>{if(ticket!==epoch)throw Error('Active project changed.');ready=true;appearance();request('load',bundle?.data?{data:bundle.data}:{});applyEditorPreferences();seenRevision=request('state').revision;root.querySelector('.lvgl-loading').hidden=true;loading=false;state();wake();}).catch(error=>{if(ticket===epoch){loading=false;ready=false;opening=null;frame?.remove();frame=null;showMessage(error);state();}throw error;});return opening;
 }
 window.addEventListener('message',event=>{
  if(event.source!==frame?.contentWindow||event.data?.channel!=='pinway-lvgl'||!ready||loading)return;
  if(event.data.event==='error')showMessage(event.data.message);
  if(event.data.event==='changed'){const revision=request('state').revision;if(revision!==seenRevision){seenRevision=revision;mark();}}
  if(event.data.event==='save')queueMicrotask(()=>void onSave().catch(showMessage));
  if(event.data.event==='generate')queueMicrotask(()=>void generate().catch(showMessage));
 });
 function visible(){root.hidden=!active;header.hidden=!active;onVisibility(active);if(active&&ready)wake();if(active&&project){const ticket=epoch;void ensure().catch(error=>{if(ticket===epoch)showMessage(error);});}}
 header.querySelector('[data-generate]').onclick=()=>void generate().catch(showMessage);
 async function save(){const owner=project;if(!owner)return;if(!changed&&!ready)return;const ticket=epoch;if(active&&ready)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(owner!==project||ticket!==epoch)throw Error('Active project changed.');
  const snap=ready?request('snapshot'):bundle;const next={format:'pinway.lvstudio/1',engine:'lvgl',data:snap?.data||'',name:snap?.name||'display.lvstudio'};
  const revision=snap?.revision;
  const pending=saving.catch(()=>{}).then(async()=>{if(owner!==project||ticket!==epoch)throw Error('Active project changed.');if(JSON.stringify(base)!==JSON.stringify(next))await call('displayLvgl',{op:'save',root:owner.root,document:next,base});if(owner===project){base=next;bundle=next;changed=ready?request('state').revision!==revision:false;if(ready&&!changed)request('ack',{revision});state();}});saving=pending;return pending;
 }
 async function generate(){if(generating||!project)return;const owner=project;await ensure();if(owner!==project)throw Error('Active project changed.');generating=true;state();showMessage('');
  try{await onSave();if(owner!==project)throw Error('Active project changed.');const output=request('generate');const result=await call('displayLvgl',{op:'generate',root:owner.root,...output});if(owner!==project)throw Error('Active project changed.');if(!result.ok)throw Error('Generation stopped to preserve your edits: '+result.conflicts.join(', '));showMessage(output.warnings?.length?output.warnings.join('\n'):'LVGL code generated in src/pinway_lvgl.');onChange();await options.onLvglGenerated?.(result);}finally{generating=false;state();}
 }
 return {get active(){return active;},get engine(){return 'lvgl';},get dirty(){return changed;},save,
  async automation(op,args={}){
   if(op==='catalog'){
    const section=args.section||'widgets',aliases={styles:'style_properties'},data=lvglCatalog[aliases[section]||section];
    if(!data)throw Error('Unknown LVGL catalog section.');
    const query=String(args.query||'').toLowerCase();
    if(Array.isArray(data)){const matches=data.filter(e=>JSON.stringify(e).toLowerCase().includes(query));return {total:matches.length,items:matches.slice(0,50)};}
    return Object.fromEntries(Object.entries(data).filter(([key])=>key.toLowerCase().includes(query)));
   }
   const owner=project;await ensure();if(!owner||owner!==project)throw Error('Active project changed.');
   if(op==='generate'){await generate();return {generated:true,directory:'src/pinway_lvgl'};}
   const snap=request('snapshot'),document=await call('displayLvgl',{op:'document',root:owner.root,data:snap.data});
   if(owner!==project)throw Error('Active project changed.');
   if(op==='get')return {document,base:await version(document)};
   if(op!=='replace')throw Error('Unknown Display operation.');
   await checkBase(document,args.base);
   const packed=await call('displayLvgl',{op:'document',root:owner.root,data:snap.data,document:args.document});
   if(owner!==project||request('state').revision!==snap.revision)throw Error('Display changed. Read again before replacing.');
   // LV Studio parses and validates before replacing the live project.
   request('load',packed);seenRevision=request('state').revision;mark();wake();
   const current=await call('displayLvgl',{op:'document',root:owner.root,data:request('snapshot').data});
   return {document:current,base:await version(current)};
  },
  async setProject(value){const ticket=++epoch;ready=false;loading=false;opening=null;frame?.remove();frame=null;project=value;base=null;bundle=null;changed=false;showMessage('');root.querySelector('.lvgl-loading').hidden=false;if(ticket!==epoch)return;if(value){const owner=value,disk=await call('displayLvgl',{op:'load',root:value.root});if(owner!==project)return;base=disk;bundle=disk;}state();visible();},
  activate(value){active=value;visible();},
  async openSettings(action){await ensure();request('command',{action});},
  async prepareBuild(){await save();return null;},
  refreshCode:async()=>{},showMessage,
  discardChanges(){changed=false;state();},
  shortcut(action){if(!active)return false;if(action==='save'){void onSave().catch(showMessage);return true;}if(action.startsWith('display:')){const command=action.slice(8);if(command==='generate')void generate().catch(showMessage);else {try{request('command',{action:command});}catch(error){showMessage(error);}}return true;}return false;}
 };
}
