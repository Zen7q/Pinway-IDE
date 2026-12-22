import {fonts,navigationKinds} from './model.mjs';
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
// The same DOM renderer will also be bundled into the offline panel resources.
// All callbacks are supplied by the caller, so editor preview has no transport.
export function renderPanel(container,doc,{pageId,values={},history={},interactive=false,selected='',emptyMessage='Додай перший компонент із лівої панелі.',componentLabel=name=>name+' · елемент',contextMenu=()=>{},select=()=>{},event=()=>{},navigate=()=>{}}={}){
 const updates=[],timers=new Set(),cleanup=[];
 const page=doc.pages.find(p=>p.id===pageId)||doc.pages[0],t=doc.theme;
 container.replaceChildren();container.className='pw-panel';
 Object.assign(container.style,{background:t.background,color:t.text,fontFamily:fonts[t.font],gap:t.spacing+'px',padding:t.spacing+'px',width:t.width+'px',minWidth:t.width+'px',maxWidth:t.width+'px',borderRadius:t.radius+'px'});
 const groups=new Map();for(const group of page.groups||[]){const el=node('section');el.className='pw-group';el.setAttribute('aria-label',group.name);el.style.flexDirection=group.layout;el.style.gap=t.spacing+'px';groups.set(group.id,el);container.append(el);}
 for(const e of page.blocks){
  const schedule=fn=>{let last=0;updates.push((v,h)=>{const now=Date.now();if(now-last<(e.updateMs||doc.updateMs))return;last=now;fn(v,h);});};
  const wrap=node('div');wrap.className='pw-block';wrap.dataset.component=e.id;
  Object.assign(wrap.style,{background:t.surface,borderRadius:t.radius+'px',padding:t.spacing+'px',flexDirection:e.layout,flexGrow:(page.groups||[]).some(g=>g.id===e.group&&g.layout==='row')?String(e.span):'0'});
  const value=values[e.binding||'@component/'+e.id]??(e.kind==='toggle'?false:e.kind==='select'?e.options[0]??'':e.kind==='input'&&e.valueType!=='number'?'':e.min),label=node('label',e.text);wrap.append(label);
  if(e.kind==='text'&&e.binding){label.textContent=String(value);schedule(v=>{label.textContent=String(v[e.binding]??value);});}
  let control;
  if(e.kind==='image'){control=node('img');if(e.image)control.src=e.image;control.alt=e.text;}
  if(e.kind==='button'){control=node('button',e.text);label.remove();let held=false,timer;const release=()=>{if(!held)return;held=false;clearTimeout(timer);timers.delete(timer);event(e,'release',false);};const press=()=>{if(!interactive||held)return;held=true;event(e,'press',true);timer=setTimeout(()=>event(e,'hold',true),e.holdMs);timers.add(timer);};const navigatePage=()=>{if(interactive&&e.target)navigate(e.target);};control.onpointerdown=ev=>{if(!interactive||held)return;control.setPointerCapture(ev.pointerId);press();control.onlostpointercapture=release;};control.onpointerup=()=>{release();navigatePage();};control.onkeydown=ev=>{if([' ','Enter'].includes(ev.key)){ev.preventDefault();if(!ev.repeat)press();}};control.onkeyup=ev=>{if([' ','Enter'].includes(ev.key)){ev.preventDefault();release();navigatePage();}};control.onblur=release;control.onclick=ev=>{if(interactive&&ev.detail===0){press();release();navigatePage();}};cleanup.push(()=>{release();control.onlostpointercapture=null;});}
  if(['toggle','slider','input','select'].includes(e.kind)){
   control=node(e.kind==='select'?'select':'input');if(e.kind==='select')for(const option of e.options){const o=node('option',option);o.value=option;control.append(o);}
   else control.type={toggle:'checkbox',slider:'range',input:e.valueType==='number'?'number':'text'}[e.kind];
   if(e.kind==='toggle')control.checked=Boolean(value);else control.value=value;
   if(e.kind==='slider'){control.min=e.min;control.max=e.max;control.step=e.step;}
   control.disabled=!interactive;const change=()=>{if(e.valueType==='number'&&(!control.value.trim()||!Number.isFinite(Number(control.value))))return;event(e,'change',e.kind==='toggle'?control.checked:e.kind==='slider'||e.valueType==='number'?Number(control.value):control.value);};if(e.kind==='input'||e.kind==='select')control.onchange=change;else control.oninput=change;
   schedule(v=>{if(!e.binding||control.matches(':active')||e.kind==='input'&&document.activeElement===control)return;if(e.kind==='toggle')control.checked=Boolean(v[e.binding]??value);else control.value=v[e.binding]??value;});
  }
  if(e.kind==='value'){control=node('output',String(value));schedule(v=>{control.textContent=String(v[e.binding]??value);});}
  if(e.kind==='chart'){
   control=node('div');control.className='pw-chart';control.setAttribute('role','img');control.setAttribute('aria-label',e.text);
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 300 140');
   for(const series of e.series){const line=document.createElementNS(svg.namespaceURI,'path');const update=(_,h)=>{const samples=(h[series.binding]||[]).slice(-(e.history||120));let connected=false;line.setAttribute('d',samples.map((v,i)=>{if(typeof v!=='number'||!Number.isFinite(v)){connected=false;return '';}const point=`${connected?'L':'M'}${i*300/Math.max(1,samples.length-1)},${140-Math.max(0,Math.min(1,(v-e.min)/(e.max-e.min)))*140}`;connected=true;return point;}).join(' '));};update(values,history);schedule(update);line.setAttribute('fill','none');line.setAttribute('stroke',/^#[a-f\d]{6}$/i.test(series.color)?series.color:t.accent);svg.append(line);const legend=node('small',series.label||series.binding);legend.style.color=series.color||t.accent;control.append(legend);}
   control.append(node('small',`${e.min} … ${e.max} · останні ${e.history||120} вимірювань`));
   control.prepend(svg);
  }
  if(e.kind==='joystick'){
   control=node('div','⊕');control.className='pw-joystick';control.tabIndex=interactive?0:-1;control.setAttribute('role','application');control.setAttribute('aria-label',e.text);let pointer=null;
   const move=ev=>{if(pointer!==ev.pointerId)return;const r=control.getBoundingClientRect(),unit=n=>Math.max(-1,Math.min(1,n)),convert=n=>Math.max(e.min,Math.min(e.max,e.min+Math.round(((n<0?e.neutral+n*(e.neutral-e.min):e.neutral+n*(e.max-e.neutral))-e.min)/e.step)*e.step));event(e,'change',{x:convert(unit((ev.clientX-r.left)/r.width*2-1)),y:convert(unit(1-(ev.clientY-r.top)/r.height*2))});};
   control.onpointerdown=ev=>{if(!interactive||pointer!==null)return;ev.preventDefault();pointer=ev.pointerId;control.setPointerCapture(pointer);move(ev);};control.onpointermove=move;control.onlostpointercapture=()=>{if(pointer===null)return;pointer=null;event(e,'change',{x:e.neutral,y:e.neutral});event(e,'release',false);};
   const keys=new Set(),arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];const keyMove=()=>event(e,'change',{x:keys.has('ArrowLeft')?e.min:keys.has('ArrowRight')?e.max:e.neutral,y:keys.has('ArrowDown')?e.min:keys.has('ArrowUp')?e.max:e.neutral});
   control.onkeydown=ev=>{if(interactive&&arrows.includes(ev.key)){ev.preventDefault();keys.add(ev.key);keyMove();}};control.onkeyup=ev=>{if(arrows.includes(ev.key)){ev.preventDefault();keys.delete(ev.key);keyMove();if(!keys.size)event(e,'release',false);}};control.onblur=()=>{if(keys.size){keys.clear();keyMove();event(e,'release',false);}};
   cleanup.push(()=>{if(pointer!==null||keys.size){pointer=null;keys.clear();event(e,'release',false);}control.onlostpointercapture=null;});
  }
  if(control){control.setAttribute('aria-label',e.text||e.name);if(control.tagName==='BUTTON')control.disabled=!interactive;if(e.kind==='joystick')control.setAttribute('aria-disabled',String(!interactive));control.style.accentColor=t.accent;if(control.tagName==='BUTTON'){control.style.background=t.accent;const rgb=t.accent.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));control.style.color=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>140?'#101419':'#ffffff';}wrap.append(control);}
  if(interactive&&e.kind!=='button'&&e.target&&navigationKinds.includes(e.kind)){wrap.tabIndex=0;wrap.setAttribute('role','link');wrap.setAttribute('aria-label',e.text||e.name);wrap.onclick=()=>navigate(e.target);wrap.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();navigate(e.target);}};}
  if(!interactive){wrap.classList.add('pw-editable');if(selected===e.id)wrap.classList.add('pw-component-selected');wrap.tabIndex=0;wrap.setAttribute('aria-label',componentLabel(e.name));wrap.onclick=ev=>{ev.stopPropagation();select(e.id);};wrap.oncontextmenu=ev=>{ev.preventDefault();ev.stopPropagation();contextMenu(e.id,{x:ev.clientX,y:ev.clientY});};wrap.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();select(e.id);}if(ev.key==='ContextMenu'||ev.shiftKey&&ev.key==='F10'){ev.preventDefault();const r=wrap.getBoundingClientRect();contextMenu(e.id,{x:r.left+20,y:r.top+20});}};}
  (groups.get(e.group)||container).append(wrap);
 }
 if(!page.blocks.length)container.append(node('p',emptyMessage));
 if(doc.navigation){const nav=node('nav');for(const p of doc.pages){const b=node('button',p.name);b.disabled=!interactive;b.setAttribute('aria-current',String(p.id===page.id));b.onclick=()=>navigate(p.id);nav.append(b);}container.append(nav);}
 return {pageId:page.id,update(v,h={}){updates.forEach(fn=>fn(v,h));},dispose(){for(const timer of timers)clearTimeout(timer);cleanup.forEach(fn=>fn());}};
}
