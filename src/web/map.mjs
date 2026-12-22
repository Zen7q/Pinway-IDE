import {navigationKinds} from './model.mjs';
import {translate} from '../i18n.mjs';
const t=text=>translate(text,document.documentElement.lang);
const ns='http://www.w3.org/2000/svg';
const svgNode=(tag,attributes,text)=>{const n=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attributes||{}))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;};
export function renderMap(container,doc,{openPage,openComponent}){
 container.replaceChildren();container.className='pw-map';container.removeAttribute('style');
 const width=Math.max(240,Math.min(3,doc.pages.length)*240),height=Math.ceil(doc.pages.length/3)*160+100,svg=svgNode('svg',{viewBox:`0 0 ${width} ${height}`,width,height,role:'img','aria-label':t('Мапа переходів Web')}),defs=svgNode('defs'),marker=svgNode('marker',{id:'pinway-web-arrow',viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:6,markerHeight:6,orient:'auto-start-reverse'});marker.append(svgNode('path',{d:'M0 0 10 5 0 10Z',fill:'var(--sub)'}));defs.append(marker);svg.append(defs);
 const positions=new Map(doc.pages.map((p,i)=>[p.id,{x:20+i%3*240,y:50+Math.floor(i/3)*160}]));
 const connect=(element,fn)=>{element.style.cursor='pointer';element.setAttribute('tabindex','0');element.setAttribute('role','button');element.addEventListener('click',fn);element.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}});};
 for(const page of doc.pages){let index=0;for(const e of page.blocks.filter(e=>navigationKinds.includes(e.kind)&&e.target&&positions.has(e.target))){const a=positions.get(page.id),b=positions.get(e.target),sameRow=a.y===b.y,delta=(index++%4)*10;
  const d=e.target===page.id?`M${a.x+180} ${a.y+20} C${a.x+230} ${a.y-30} ${a.x+230} ${a.y+110} ${a.x+180} ${a.y+60}`:sameRow?`M${a.x+180} ${a.y+35+delta} C${a.x+210} ${a.y-20-delta} ${b.x-30} ${b.y-20-delta} ${b.x} ${b.y+35}`:`M${a.x+90} ${a.y+80} C${a.x+90} ${a.y+120+delta} ${b.x+90} ${b.y-40-delta} ${b.x+90} ${b.y}`;
  const path=svgNode('path',{d,fill:'none',stroke:'var(--sub)','stroke-width':1.5,'marker-end':'url(#pinway-web-arrow)','aria-label':`${page.name}: ${e.name} → ${doc.pages.find(p=>p.id===e.target).name}`});connect(path,()=>openComponent(page.id,e.id));svg.append(path);
 }}
 for(const [i,p]of doc.pages.entries()){const pos=positions.get(p.id),g=svgNode('g',{transform:`translate(${pos.x} ${pos.y})`,'aria-label':`Сторінка ${p.name}`});g.append(svgNode('rect',{width:180,height:80,rx:12,fill:'var(--surface)',stroke:i===0?'var(--accent)':'var(--border)','stroke-width':1.5}),svgNode('text',{x:14,y:30,fill:'var(--text)','font-size':14},p.name.slice(0,22)),svgNode('text',{x:14,y:54,fill:'var(--sub)','font-size':11},t(`${p.blocks.length} компонентів`)+(i===0?' · '+t('стартова'):'')));connect(g,()=>openPage(p.id));svg.append(g);}
 container.append(svg);
}
