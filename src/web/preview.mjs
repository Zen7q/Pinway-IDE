import {fonts} from './model.mjs';
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
// The same DOM renderer will also be bundled into the offline panel resources.
// All callbacks are supplied by the caller, so editor preview has no transport.
export function renderPanel(container,doc,{pageId,values={},interactive=false,select=()=>{},event=()=>{},navigate=()=>{}}={}){
 const page=doc.pages.find(p=>p.id===pageId)||doc.pages[0],t=doc.theme;
 container.replaceChildren();container.className='pw-panel';
 Object.assign(container.style,{background:t.background,color:t.text,fontFamily:fonts[t.font],gap:t.spacing+'px',padding:t.spacing+'px',width:t.width+'px',minWidth:t.width+'px',maxWidth:t.width+'px',borderRadius:t.radius+'px'});
 for(const e of page.blocks){
  const wrap=node('div');wrap.className='pw-block';wrap.dataset.component=e.id;
  Object.assign(wrap.style,{background:t.surface,borderRadius:t.radius+'px',padding:t.spacing+'px',flexDirection:e.layout,flexGrow:String(e.span)});
  const value=values[e.binding]??(e.kind==='toggle'?false:e.min),label=node('label',e.text);wrap.append(label);
  let control;
  if(e.kind==='image'){control=node('img');if(e.image)control.src=e.image;control.alt=e.text;}
  if(e.kind==='button'){control=node('button',e.text);label.remove();control.onpointerdown=ev=>{if(!interactive)return;control.setPointerCapture(ev.pointerId);event(e,'press',true);const timer=setTimeout(()=>event(e,'hold',true),e.holdMs);const release=()=>{clearTimeout(timer);event(e,'release',false);control.onlostpointercapture=null;};control.onlostpointercapture=release;};control.onpointerup=()=>{if(interactive&&e.target)navigate(e.target);};control.onclick=ev=>{if(interactive&&ev.detail===0){event(e,'press',true);event(e,'release',false);if(e.target)navigate(e.target);}};}
  if(['toggle','slider','input','select'].includes(e.kind)){
   control=node(e.kind==='select'?'select':'input');if(e.kind==='select')for(const option of e.options){const o=node('option',option);o.value=option;control.append(o);}
   else control.type={toggle:'checkbox',slider:'range',input:'text'}[e.kind];
   if(e.kind==='toggle')control.checked=Boolean(value);else control.value=value;
   if(e.kind==='slider'){control.min=e.min;control.max=e.max;control.step=e.step;}
   control.disabled=!interactive;control.oninput=()=>event(e,'change',e.kind==='toggle'?control.checked:e.kind==='slider'?Number(control.value):control.value);
  }
  if(e.kind==='value')control=node('output',String(value));
  if(e.kind==='chart'){
   control=node('div');control.className='pw-chart';control.setAttribute('role','img');control.setAttribute('aria-label',e.text);
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 300 140');
   for(const series of e.series){const history=values[series.binding];if(!Array.isArray(history))continue;const line=document.createElementNS(svg.namespaceURI,'polyline');line.setAttribute('points',history.slice(-120).map((v,i,a)=>`${i*300/Math.max(1,a.length-1)},${140-Math.max(0,Math.min(1,(v-e.min)/(e.max-e.min)))*140}`).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke',/^#[a-f\d]{6}$/i.test(series.color)?series.color:t.accent);svg.append(line);control.append(node('small',series.label||series.binding));}
   control.prepend(svg);
  }
  if(e.kind==='joystick'){
   control=node('div','⊕');control.className='pw-joystick';control.tabIndex=interactive?0:-1;control.setAttribute('role','application');control.setAttribute('aria-label',e.text);let pointer=null;
   const move=ev=>{if(pointer!==ev.pointerId)return;const r=control.getBoundingClientRect(),unit=n=>Math.max(-1,Math.min(1,n)),convert=n=>n<0?e.neutral+n*(e.neutral-e.min):e.neutral+n*(e.max-e.neutral);event(e,'change',{x:convert(unit((ev.clientX-r.left)/r.width*2-1)),y:convert(unit(1-(ev.clientY-r.top)/r.height*2))});};
   control.onpointerdown=ev=>{if(!interactive||pointer!==null)return;ev.preventDefault();pointer=ev.pointerId;control.setPointerCapture(pointer);move(ev);};control.onpointermove=move;control.onlostpointercapture=()=>{if(pointer===null)return;pointer=null;event(e,'change',{x:e.neutral,y:e.neutral});event(e,'release',false);};
  }
  if(control){control.style.accentColor=t.accent;if(control.tagName==='BUTTON')control.style.background=t.accent;wrap.append(control);}
  if(!interactive){wrap.tabIndex=0;wrap.onclick=()=>select(e.id);wrap.onkeydown=ev=>{if(ev.key==='Enter')select(e.id);};}
  container.append(wrap);
 }
 if(!page.blocks.length)container.append(node('p','Додай перший компонент із лівої панелі.'));
 if(doc.navigation){const nav=node('nav');for(const p of doc.pages){const b=node('button',p.name);b.disabled=!interactive;b.setAttribute('aria-current',String(p.id===page.id));b.onclick=()=>navigate(p.id);nav.append(b);}container.append(nav);}
 return page.id;
}
