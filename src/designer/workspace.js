import {checkBase,version} from '../automation-version.mjs';
import {ledStarter} from './starter.mjs';
import {boardPlacementAngle,boardPreviewGeometry} from './board-presentation.mjs';
import {circuitSvg,circuitPng} from './export-image';
import {catalogSections,catalogItems,catalogTitle,catalogVisible,compareCatalogItems} from './catalog.mjs';
import {choosePhotoSource} from './photo-ai';
import {photoDefinition,editPhotoBoard} from './photo-boards';
import {createCameraRenderer} from './camera.mjs';
import {freeWireRoute,nearestWireSegment} from './routing.mjs';
import {bindSidebarResize,panelHeading} from '../workspace-panels';
import { component, contactTargets, artwork, artworkSource, boardCredits, xml, tag } from './graphics';
const MODES=['breadboard','schematic','pcb'];
const clone=value=>structuredClone(value);
const key=ref=>ref.part+'/'+ref.pin;
const snap=n=>Math.round(n/10)*10;
const free=n=>Math.max(-20000,Math.min(20000,n));
const bounded=n=>Math.max(-20000,Math.min(20000,snap(n)));
const fresh=()=>({format:'pinway.design/1',board:{x:600,y:400},parts:[],links:[],routing:{},customBoards:[]});
const paths={layers:'M2 5 8 2l6 3-6 3ZM2 8l6 3 6-3M2 11l6 3 6-3',cursor:'m3 2 10 7-5 1-2 4Z',rotate:'M3 5A6 6 0 1 1 2 10M3 1v4h4',copy:'M6 5h8v9H6ZM3 11H2V2h8v1',trash:'M2 4h12M6 4V2h4v2M4 4l1 10h6l1-10M7 7v4M9 7v4',undo:'M5 3 1 7l4 4M2 7h7a4 4 0 0 1 4 4',redo:'m11 3 4 4-4 4M14 7H7a4 4 0 0 0-4 4',minus:'M3 8h10',left:'m10 3-5 5 5 5',right:'m6 3 5 5-5 5',search:'M10 10l4 4M11 6a5 5 0 1 1-10 0 5 5 0 0 1 10 0',save:'M2 2h10l2 2v10H2ZM5 2v4h6V2M5 14V9h6v5',external:'M9 2h5v5M14 2 7 9M6 3H2v11h11v-4','new-file':'M9 1H3v14h5M9 1v4h4L9 1M12 9v6M9 12h6'};
const icon=name=>paths[name]?`<svg aria-hidden="true" viewBox="0 0 16 16"><path d="${paths[name]}"/></svg>`:`<svg aria-hidden="true" viewBox="0 0 16 16"><use href="#i-${name}"></use></svg>`;
const btn=(action,label,glyph='',extra='')=>`<button type="button" data-action="${action}" title="${label}" aria-label="${label}" ${extra}>${glyph?icon(glyph):xml(label)}</button>`;
export function mountDesigner({call,onVisibility,settings,projectActions}) {
  const root=document.createElement('main');root.id='designer';root.hidden=true;
  root.innerHTML=`<aside class="design-activity" aria-label="Build views">${btn('breadboard','Breadboard','chip','aria-pressed="true"')}${btn('schematic','Schematic','activity','aria-pressed="false"')}${btn('pcb','PCB','layers','aria-pressed="false"')}<span class="design-flex"></span>${btn('settings','Settings','settings')}</aside>
    <aside class="design-parts" aria-label="Component library"><div class="design-heading"><strong>Components</strong>${btn('collapse','Collapse library','left')}</div><label class="design-search">${icon('search')}<input type="search" placeholder="Знайти компонент…" aria-label="Find a component"></label><button type="button" class="design-import-photo" data-action="import-photo">+ Import board photo</button><div class="design-library-filters"><button type="button" data-action="favorite-filter" aria-pressed="false">${icon('star')}<span>Favorites</span><small class="design-favorites-count">0</small></button></div><div class="design-catalog"></div><div class="design-library-note">Перетягни на полотно<br>або натисни, щоб додати.</div></aside>
    <nav aria-label="Project files">${btn('new','New project','new-file')}${btn('open','Open project','folder')}${btn('save','Save project','save')}${btn('export-menu','Export','external','aria-haspopup=menu aria-expanded=false')}</nav>
    <section class="design-editor">
    <div class="design-tools">${btn('expand','Show component library','folder')}<div class="design-toolgroup">${btn('select','Select','cursor','aria-pressed="true"')}${btn('wire','Draw wire','activity','aria-pressed="false"')}<input id="design-wire" type="color" value="#e27c67" aria-label="Wire color"></div><i></i><div class="design-toolgroup">${btn('rotate','Rotate · R','rotate')}${btn('duplicate','Duplicate · ⌘D','copy')}${btn('delete','Delete','trash')}</div><span class="design-flex"></span>${btn('undo','Undo · ⌘Z','undo')}${btn('redo','Redo · ⇧⌘Z','redo')}<i></i>${btn('out','Zoom out','minus')}<button data-action="fit" id="design-zoom" title="Fit circuit">100%</button>${btn('in','Zoom in','plus')}</div>
    <div class="design-viewport" tabindex="0" aria-label="Circuit workspace"><svg id="design-scene" xmlns="http://www.w3.org/2000/svg" aria-label="Circuit drawing"></svg><div class="design-welcome"><div class="design-welcome-symbol">${icon('chip')}</div><span class="design-eyebrow">PINWAY BUILD</span><h1>Створи наступне з’єднання.</h1><p>Поєднуй компоненти.<br>Перетворюй ідеї на схеми.</p><button data-action="starter" class="design-primary">Створити LED-схему ${icon('right')}</button><span class="design-hint">Або додай перший компонент із бібліотеки.</span></div><div class="design-canvas-label">2.54 mm grid</div></div>
    <footer class="design-status"><span id="design-message" role="status">Preparing component library…</span><span id="design-count"></span></footer></section>
    <aside class="design-properties" aria-label="Circuit inspector"><div class="design-heading"><strong>Inspector</strong></div><div id="design-properties"></div><section id="design-board" hidden><h3>Board size</h3><label>Width <span><input type="number" id="design-width" aria-label="PCB width" min="25.4" max="508" step="2.54"> mm</span></label><label>Height <span><input type="number" id="design-height" aria-label="PCB height" min="25.4" max="508" step="2.54"> mm</span></label><p>Single copper layer. Dashed connections still need a route.</p></section><section class="design-outline"><h3>У цій схемі <span id="design-part-count">0</span></h3><div id="design-outline"></div></section></aside>
    `;
  const sidebar=document.createElement('div');sidebar.className='design-sidebar';
  root.prepend(sidebar);sidebar.append(root.querySelector('.design-activity'),root.querySelector('.design-parts'));
  sidebar.prepend(panelHeading('Build',root.querySelector('nav [data-action=save]')));
  root.querySelector('.design-properties .design-heading').innerHTML='<div><span class="workspace-eyebrow">ІНСПЕКТОР</span><h2>Схема</h2></div>';
  root.querySelector('.design-parts .design-heading strong').textContent='КОМПОНЕНТИ';
  const controls=document.createElement('div');controls.id='design-topbar';controls.hidden=true;
  const tools=root.querySelector('.design-tools'),files=root.querySelector('nav');
  tools.classList.add('workspace-toolbar');
  tools.setAttribute('role','toolbar');tools.setAttribute('aria-label','Build tools');
  files.classList.add('design-files');controls.append(files);
  root.querySelector('.design-editor').append(tools);
  document.querySelector('.chrome .zoom-controls').after(controls);
  const sash=document.createElement('div');sash.className='design-sash';sash.role='separator';sash.tabIndex=0;sash.setAttribute('aria-label','Component library width');sash.setAttribute('aria-orientation','vertical');root.querySelector('.design-editor').before(sash);
  bindSidebarResize(sash);
  document.querySelector('.statusbar').before(root);
  const $=id=>root.querySelector('#'+id)||controls.querySelector('#'+id), viewport=root.querySelector('.design-viewport'), scene=$('design-scene');
  let circuit=fresh(), defs=[], photoBoards=[], nets=[], owner=null, selection='', mode='breadboard', tool='select', enabled=false, ready=false,busy=false;
  let savedCircuit=JSON.stringify(circuit);
  let history=[],future=[],clipboard=null,pending=null,drag=null,space=false,hover=new Set(),revision=0,draftTimer,analysisTimer;
  let favoriteKinds=new Set(),favoritesOnly=false,favoritesBusy=false;
  let draftQueue=Promise.resolve(),catalogTrail=[],studio='build',pcbMode='schematic';
  const cameras=Object.fromEntries(MODES.map(m=>[m,{x:-40,y:-40,scale:1}]));
  const camera=()=>cameras[mode], snapshot=()=>JSON.stringify(circuit);
  const definition=kind=>defs.find(d=>d.kind===kind)||[...(circuit.customBoards||[]),...photoBoards].map(photoDefinition).find(d=>d.kind===kind);
  const partById=id=>circuit.parts.find(p=>p.uid===id);
  const notice=text=>{$('design-message').textContent=text;};
  const run=(op,p={})=>call('designer',{op,...p});
  const exportButton=controls.querySelector('[data-action=export-menu]'),exportMenu=document.createElement('div');
  exportMenu.className='popover design-export-menu';exportMenu.hidden=true;exportMenu.setAttribute('role','menu');
  exportMenu.innerHTML='<button type=button data-action=export-project role=menuitem>Project (.pw)</button><button type=button data-action=export-png role=menuitem>Breadboard image (.png)</button><button type=button data-action=export role=menuitem>Vector image (.svg)</button>';
  controls.append(exportMenu);const closeExport=()=>{exportMenu.hidden=true;exportButton.setAttribute('aria-expanded','false');};
  document.addEventListener('pointerdown',e=>{if(!exportMenu.contains(e.target)&&!exportButton.contains(e.target))closeExport();});
  exportMenu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeExport();exportButton.focus();}if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const items=[...exportMenu.querySelectorAll('button')],i=items.indexOf(document.activeElement);items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();}});
  exportMenu.addEventListener('click',closeExport);window.addEventListener('resize',closeExport);
  const attempt=promise=>Promise.resolve(promise).catch(e=>notice(e.message));
  function contactPosition(ref) {
    const p=partById(ref.part),s=p&&definition(p.kind)?.shapes[mode],t=s?.terminals.find(t=>t.id===ref.pin);if(!t)return null;
    const pose=p.poses[mode],a=pose.angle*Math.PI/180,x=t.x-s.width/2,y=t.y-s.height/2;
    return {x:pose.x+s.width/2+x*Math.cos(a)-y*Math.sin(a),y:pose.y+s.height/2+x*Math.sin(a)+y*Math.cos(a)};
  }
  function addPart(kind,point) {
    if(!ready||busy)return;if(circuit.parts.length>=300)return notice('This circuit has reached the 300 component limit.');
    const def=definition(kind);if(!def||def.photo&&mode!=='breadboard')return;
    if(def.photo&&!circuit.customBoards.some(b=>b.id===kind)&&(circuit.customBoards.length>=24||new TextEncoder().encode(JSON.stringify([...circuit.customBoards,def.photo])).length>6000000))return notice('This project has reached its photo-board limit. Use a smaller image or another project.');
    edit(()=>{
      if(def.photo&&!circuit.customBoards.some(b=>b.id===kind))circuit.customBoards.push(clone(def.photo));
      let n=1;while(circuit.parts.some(p=>p.label===def.prefix+n))n++;
      const p={uid:crypto.randomUUID(),kind,label:def.prefix+n,value:kind==='resistor'?220:kind==='capacitor'?100:1000,tint:'#ee786c',poses:{}};
      for(const m of MODES)p.poses[m]={x:bounded(point.x),y:bounded(point.y),angle:m==='breadboard'?boardPlacementAngle(kind):0};
      circuit.parts.push(p);selection=p.uid;
    });notice('Component placed. Drag to move, R to rotate.');viewport.focus();
  }
  function stateBar() {
    for(const action of ['save','export-menu'])(root.querySelector(`[data-action=${action}]`)||controls.querySelector(`[data-action=${action}]`)).disabled=!owner||!ready;
    $('design-count').textContent=`${circuit.parts.length} компонентів · ${circuit.links.length} з’єднань`;
    $('design-part-count').textContent=circuit.parts.length;
    tools.querySelector('[data-action=undo]').disabled=!history.length;tools.querySelector('[data-action=redo]').disabled=!future.length;
    for(const action of ['rotate','duplicate'])tools.querySelector(`[data-action=${action}]`).disabled=!partById(selection);
    tools.querySelector('[data-action=delete]').disabled=!selection;
  }
  function limitHistory(stack){let bytes=0;for(let i=stack.length-1;i>=0;i--){bytes+=stack[i].length;if(i<stack.length-1&&(i<stack.length-120||bytes>16000000)){stack.splice(0,i+1);break;}}}
  function commit(previous) {
    if(previous===snapshot())return;
    history.push(previous);limitHistory(history);future=[];revision++;render();schedule();projectActions.changed?.();
  }
  function edit(fn){if(!ready||busy)return;const before=snapshot();fn();commit(before);}
  function schedule(){clearTimeout(draftTimer);clearTimeout(analysisTimer);draftTimer=setTimeout(()=>attempt(flush()),600);analysisTimer=setTimeout(()=>attempt(analyze()),30);}
  async function flush(){
    clearTimeout(draftTimer);if(!ready||!owner)return draftQueue;
    const value=clone(circuit),root=owner.root;
    draftQueue=draftQueue.catch(()=>{}).then(async()=>{await run('projectSave',{root,circuit:value});if(owner?.root===root)savedCircuit=JSON.stringify(value);});
    return draftQueue;
  }
  async function analyze(){const stamp=revision,result=await run('inspect',{circuit:clone(circuit)});if(stamp!==revision)return;nets=result.nets;if(selection&&!partById(selection))inspector();draw();}
  function edges() {
    if(mode==='breadboard')return circuit.links;
    const result=[];
    for(const net of nets){
      const pins=net.filter(r=>partById(r.part)?.kind!=='breadboard'&&contactPosition(r)).sort((a,b)=>key(a).localeCompare(key(b)));if(pins.length<2)continue;
      for(const b of pins.slice(1)){
        const a=pins[0],direct=circuit.links.find(l=>(key(l.a)===key(a)&&key(l.b)===key(b))||(key(l.b)===key(a)&&key(l.a)===key(b)));
        result.push(direct||{uid:'net:'+key(a)+':'+key(b),a,b,tint:'#8fabb7',automatic:true});
      }
    }
    return result;
  }
  function routePoints(edge){const a=contactPosition(edge.a),b=contactPosition(edge.b);if(!a||!b)return [];
    const bends=circuit.routing[edge.uid]?.points?.[mode]||[];
    if(mode==='schematic'&&!bends.length){
      const stub=(ref,point)=>{const part=partById(ref.part),shape=definition(part.kind).shapes[mode],pin=shape.terminals.find(p=>p.id===ref.pin);let x=0,y=0;
        if(pin.x<=10)x=-18;else if(pin.x>=shape.width-10)x=18;else if(pin.y<shape.height/2)y=-18;else y=18;
        const angle=part.poses[mode].angle*Math.PI/180,dx=x*Math.cos(angle)-y*Math.sin(angle),dy=x*Math.sin(angle)+y*Math.cos(angle);return {x:point.x+dx,y:point.y+dy,horizontal:Math.abs(dx)>Math.abs(dy)};};
      const sa=stub(edge.a,a),sb=stub(edge.b,b);return [a,sa,sa.horizontal?{x:sa.x,y:sb.y}:{x:sb.x,y:sa.y},sb,b];
    }
    const points=[a,...bends,b];
    if(mode==='breadboard')return freeWireRoute(a,b,bends);
    return points.flatMap((p,i)=>i&&Math.abs(p.x-points[i-1].x)>.1&&Math.abs(p.y-points[i-1].y)>.1?[{x:p.x,y:points[i-1].y},p]:[p]);
  }
  function path(points){if(!points.length)return '';let d=`M${points[0].x} ${points[0].y}`;
    for(let i=1;i<points.length;i++){const p=points[i];if(mode==='breadboard'&&i<points.length-1){const next=points[i+1],old=points[i-1];const a=Math.min(.3,8/Math.max(1,Math.hypot(p.x-old.x,p.y-old.y))),b=Math.min(.3,8/Math.max(1,Math.hypot(next.x-p.x,next.y-p.y)));d+=` L${p.x-(p.x-old.x)*a} ${p.y-(p.y-old.y)*a} Q${p.x} ${p.y} ${p.x+(next.x-p.x)*b} ${p.y+(next.y-p.y)*b}`;}else d+=` L${p.x} ${p.y}`;}return d;}
  function wires(interactive=true){return edges().map(e=>{
    const pts=routePoints(e);if(pts.length<2)return '';
    const routed=mode!=='pcb'||circuit.routing[e.uid]?.copper;
    const d=path(pts),color=mode==='pcb'&&routed?'#d4a15c':e.tint;
    let content=tag('path',{d,fill:'none',stroke:interactive&&selection===e.uid?'var(--accent)':color,'stroke-width':mode==='pcb'?3:3.1,'stroke-dasharray':routed?'none':'5 5','stroke-linejoin':'round','stroke-linecap':'round'});
    if(interactive){content+=tag('path',{d,fill:'none',stroke:'transparent','stroke-width':14,'data-link':e.uid,role:'button','aria-label':'Wire connection'});
      if(selection===e.uid&&mode==='breadboard')for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1];content+=tag('circle',{cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,r:4/camera().scale,fill:'var(--surface)',stroke:'var(--accent)','stroke-width':1.5,'vector-effect':'non-scaling-stroke','data-segment':i,'data-route':e.uid,class:'design-wire-handle',role:'button','aria-label':'Add bend on segment '+(i+1)});}
      if(selection===e.uid)for(const [i,p] of (circuit.routing[e.uid]?.points?.[mode]||[]).entries())content+=tag('circle',{cx:p.x,cy:p.y,r:5/camera().scale,fill:'var(--accent)',stroke:'#12222c','stroke-width':1,'data-bend':i,'data-route':e.uid,role:'button','aria-label':'Wire bend '+(i+1)});}
    return content;
  }).join('');}
  function drawing(interactive=true){
    let content=mode==='pcb'?tag('rect',{x:0,y:0,width:circuit.board.x,height:circuit.board.y,rx:8,fill:'#193c32',stroke:'#588979','stroke-width':2})+tag('text',{x:18,y:25,fill:'#8fae9c',stroke:'none','font-size':9},'PINWAY · SINGLE LAYER'):'';
    const ordered=[...circuit.parts].sort((a,b)=>(a.kind==='breadboard'?-1:0)-(b.kind==='breadboard'?-1:0));
    if(mode!=='pcb')content+=ordered.map(p=>component(definition(p.kind),p,mode,{selected:interactive&&selection===p.uid,lit:interactive?hover:new Set(),interactive})).join('');
    content+=wires(interactive);
    if(mode==='pcb')content+=ordered.filter(p=>p.kind!=='breadboard').map(p=>component(definition(p.kind),p,mode,{selected:interactive&&selection===p.uid,lit:interactive?hover:new Set(),interactive})).join('');
    if(interactive)content+=tag('g',{'data-contact-layer':'', 'aria-label':'Component contacts'},ordered.map(p=>contactTargets(definition(p.kind),p,mode,circuit.links)).join(''));
    return content;
  }
  // Camera changes preserve the SVG subtree, including decoded component artwork.
  const cameraRenderer=createCameraRenderer(()=>{
    if(!enabled)return;
    const width=viewport.clientWidth,height=viewport.clientHeight;
    if(!width||!height)return;
    const c=camera();
    scene.setAttribute('viewBox',`${c.x} ${c.y} ${width/c.scale} ${height/c.scale}`);
    for(const node of scene.querySelectorAll('[data-segment]'))node.setAttribute('r',4/c.scale);
    for(const node of scene.querySelectorAll('[data-bend]'))node.setAttribute('r',5/c.scale);
    $('design-zoom').textContent=Math.round(c.scale*100)+'%';
  });
  function draw(){if(!defs.length||!enabled)return;
    scene.innerHTML=drawing()+
      (pending?tag('path',{d:path(mode==='breadboard'&&pending.cursor?freeWireRoute(contactPosition(pending.a),pending.cursor,pending.points):[contactPosition(pending.a),...pending.points,pending.cursor].filter(Boolean)),stroke:$('design-wire').value,'stroke-width':2.4,'stroke-dasharray':'4 4',fill:'none','pointer-events':'none'}):'');
    root.querySelector('.design-welcome').hidden=circuit.parts.length>0;
    cameraRenderer.flush();
  }
  function field(parent,title,value,change,{type='text',min,max,step}={}){
    const label=document.createElement('label');label.textContent=title;const input=document.createElement('input');input.type=type;input.value=value;input.setAttribute('aria-label',title);if(min!==undefined)input.min=min;if(max!==undefined)input.max=max;if(step!==undefined)input.step=step;label.append(input);parent.append(label);
    input.onchange=()=>{if(busy)return;const value=type==='number'?Number(input.value):input.value;if(type==='number'&&(!Number.isFinite(value)||(min!==undefined&&value<min)||(max!==undefined&&value>max))){notice('Enter a value within the shown range.');inspector();return;}edit(()=>change(value));};
  }
  function inspector(){
    const target=$('design-properties');target.replaceChildren();const p=partById(selection),edge=edges().find(e=>e.uid===selection);
    if(p){const heading=document.createElement('h2');heading.textContent=definition(p.kind).title;target.append(heading);
      field(target,'Reference',p.label,v=>p.label=v.slice(0,80));
      if(p.kind==='resistor')field(target,'Resistance (Ω)',p.value,v=>p.value=v,{type:'number',min:.1,max:10000000});
      if(p.kind==='capacitor')field(target,'Capacitance (nF)',p.value,v=>p.value=v,{type:'number',min:.1,max:10000000});
      if(p.kind==='led')field(target,'LED color',p.tint,v=>p.tint=v,{type:'color'});
      const row=document.createElement('div');row.className='design-inspector-actions';row.innerHTML=btn('rotate','Rotate 90°','rotate')+btn('duplicate','Duplicate','copy')+btn('delete','Delete','trash');target.append(row);
      const small=document.createElement('p');small.textContent=`${p.poses[mode].angle}° rotation · ${definition(p.kind).shapes[mode].terminals.length} contacts`;target.append(small);
      if(boardCredits[p.kind]){const credit=document.createElement('p');credit.textContent='Illustration: '+boardCredits[p.kind].author+' · '+(boardCredits[p.kind].license||'CC-BY-SA-3.0');target.append(credit);}
      const pins=document.createElement('details');pins.className='design-pinlist';const summary=document.createElement('summary');summary.textContent='Contacts';pins.append(summary);
      for(const t of definition(p.kind).shapes[mode].terminals){const b=document.createElement('button');b.textContent=t.label||t.id;b.dataset.terminal=p.uid;b.dataset.pin=t.id;b.title='Connect '+(t.label||t.id);pins.append(b);}target.append(pins);
    }else if(edge){const h=document.createElement('h2');h.textContent=mode==='pcb'?'Copper route':'Wire';target.append(h);
      if(!edge.automatic)field(target,'Wire color',edge.tint,v=>{const actual=circuit.links.find(l=>l.uid===edge.uid);if(actual)actual.tint=v;},{type:'color'});
      const p=document.createElement('p');p.textContent=mode==='breadboard'?'Drag the segment handles to bend freely. Double-click a bend to remove it.':'З’єднання згинається автоматично. Подвійний клік додає опорну точку; перетягни її, щоб змінити маршрут.';target.append(p);
      if(mode==='pcb'){const b=document.createElement('button');b.className='design-route';b.textContent=circuit.routing[edge.uid]?.copper?'Mark as unrouted':'Route on copper layer';b.onclick=()=>edit(()=>{const r=ensureRoute(edge.uid);r.copper=!r.copper;});target.append(b);}
      target.insertAdjacentHTML('beforeend',btn('delete','Delete connection','trash'));
    }else target.innerHTML=`<div class="design-inspector-empty">${icon('cursor')}<h2>Місце для кожної деталі.</h2><p>Вибери компонент або з’єднання, щоб змінити його властивості.</p></div>`;
    $('design-board').hidden=mode!=='pcb';$('design-width').value=(circuit.board.x/10*2.54).toFixed(2);$('design-height').value=(circuit.board.y/10*2.54).toFixed(2);
    const outline=$('design-outline');outline.replaceChildren();for(const p of circuit.parts){if(!definition(p.kind).shapes[mode].width)continue;const b=document.createElement('button');b.className=p.uid===selection?'selected':'';b.dataset.select=p.uid;b.innerHTML=`<span>${xml(p.label)}</span><small>${xml(definition(p.kind).title)}</small>`;outline.append(b);}
  }
  function render(){stateBar();inspector();draw();}
  function ensureRoute(id){return circuit.routing[id]||(circuit.routing[id]={points:{breadboard:[],schematic:[],pcb:[]},copper:false});}
  function bounds(){let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    if(mode==='pcb'){minX=0;minY=0;maxX=circuit.board.x;maxY=circuit.board.y;}
    for(const p of circuit.parts){const s=definition(p.kind).shapes[mode],v=p.poses[mode];if(!s.width)continue;const r=Math.hypot(s.width,s.height)/2,cx=v.x+s.width/2,cy=v.y+s.height/2;minX=Math.min(minX,cx-r);minY=Math.min(minY,cy-r-20);maxX=Math.max(maxX,cx+r);maxY=Math.max(maxY,cy+r);}
    for(const e of edges())for(const p of routePoints(e)){minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);}
    return Number.isFinite(minX)?{x:minX-35,y:minY-35,w:maxX-minX+70,h:maxY-minY+70}:{x:0,y:0,w:700,h:500};
  }
  function fit(){const b=bounds(),c=camera();c.scale=Math.max(.15,Math.min(1.6,viewport.clientWidth/b.w,viewport.clientHeight/b.h));c.x=b.x-(viewport.clientWidth/c.scale-b.w)/2;c.y=b.y-(viewport.clientHeight/c.scale-b.h)/2;cameraRenderer.request();}
  function zoom(factor,anchor={x:viewport.clientWidth/2,y:viewport.clientHeight/2}){const c=camera(),scale=Math.max(.15,Math.min(4,c.scale*factor));c.x+=anchor.x/c.scale-anchor.x/scale;c.y+=anchor.y/c.scale-anchor.y/scale;c.scale=scale;cameraRenderer.request();}
  function world(e){const b=viewport.getBoundingClientRect(),c=camera();return{x:c.x+(e.clientX-b.left)/c.scale,y:c.y+(e.clientY-b.top)/c.scale};}
  function setMode(next){if(studio==='build'&&next!=='breadboard'||studio==='pcb'&&next==='breadboard')return;mode=next;if(studio==='pcb')pcbMode=next;pending=null;selection='';hover.clear();for(const m of MODES)root.querySelector(`[data-action=${m}]`).setAttribute('aria-pressed',m===mode);catalog();render();fit();}
  function changeTool(next){tool=next;pending=null;for(const t of ['select','wire'])tools.querySelector(`[data-action=${t}]`).setAttribute('aria-pressed',t===next);draw();viewport.focus();}
  function wireTerminal(ref){if(!contactPosition(ref))return;
    if(!pending){pending={a:ref,points:[],cursor:contactPosition(ref)};notice('Choose the next contact. Click the canvas to add bends. Escape cancels.');draw();return;}
    if(key(pending.a)===key(ref)){pending=null;draw();return;}
    if(circuit.links.length>=1500)return notice('The 1,500 wire limit has been reached.');
    if(circuit.links.some(l=>(key(l.a)===key(ref)&&key(l.b)===key(pending.a))||(key(l.b)===key(ref)&&key(l.a)===key(pending.a)))){pending=null;draw();return notice('These contacts already have a wire.');}
    edit(()=>{const uid=crypto.randomUUID();circuit.links.push({uid,a:pending.a,b:ref,tint:$('design-wire').value});circuit.routing[uid]={points:Object.fromEntries(MODES.map(m=>[m,m===mode?clone(pending.points):[]])),copper:mode==='pcb'};selection=uid;pending=null;});notice('Connection made.');
  }
  async function save(){if(!ready||busy||!owner)return false;busy=true;
    try{await flush();if(await projectActions.save()===false)return false;notice('Project saved.');return true;}finally{busy=false;}}
  async function command(action){
    if(action==='settings')return settings();
    if(action==='export-menu'){if(!ready||busy)return;exportMenu.hidden=!exportMenu.hidden;exportButton.setAttribute('aria-expanded',String(!exportMenu.hidden));if(!exportMenu.hidden)exportMenu.querySelector('button').focus();return;}
    if(action==='export-project'){closeExport();return projectActions.export();}
    if(action==='collapse'||action==='expand'){root.classList.toggle('design-collapsed',action==='collapse');draw();return;}
    if(action==='new'||action==='open'){if(busy)return;await flush();return projectActions[action]();}
    if(!ready||busy)return;
    if(MODES.includes(action))return setMode(action);
    if(['select','wire'].includes(action))return changeTool(action);
    if(action==='fit')return fit();if(action==='in'||action==='out')return zoom(action==='in'?1.2:1/1.2);
    if(action==='save')return save();
    if(action==='import-photo'){
      if(mode!=='breadboard')return;
      busy=true;
      try{const source=await run('photoImport');if(!source)return;const chosen=await choosePhotoSource(source,p=>run('photoGenerate',p),(op,p)=>run(op,p));if(!chosen)return;const board=await editPhotoBoard(chosen);if(!board)return;
        photoBoards=await run('photoSave',{board});catalogTrail=['mine','imported'];root.querySelector('.design-search input').value='';catalog();notice('Board added to My boards. Click it or drag it onto the canvas.');
      }finally{busy=false;}return;
    }
    if(action==='export'||action==='export-png'){
      closeExport();if(action==='export-png'&&mode!=='breadboard')return;
      busy=true;
      try{
        const styles=getComputedStyle(root),metadata={software:'Pinway IDE',thirdPartyArtwork:'Individual artwork licenses and authors are listed in sources',sources:[...new Set(circuit.parts.map(p=>p.kind))].filter(k=>boardCredits[k]).map(k=>({...boardCredits[k],license:boardCredits[k].license||'CC-BY-SA-3.0'}))};
        const image={box:bounds(),content:drawing(false),background:styles.getPropertyValue('--bg').trim()||'#111a20',grid:styles.getPropertyValue('--hover').trim()||'#35404b',foreground:styles.getPropertyValue('--text').trim()||'#e9edf1',muted:styles.getPropertyValue('--sub').trim()||'#97a0aa',metadata};
        const saved=action==='export-png'?await run('exportPng',{png:await circuitPng(image),attribution:metadata}):await run('export',{svg:circuitSvg(image)});
        if(saved)notice(action==='export-png'?'Breadboard image exported.':'SVG image exported.');
      }finally{busy=false;}return;
    }
    if(action==='undo'||action==='redo'){
      const source=action==='undo'?history:future,dest=action==='undo'?future:history;if(!source.length)return;dest.push(snapshot());limitHistory(dest);circuit=JSON.parse(source.pop());selection='';pending=null;revision++;render();schedule();projectActions.changed?.();return;
    }
    const part=partById(selection);
    if(action==='copy'){if(part){clipboard=clone(part);notice('Component copied.');}return;}
    if(action==='paste'||action==='duplicate'){
      const from=action==='paste'?clipboard:part;if(!from||circuit.parts.length>=300)return;
      edit(()=>{const item=clone(from);item.uid=crypto.randomUUID();let n=1;const def=definition(item.kind);if(!def||def.photo&&mode!=='breadboard')return;if(def.photo&&!circuit.customBoards.some(b=>b.id===def.kind))circuit.customBoards.push(clone(def.photo));while(circuit.parts.some(p=>p.label===def.prefix+n))n++;item.label=def.prefix+n;for(const m of MODES){item.poses[m].x=bounded(item.poses[m].x+20);item.poses[m].y=bounded(item.poses[m].y+20);}circuit.parts.push(item);selection=item.uid;});return;
    }
    if(action==='rotate'&&part){edit(()=>{part.poses[mode].angle=(part.poses[mode].angle+90)%360;});return;}
    if(action==='delete'&&selection){
      const edge=edges().find(e=>e.uid===selection);
      if(edge?.automatic)return notice('This connection comes from a breadboard net. Edit it in Pinway Build.');
      edit(()=>{const removed=new Set(circuit.links.filter(l=>l.uid===selection||l.a.part===selection||l.b.part===selection).map(l=>l.uid));circuit.parts=circuit.parts.filter(p=>p.uid!==selection);circuit.links=circuit.links.filter(l=>!removed.has(l.uid));for(const id of removed)delete circuit.routing[id];selection='';pending=null;});return;
    }
    if(action==='starter'&&!circuit.parts.length){
      const before=snapshot();
      Object.assign(circuit,ledStarter(definition('board-8a07a2fb8fc0')));
      history=[];selection='';commit(before);await analyze();fit();return;
    }
  }
  function handleClick(e){
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.favorite){attempt(toggleFavorite(b.dataset.favorite));return;}
    if(b.dataset.action==='favorite-filter'){favoritesOnly=!favoritesOnly;catalog();return;}
    if(b.dataset.catalogOpen!==undefined){favoritesOnly=false;catalogTrail=b.dataset.catalogOpen.split('/').filter(Boolean);root.querySelector('.design-search input').value='';catalog();return;}
    if(b.dataset.catalogBack!==undefined){const search=root.querySelector('.design-search input');if(search.value)search.value='';else if(favoritesOnly)favoritesOnly=false;else catalogTrail.pop();catalog();return;}
    if(b.dataset.catalogClear!==undefined){root.querySelector('.design-search input').value='';catalog();return;}
    if(b.dataset.kind){const c=camera();addPart(b.dataset.kind,{x:c.x+80/c.scale,y:c.y+80/c.scale});return;}
    if(b.dataset.select){selection=b.dataset.select;render();return;}
    if(b.dataset.terminal){wireTerminal({part:b.dataset.terminal,pin:b.dataset.pin});return;}
    if(b.dataset.action)attempt(command(b.dataset.action));
  }
  root.addEventListener('click',handleClick);
  controls.addEventListener('click',handleClick);
  async function managePhoto(id,action){
    if(busy)return;const source=photoBoards.find(b=>b.id===id);if(!source)return;busy=true;
    try{
      if(action==='delete'){
        const dialog=document.createElement('dialog');dialog.className='photo-board-dialog photo-delete-dialog';
        dialog.innerHTML=`<form method="dialog"><h2>Delete component?</h2><p>Remove <strong>${xml(source.name)}</strong> from My components? Components already placed in projects will remain.</p><footer><button value="cancel">Cancel</button><button value="delete" class="design-primary">Delete component</button></footer></form>`;
        document.body.append(dialog);dialog.showModal();
        const confirmed=await new Promise(resolve=>{let done=false;const finish=value=>{if(done)return;done=true;dialog.close();dialog.remove();resolve(value);};dialog.querySelector('form').onsubmit=e=>{e.preventDefault();finish(e.submitter?.value==='delete');};dialog.oncancel=e=>{e.preventDefault();finish(false);};});
        if(!confirmed)return;photoBoards=await run('photoDelete',{id});catalog();notice('Component removed from My components. Placed components remain in your projects.');
      }else{
        const board=await editPhotoBoard(source,{validate:next=>{
          const used=new Set(circuit.parts.filter(p=>p.kind===id).map(p=>p.uid)),pins=new Set(next.pins.map(p=>p.id));
          if(new TextEncoder().encode(JSON.stringify(circuit.customBoards.map(b=>b.id===id?next:b))).length>6000000)throw Error('This project has reached its photo-component size limit. Use a smaller image.');
          for(const wire of circuit.links)for(const ref of [wire.a,wire.b])if(used.has(ref.part)&&!pins.has(ref.pin))throw Error(`Contact ${ref.pin} is connected in this project. Keep its name or disconnect its wires before removing it.`);
        }});if(!board)return;
        photoBoards=await run('photoSave',{board});
        if(circuit.customBoards.some(b=>b.id===id)){
          const before=snapshot();circuit.customBoards=circuit.customBoards.map(b=>b.id===id?clone(board):b);commit(before);await flush();
        }
        catalog();render();notice('Component updated.');
      }
    }finally{busy=false;}
  }
  async function toggleFavorite(kind){
    if(favoritesBusy)return;favoritesBusy=true;
    const target=root.querySelector('.design-catalog'),scroll=target.scrollTop;
    try{favoriteKinds=new Set(await run('favoriteSet',{kind,enabled:!favoriteKinds.has(kind)}));catalog();target.scrollTop=scroll;
      [...target.querySelectorAll('[data-favorite]')].find(b=>b.dataset.favorite===kind)?.focus();
    }finally{favoritesBusy=false;}
  }
  function catalog(){
    const search=root.querySelector('.design-search input'),q=search.value.trim(),target=root.querySelector('.design-catalog');target.replaceChildren();target.scrollTop=0;
    root.querySelector('.design-import-photo').hidden=mode!=='breadboard';
    const available=defs.filter(d=>catalogVisible(d)&&d.shapes[mode].width>0);if(mode==='breadboard'){available.unshift(...photoBoards.map(photoDefinition));}
    const filter=root.querySelector('[data-action=favorite-filter]');filter.setAttribute('aria-pressed',String(favoritesOnly));
    filter.querySelector('small').textContent=available.filter(d=>favoriteKinds.has(d.kind)).length;
    while(catalogTrail.length&&!catalogItems(available,catalogTrail).length)catalogTrail.pop();
    const matches=catalogItems(available,favoritesOnly?[]:catalogTrail,q).filter(d=>!favoritesOnly||favoriteKinds.has(d.kind)),nav=document.createElement('div');nav.className='design-catalog-nav';nav.setAttribute('aria-label','Component categories');
    nav.innerHTML=`<button type="button" data-catalog-back aria-label="Back to categories" title="Back" ${!catalogTrail.length&&!q&&!favoritesOnly?'disabled':''}>${icon('left')}</button><div class="design-catalog-path"><button type="button" data-catalog-open="">All components</button>${catalogTrail.map((id,i)=>`<span>›</span><button type="button" data-catalog-open="${catalogTrail.slice(0,i+1).join('/')}">${xml(catalogTitle(catalogTrail.slice(0,i+1))||id)}</button>`).join('')}</div>`;
    target.append(nav);
    const heading=document.createElement('div');heading.className='design-catalog-title';heading.innerHTML=`<strong>${xml(q?'Search results':favoritesOnly?'Favorites':catalogTitle(catalogTrail)||'Browse components')}</strong><span>${matches.length}</span>`;target.append(heading);
    if(q){const clear=document.createElement('button');clear.type='button';clear.className='design-catalog-clear';clear.dataset.catalogClear='';clear.textContent='Clear search';heading.append(clear);}
    if(!favoritesOnly&&!q&&catalogTrail.length<2){
      for(const section of catalogSections(available,catalogTrail)){
        const card=document.createElement('button');card.type='button';card.className='design-category-card';card.dataset.catalogOpen=section.path.join('/');card.setAttribute('aria-label','Open '+section.title);
        card.innerHTML=`<span class="design-category-icon">${icon(section.glyph)}</span><span class="design-category-copy"><strong>${xml(section.title)}</strong>${section.description?`<small>${xml(section.description)}</small>`:''}</span><span class="design-category-count">${section.count}</span>${icon('right')}`;target.append(card);
      }
      return;
    }
    if(!matches.length){const empty=document.createElement('p');empty.className='design-catalog-empty';empty.textContent=favoritesOnly?'No favorite components yet. Use the star beside any component to save it here.':'No components found. Try a model name, such as BME280 or ESP32.';target.append(empty);return;}
    for(const def of matches.sort((a,b)=>compareCatalogItems(a,b,catalogTrail))){
      const p={kind:def.kind,label:'',value:220,tint:'#ed776a'},s=def.shapes.breadboard,b=document.createElement('button');b.className='design-card';b.draggable=true;b.dataset.kind=def.kind;b.setAttribute('aria-label','Add '+def.title);const image=def.photo?.thumbnail||artworkSource(def.kind);
      const preview=boardPreviewGeometry(def.kind,s.width,s.height);
      b.innerHTML=`<span class="design-preview">${image?`<svg viewBox="0 0 ${preview.width} ${preview.height}" aria-hidden="true"><g transform="${preview.transform}"><image href="${xml(image)}" width="${s.width}" height="${s.height}" preserveAspectRatio="none"/></g></svg>`:`<svg viewBox="-10 -12 ${s.width+20} ${s.height+26}" aria-hidden="true">${artwork(def,p,'breadboard')}${s.terminals.map(t=>tag('circle',{cx:t.x,cy:t.y,r:def.kind==='breadboard'?1.8:2,fill:'#d1bd85',stroke:'none'})).join('')}</svg>`}</span><span>${xml(def.title)}</span><small aria-hidden="true">${icon('plus')}</small>`;
      const row=document.createElement('div');row.className='design-library-card';
      const star=document.createElement('button');star.type='button';star.className='design-component-star';star.dataset.favorite=def.kind;
      const selected=favoriteKinds.has(def.kind);star.setAttribute('aria-pressed',String(selected));
      star.title=selected?'Remove from favorites':'Add to favorites';star.setAttribute('aria-label',star.title+': '+def.title);star.innerHTML=icon('star');row.append(b,star);
      if(def.photo){
        row.classList.add('design-custom-card');
        const actions=document.createElement('div');actions.className='design-custom-actions';
        for(const [action,label] of [['edit','Edit'],['delete','Delete']]){const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('aria-label',label+' '+def.title);button.onclick=()=>attempt(managePhoto(def.kind,action));actions.append(button);}
        row.append(actions);
      }
      target.append(row);
    }
  }
  root.querySelector('.design-search input').oninput=catalog;
  root.addEventListener('dragstart',e=>{const b=e.target.closest('[data-kind]');if(b){e.dataTransfer.setData('application/x-pinway-part',b.dataset.kind);e.dataTransfer.effectAllowed='copy';}});
  viewport.addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('application/x-pinway-part'))e.preventDefault();});
  viewport.addEventListener('drop',e=>{e.preventDefault();addPart(e.dataTransfer.getData('application/x-pinway-part'),world(e));});
  viewport.addEventListener('pointerdown',e=>{
    if(!ready||busy||drag||![0,1].includes(e.button)||e.target.closest('button'))return;viewport.focus();const at=world(e),t=e.target.closest('[data-contact]'),b=e.target.closest('[data-bend]'),segment=e.target.closest('[data-segment]'),p=e.target.closest('[data-component]'),wire=e.target.closest('[data-link]');
    if(space||e.button===1){drag={kind:'pan',start:{x:e.clientX,y:e.clientY},origin:clone(camera())};}
    else if(t){const ref={part:t.dataset.contact,pin:t.dataset.pin};if(pending)wireTerminal(ref);else{wireTerminal(ref);drag={kind:'terminal',start:at};}}
    else if(segment){const before=snapshot(),uid=segment.dataset.route,index=Number(segment.dataset.segment),route=ensureRoute(uid);route.points[mode]||=[];if(route.points[mode].length>=150)return;route.points[mode].splice(index,0,{x:free(at.x),y:free(at.y)});drag={kind:'bend',uid,index,before};draw();}
    else if(b){drag={kind:'bend',uid:b.dataset.route,index:Number(b.dataset.bend),before:snapshot()};}
    else if(pending){if(pending.points.length>=150)return;pending.points.push({x:mode==='breadboard'?free(at.x):bounded(at.x),y:mode==='breadboard'?free(at.y):bounded(at.y)});draw();}
    else if(p&&tool==='select'){selection=p.dataset.component;drag={kind:'move',uid:selection,start:at,origin:clone(partById(selection).poses[mode]),before:snapshot()};render();}
    else if(wire){selection=wire.dataset.link;render();}
    else{selection='';inspector();stateBar();draw();}
    if(drag){e.preventDefault();viewport.setPointerCapture(e.pointerId);}
  });
  viewport.addEventListener('pointermove',e=>{
    const at=world(e);if(pending){pending.cursor=at;}
    if(drag){if(drag.kind==='pan'){camera().x=drag.origin.x-(e.clientX-drag.start.x)/camera().scale;camera().y=drag.origin.y-(e.clientY-drag.start.y)/camera().scale;cameraRenderer.request();return;}
      else if(drag.kind==='move'){const pose=partById(drag.uid).poses[mode];pose.x=bounded(drag.origin.x+at.x-drag.start.x);pose.y=bounded(drag.origin.y+at.y-drag.start.y);}
      else if(drag.kind==='bend'){const route=ensureRoute(drag.uid);route.points[mode][drag.index]={x:mode==='breadboard'?free(at.x):bounded(at.x),y:mode==='breadboard'?free(at.y):bounded(at.y)};if(mode==='pcb')route.copper=true;}
      draw();return;}
    const hit=e.target.closest('[data-contact]');const next=hit?new Set((nets.find(n=>n.some(r=>r.part===hit.dataset.contact&&r.pin===hit.dataset.pin))||[]).map(key)):new Set();
    if([...hover].join('|')!==[...next].join('|')){hover=next;draw();}else if(pending)draw();
  });
  viewport.addEventListener('pointerup',e=>{
    if(!drag)return;const gesture=drag;drag=null;
    if(gesture.kind==='terminal'&&pending){const at=world(e);if(Math.hypot(at.x-gesture.start.x,at.y-gesture.start.y)>5){let closest=null,best=12/camera().scale;for(const p of circuit.parts)for(const t of definition(p.kind).shapes[mode].terminals){const ref={part:p.uid,pin:t.id},pos=contactPosition(ref),d=Math.hypot(pos.x-at.x,pos.y-at.y);if(d<best){closest=ref;best=d;}}if(closest)wireTerminal(closest);}}
    if(gesture.before)commit(gesture.before);if(viewport.hasPointerCapture(e.pointerId))viewport.releasePointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointercancel',()=>{if(drag?.before)circuit=JSON.parse(drag.before);drag=null;pending=null;render();});
  viewport.addEventListener('dblclick',e=>{
    if(busy||!ready)return;const bend=e.target.closest('[data-bend]'),wire=e.target.closest('[data-link]');
    if(bend){edit(()=>ensureRoute(bend.dataset.route).points[mode].splice(Number(bend.dataset.bend),1));return;}
    if(!wire)return;const at=world(e),uid=wire.dataset.link,edge=edges().find(e=>e.uid===uid);if(!edge)return;
    const index=mode==='breadboard'?nearestWireSegment(routePoints(edge),at):null;
    edit(()=>{const r=ensureRoute(uid);r.points[mode]||=[];if(r.points[mode].length>=150)return;
      r.points[mode].splice(index??r.points[mode].length,0,{x:mode==='breadboard'?free(at.x):bounded(at.x),y:mode==='breadboard'?free(at.y):bounded(at.y)});
      if(mode==='pcb')r.copper=true;selection=uid;
    });
  });
  viewport.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey||e.metaKey){const r=viewport.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.008),{x:e.clientX-r.left,y:e.clientY-r.top});}else{camera().x+=e.deltaX/camera().scale;camera().y+=e.deltaY/camera().scale;cameraRenderer.request();}},{passive:false});
  for(const [id,axis] of [['design-width','x'],['design-height','y']])$(id).onchange=e=>{const value=Number(e.target.value);if(value>=25.4&&value<=508)edit(()=>circuit.board[axis]=snap(value/2.54*10));else{notice('Board dimensions must be between 25.4 and 508 mm.');inspector();}};
  document.addEventListener('keydown',e=>{
    if(!enabled||document.querySelector('dialog[open]')||e.target.closest('input,textarea,[contenteditable=true]'))return;
    const k=e.key.toLowerCase(),mod=e.metaKey||e.ctrlKey;
    const action=mod?({s:'save',o:'open',n:'new',z:e.shiftKey?'redo':'undo',d:'duplicate',c:'copy',v:'paste',y:'redo'}[k]):({r:'rotate',v:'select',w:'wire',delete:'delete',backspace:'delete'}[k]);
    if(action){e.preventDefault();e.stopImmediatePropagation();attempt(command(action));}
    if(e.code==='Space'){space=true;e.preventDefault();}if(k==='escape'){pending=null;changeTool('select');}
  },true);
  document.addEventListener('keyup',e=>{if(e.code==='Space')space=false;});window.addEventListener('blur',()=>{space=false;});
  new ResizeObserver(()=>cameraRenderer.request()).observe(viewport);
  const loading=(async()=>{defs=await run('library');photoBoards=await run('photoLibrary')||[];favoriteKinds=new Set(await run('favorites'));catalog();render();})();attempt(loading);
  return {
    async automation(op,args={}){
      await loading;if(!ready||busy||!owner)throw Error('Build is busy or no project is open.');
      if(op==='catalog'){const matches=[...defs.filter(catalogVisible),...photoBoards.map(photoDefinition)].filter(d=>(d.kind+' '+d.title+' '+d.group).toLowerCase().includes(String(args.query||'').toLowerCase())),offset=Math.max(0,Math.floor(args.offset||0)),limit=Math.max(1,Math.min(50,Math.floor(args.limit||50)));return {total:matches.length,offset,items:matches.slice(offset,offset+limit)};}
      if(op==='get')return {document:clone(circuit),base:await version(circuit)};
      if(op!=='replace')throw Error('Unknown Build operation.');
      const root=owner.root,stamp=revision;await checkBase(circuit,args.base);
      await run('inspect',{circuit:args.document});
      if(owner?.root!==root||revision!==stamp)throw Error('Build changed. Read again before replacing.');
      const previous=snapshot();circuit={...fresh(),...clone(args.document)};selection='';commit(previous);await analyze();
      return {document:clone(circuit),base:await version(circuit)};
    },
    get dirty(){return !!owner&&snapshot()!==savedCircuit;},
    showMessage:notice,
    get active(){return enabled;},
    async setProject(project){
      await loading;clearTimeout(draftTimer);clearTimeout(analysisTimer);await draftQueue;
      ready=false;busy=true;owner=project?{root:project.root}:null;
      circuit=fresh();nets=[];history=[];future=[];selection='';pending=null;hover.clear();revision++;
      root.hidden=!enabled||!owner;stateBar();
      try{
        if(owner){const loaded=await run('projectLoad',{root:owner.root});if(loaded)circuit={...loaded,customBoards:loaded.customBoards||[]};savedCircuit=snapshot();ready=true;await analyze();notice('Проєкт готовий.');}
        catalog();render();if(enabled&&owner)fit();
      }finally{busy=false;stateBar();}
    },
    flushProject:flush,
    async activate(value,nextStudio=studio){
      enabled=value;studio=nextStudio==='pcb'?'pcb':'build';root.dataset.studio=studio;
      root.hidden=!value||!owner;controls.hidden=!value;document.documentElement.dataset.workspace=value?studio:'code';onVisibility(value);
      if(value){await loading;
        root.querySelector('.workspace-panel-heading h2').firstChild.textContent=studio==='pcb'?'PCB ':'Build ';
        root.querySelector('.design-activity').setAttribute('aria-label',studio==='pcb'?'PCB views':'Build views');
        tools.setAttribute('aria-label',studio==='pcb'?'PCB tools':'Build tools');
        root.querySelector('.design-welcome .design-eyebrow').textContent=studio==='pcb'?'PINWAY PCB':'PINWAY BUILD';
        const nextMode=studio==='pcb'?pcbMode:'breadboard';if(mode!==nextMode)setMode(nextMode);else{catalog();render();}
        if(owner){if(!circuit.parts.length)draw();else fit();viewport.focus();}
      }
    },
    async shortcut(action){
      if(action==='quit'||action==='window'){await loading;if(busy)return true;await flush();return false;}
      if(!enabled)return false;
      const translated={new:'new',open:'open',save:'save',quickOpen:'open'}[action];
      if(translated){await command(translated);return true;}return false;
    }
  };
}
