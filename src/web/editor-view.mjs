import {translate} from '../i18n.mjs';
const t=text=>translate(text,document.documentElement.lang);
// Editor chrome only. The generated panel retains its responsive browser layout.
const paths={undo:'m8 4-5 5 5 5M3 9h10a6 6 0 0 1 6 6',redo:'m16 4 5 5-5 5M21 9H11a6 6 0 0 0-6 6',minus:'M5 12h14',plus:'M12 5v14M5 12h14',fit:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',grid:'M3 3h18v18H3ZM3 9h18M3 15h18M9 3v18M15 3v18',export:'M12 16V3m-5 5 5-5 5 5M4 14v7h16v-7',monitor:'M3 4h18v13H3ZM8 21h8m-4-4v4'};
export function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d',paths[name]);svg.append(path);return svg;}
export function phoneCanvas(frame,panel,stage,onScale=()=>{}){
 const caption=document.createElement('div'),size=document.createElement('div'),body=document.createElement('div'),screen=document.createElement('div'),meta=document.createElement('div');
 caption.className='pw-canvas-caption';caption.setAttribute('translate','no');meta.setAttribute('translate','no');size.className='pw-device-size';body.className='pw-device-body';screen.className='pw-device-screen';meta.className='pw-canvas-meta';body.append(screen);size.append(body);
 let settings=null;
 const layout=()=>{if(!settings||!size.isConnected)return;const {width,wide,zoom}=settings,w=wide?960:width+24,h=wide?600:Math.round(width*1.8)+48;
  const fit=Math.min(1,Math.max(.2,(stage.clientWidth-40)/w),Math.max(.2,(stage.clientHeight-90)/h)),scale=zoom??fit;
  const changed=Number(size.dataset.scale)!==scale;size.style.width=w*scale+'px';size.style.height=h*scale+'px';body.style.width=w+'px';body.style.height=h+'px';body.style.transform=`scale(${scale})`;body.style.setProperty('--pw-editor-panel-width',width+'px');size.dataset.scale=String(scale);if(changed)onScale();
 };
 new ResizeObserver(layout).observe(stage);
 return {show(doc,page,mode,wide,zoom){settings={width:doc.theme.width,wide,zoom};frame.replaceChildren(caption,size,meta);screen.append(panel);body.classList.toggle('pw-desktop-body',wide);caption.textContent=t(mode==='preview'?'ПРЕВ’Ю':'РЕДАГУВАННЯ')+' / '+page.name;meta.textContent=wide?t('Широкий екран · та сама мобільна панель'):`${doc.theme.width} px · ${t(mode==='edit'?'Клік — вибрати · права кнопка — дії':'Локальна симуляція')}`;layout();},hide(){settings=null;},get scale(){return Number(size.dataset.scale)||1;}};
}
export function componentMenu(root,point,actions,onClose=()=>{},label='Дії з компонентом'){
 const menu=document.createElement('div');menu.className='pw-context-menu';menu.role='menu';menu.setAttribute('aria-label',label);
 let closed=false;const close=()=>{if(closed)return;closed=true;menu.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('scroll',close,true);onClose();};
 const outside=e=>{if(!menu.contains(e.target))close();};
 for(const {label,run,disabled=false,danger=false}of actions){const b=document.createElement('button');b.type='button';b.role='menuitem';b.textContent=label;b.disabled=disabled;if(danger)b.className='pw-danger';b.onclick=()=>{close();run();};menu.append(b);}
 root.append(menu);const r=root.getBoundingClientRect(),scale=r.width/root.clientWidth||1;
 menu.style.left=Math.max(8,Math.min(root.clientWidth-menu.offsetWidth-8,(point.x-r.left)/scale))+'px';menu.style.top=Math.max(8,Math.min(root.clientHeight-menu.offsetHeight-8,(point.y-r.top)/scale))+'px';
 menu.onkeydown=e=>{const items=[...menu.querySelectorAll('button:not(:disabled)')],i=items.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();close();return;}const next=e.key==='ArrowDown'?(i+1)%items.length:e.key==='ArrowUp'?(i+items.length-1)%items.length:e.key==='Home'?0:e.key==='End'?items.length-1:-1;if(next>=0){e.preventDefault();items[next].focus();}};
 document.addEventListener('pointerdown',outside,true);document.addEventListener('scroll',close,true);menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});return close;
}
