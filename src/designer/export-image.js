import {xml} from './graphics';
export function circuitSvg({box,content,background='#111a20',metadata={},width=box.w,height=box.h}){
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}" style="--accent:#75dfbc;font-family:Arial,sans-serif"><metadata>${xml(JSON.stringify(metadata))}</metadata>${background===null?'':`<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="${xml(background)}"/>`}${content}</svg>`;
}
export async function circuitPng({box,content,background,foreground='#e9edf1',muted='#97a0aa',grid='#35404b',metadata}){
  const footer=52,scale=Math.min(2,(4096-footer)/Math.max(box.w,box.h));
  const drawWidth=Math.max(1,Math.ceil(box.w*scale)),drawHeight=Math.max(1,Math.ceil(box.h*scale));
  const canvas=document.createElement('canvas');canvas.width=Math.max(480,drawWidth);canvas.height=drawHeight+footer;
  const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(circuitSvg({box,content,background:null,metadata,width:drawWidth,height:drawHeight}));
  await image.decode();const ctx=canvas.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,canvas.width,canvas.height);
  // Match the canvas dot grid at output resolution; keep the branding footer solid.
  ctx.fillStyle=grid;ctx.beginPath();
  for(let y=10;y<drawHeight;y+=20)for(let x=10;x<canvas.width;x+=20){ctx.moveTo(x+.65,y);ctx.arc(x,y,.65,0,Math.PI*2);}
  ctx.fill();ctx.drawImage(image,(canvas.width-drawWidth)/2,0,drawWidth,drawHeight);
  ctx.fillStyle=muted;ctx.globalAlpha=.25;ctx.fillRect(20,drawHeight+4,canvas.width-40,1);ctx.globalAlpha=1;
  if(metadata.sources?.length){ctx.fillStyle=muted;ctx.font='10px system-ui,sans-serif';ctx.fillText('Component artwork · see embedded credits',20,canvas.height-20);}
  ctx.fillStyle=foreground;ctx.textAlign='right';ctx.font='600 17px system-ui,sans-serif';ctx.fillText('Pinway IDE',canvas.width-20,canvas.height-18);
  return canvas.toDataURL('image/png');
}
