// LV Studio owns editing/rendering; Pinway owns project persistence and generated files.
import {bindSidebarResize,sidebarWidth} from '../workspace-panels.js';
export function mountLvglDisplay(options, classic) {
 const {call,onChange,onSave,onVisibility}=options;
 const root=document.createElement('main');root.id='display-lvgl-editor';root.hidden=true;
 root.innerHTML='<header class="lvgl-shell-toolbar"><div><strong>Display</strong><span class="lvgl-engine">LVGL</span></div><span class="lvgl-save-state" role="status">Open a project to start</span><button type="button" data-classic>Classic editor</button><button type="button" data-save>Save project</button><button type="button" class="lvgl-generate" data-generate>Generate code</button></header><section class="lvgl-frame-wrap"><div class="lvgl-loading" role="status">Opening the display editor…</div></section><p class="lvgl-notice" role="status"></p>';
 document.querySelector('.statusbar').before(root);
 const sash=document.createElement('div');sash.className='lvgl-sidebar-sash';sash.setAttribute('aria-label','Display sidebar width');sash.setAttribute('aria-controls','display-lvgl-editor');root.querySelector('.lvgl-frame-wrap').append(sash);bindSidebarResize(sash);
 const classicRoot=document.querySelector('#display-editor'),switcher=document.createElement('button');switcher.type='button';switcher.textContent='LVGL editor';switcher.className='dp-wide';switcher.onclick=()=>void switchEngine('lvgl').catch(showMessage);classicRoot.querySelector('.dp-left header').after(switcher);
 let project=null,active=false,engine='lvgl',base=null,bundle=null,changed=false,frame=null,opening=null,ready=false,loading=false,epoch=0,saving=Promise.resolve(),generating=false,seenRevision=null;
 const status=root.querySelector('.lvgl-save-state'),notice=root.querySelector('.lvgl-notice');
 function showMessage(error){notice.textContent=error?.message||String(error||'');}
 function state(){status.textContent=!project?'Open a project to start':changed?'Unsaved changes':'Saved in project';root.querySelectorAll('[data-save],[data-generate]').forEach(b=>b.disabled=!project||!ready||loading||generating);}
 function mark(){changed=true;state();onChange();}
 function request(op,payload={}){if(!ready||!frame?.contentWindow?.pinwayRequest)throw Error('The display editor is still loading.');return frame.contentWindow.pinwayRequest({op,...payload});}
 function wake(){if(!frame||root.hidden)return;frame.style.width='calc(100% - 1px)';requestAnimationFrame(()=>{if(frame){frame.style.width='100%';frame.contentWindow?.dispatchEvent(new frame.contentWindow.Event('resize'));}});}
 function appearance(){if(!ready)return;const css=getComputedStyle(document.documentElement),colors={dark:document.documentElement.dataset.theme!=='light',sidebarWidth:sidebarWidth()};for(const key of ['bg','surface','raised','inset','hover','border','text','sub','accent']){const probe=document.createElement('span');probe.style.color=css.getPropertyValue(key==='accent'?'--selected-text':'--'+key).trim();document.body.append(probe);const color=getComputedStyle(probe).color,rgb=color.match(/[\d.]+/g),factor=color.startsWith('color(')?255:1;probe.remove();if(rgb?.length>=3)colors[key]='#'+rgb.slice(0,3).map(v=>Math.max(0,Math.min(255,Math.round(Number(v)*factor))).toString(16).padStart(2,'0')).join('');}request('theme',colors);}
 new MutationObserver(()=>{try{appearance();}catch(e){showMessage(e);}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-palette','data-accent','style']});
 async function ensure(){
  if(ready)return;if(opening)return opening;if(!project)return;
  const ticket=epoch;loading=true;state();const currentFrame=document.createElement('iframe');frame=currentFrame;frame.title='Pinway Display visual editor';frame.src=new URL('lv-studio/index.html',document.baseURI).href;frame.setAttribute('allow','clipboard-read; clipboard-write');root.querySelector('.lvgl-frame-wrap').append(frame);
  opening=new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(Error('The display editor did not start. Reopen Display to retry.')),45000);
   const finish=error=>{clearTimeout(timer);window.removeEventListener('message',receive);if(error)reject(error);else resolve();};
   const receive=event=>{if(event.source!==currentFrame.contentWindow||event.data?.channel!=='pinway-lvgl')return;if(event.data.event==='ready'){finish();}else if(event.data.event==='error')finish(Error(event.data.message));};window.addEventListener('message',receive);
  }).then(()=>{if(ticket!==epoch)throw Error('Active project changed.');ready=true;appearance();request('load',bundle?.data?{data:bundle.data}:{});seenRevision=request('state').revision;root.querySelector('.lvgl-loading').hidden=true;loading=false;state();wake();}).catch(error=>{if(ticket===epoch){loading=false;ready=false;opening=null;frame?.remove();frame=null;showMessage(error);state();}throw error;});return opening;
 }
 window.addEventListener('message',event=>{
  if(event.source!==frame?.contentWindow||event.data?.channel!=='pinway-lvgl'||!ready||loading)return;
  if(event.data.event==='error')showMessage(event.data.message);
  if(event.data.event==='changed'){const revision=request('state').revision;if(revision!==seenRevision){seenRevision=revision;mark();}}
  if(event.data.event==='save')queueMicrotask(()=>void onSave().catch(showMessage));
  if(event.data.event==='generate')queueMicrotask(()=>void generate().catch(showMessage));
 });
 function visible(){classic.activate(active&&engine==='classic');root.hidden=!active||engine!=='lvgl';onVisibility(active);if(active&&ready)wake();if(active&&engine==='lvgl'&&project){const ticket=epoch;void ensure().catch(error=>{if(ticket===epoch)showMessage(error);});}}
 async function switchEngine(next){engine=next;mark();visible();}
 root.querySelector('[data-classic]').onclick=()=>void switchEngine('classic');
 root.querySelector('[data-save]').onclick=()=>void onSave().catch(showMessage);
 root.querySelector('[data-generate]').onclick=()=>void generate().catch(showMessage);
 async function save(){const owner=project;if(!owner)return;await classic.save();if(!changed&&!ready)return;const ticket=epoch;if(active&&engine==='lvgl'&&ready)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(owner!==project||ticket!==epoch)throw Error('Active project changed.');
  const snap=ready?request('snapshot'):bundle;const next={format:'pinway.lvstudio/1',engine,data:snap?.data||'',name:snap?.name||'display.lvstudio'};
  const revision=snap?.revision;
  const pending=saving.catch(()=>{}).then(async()=>{if(owner!==project||ticket!==epoch)throw Error('Active project changed.');if(JSON.stringify(base)!==JSON.stringify(next))await call('displayLvgl',{op:'save',root:owner.root,document:next,base});if(owner===project){base=next;bundle=next;changed=ready?request('state').revision!==revision:false;if(ready&&!changed)request('ack',{revision});state();}});saving=pending;return pending;
 }
 async function generate(){if(generating||!project)return;const owner=project;await ensure();if(owner!==project)throw Error('Active project changed.');generating=true;state();showMessage('');
  try{await onSave();if(owner!==project)throw Error('Active project changed.');const output=request('generate');const result=await call('displayLvgl',{op:'generate',root:owner.root,...output});if(owner!==project)throw Error('Active project changed.');if(!result.ok)throw Error('Generation stopped to preserve your edits: '+result.conflicts.join(', '));showMessage(output.warnings?.length?output.warnings.join('\n'):'LVGL code generated in src/pinway_lvgl.');onChange();await options.onLvglGenerated?.(result);}finally{generating=false;state();}
 }
 return {get active(){return active;},get engine(){return engine;},get dirty(){return changed||classic.dirty;},save,
  async setProject(value){const ticket=++epoch;ready=false;loading=false;opening=null;frame?.remove();frame=null;project=value;base=null;bundle=null;changed=false;showMessage('');root.querySelector('.lvgl-loading').hidden=false;await classic.setProject(value);if(ticket!==epoch)return;if(value){const owner=value,disk=await call('displayLvgl',{op:'load',root:value.root});if(owner!==project)return;base=disk;bundle=disk;const old=await call('display',{op:'load',root:value.root});if(ticket!==epoch)return;engine=disk?.engine||(old?'classic':'lvgl');}state();visible();},
  activate(value){active=value;visible();},
  async prepareBuild(){if(engine==='classic')return classic.prepareBuild();await save();return null;},
  refreshCode:()=>classic.refreshCode(),showMessage,showGenerationConflicts:conflicts=>classic.showGenerationConflicts(conflicts),
  discardChanges(){classic.discardChanges();changed=false;state();},
  shortcut(action){if(!active)return false;if(engine==='classic')return classic.shortcut(action);if(action==='save'){void onSave().catch(showMessage);return true;}if(action.startsWith('display:')){const command=action.slice(8);if(command==='generate')void generate().catch(showMessage);else {try{request('command',{action:command});}catch(error){showMessage(error);}}return true;}return false;}
 };
}
