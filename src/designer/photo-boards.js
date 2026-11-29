import {xml} from './graphics';
export const photoDefinition = b => ({kind:b.id,title:b.name,group:'My boards',prefix:'U',photo:b,
  shapes:Object.fromEntries(['breadboard','schematic','pcb'].map(m=>[m,m==='breadboard'?{width:b.width,height:b.height,terminals:b.pins}:{width:0,height:0,terminals:[]}]))});
// Uniform-background trim; internal colours and every foreground pixel are preserved.
export function photoBounds({data,width,height}) {
  const samples=[0,(width-1)*4,(height-1)*width*4,(height*width-1)*4];
  const background=samples.map(i=>[data[i],data[i+1],data[i+2],data[i+3]]);
  if(background.some(c=>c.some((v,k)=>Math.abs(v-background[0][k])>24)))return {x:0,y:0,width,height};
  let l=width,t=height,r=-1,b=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    if(data[i+3]>20&&(background[0][3]<20||[0,1,2].some(k=>Math.abs(data[i+k]-background[0][k])>32))){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
  }
  if(r<l||b<t)return {x:0,y:0,width,height};
  const margin=Math.max(2,Math.round(Math.max(r-l,b-t)*.025));l=Math.max(0,l-margin);t=Math.max(0,t-margin);r=Math.min(width-1,r+margin);b=Math.min(height-1,b+margin);
  return {x:l,y:t,width:r-l+1,height:b-t+1};
}
// Remove edge-connected background, preserving same-colour labels inside the board.
export function removePhotoBackground({data,width,height},tolerance=42){
  const pixels=new Uint8ClampedArray(data),seen=new Uint8Array(width*height),queue=new Int32Array(width*height);
  const corners=[0,width-1,(height-1)*width,width*height-1].filter(n=>data[n*4+3]>=20).map(n=>Array.from(data.slice(n*4,n*4+3)));
  const threshold=tolerance*tolerance*3;
  const background=n=>data[n*4+3]<20||corners.some(c=>c.reduce((sum,v,k)=>sum+(data[n*4+k]-v)**2,0)<=threshold);
  let head=0,tail=0;
  const visit=n=>{if(!seen[n]){seen[n]=1;if(background(n))queue[tail++]=n;}};
  for(let x=0;x<width;x++){visit(x);visit((height-1)*width+x);}
  for(let y=0;y<height;y++){visit(y*width);visit(y*width+width-1);}
  while(head<tail){const n=queue[head++],x=n%width;pixels[n*4+3]=0;if(x)visit(n-1);if(x<width-1)visit(n+1);if(n>=width)visit(n-width);if(n+width<width*height)visit(n+width);}
  return {data:pixels,width,height};
}
// Flatten photographic texture into a component illustration with inked edges.
export function illustratePhoto({data,width,height}){
  const smooth=new Uint8ClampedArray(data),result=new Uint8ClampedArray(data);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=(y*width+x)*4;if(data[i+3]<20)continue;
    let count=0,r=0,g=0,b=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const j=((y+dy)*width+x+dx)*4;
      if(data[j+3]<20||Math.max(Math.abs(data[i]-data[j]),Math.abs(data[i+1]-data[j+1]),Math.abs(data[i+2]-data[j+2]))>50)continue;
      r+=data[j];g+=data[j+1];b+=data[j+2];count++;
    }
    smooth[i]=r/count;smooth[i+1]=g/count;smooth[i+2]=b/count;
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;if(data[i+3]<20)continue;
    // Six tones remove small lighting variations while keeping PCB and pin colours.
    for(let k=0;k<3;k++)result[i+k]=Math.min(245,Math.round(smooth[i+k]/48)*48+8);
    let edge=false;
    for(const [dx,dy] of [[1,0],[0,1]]){
      if(x+dx>=width||y+dy>=height){edge=true;continue;}
      const j=((y+dy)*width+x+dx)*4;
      if(data[j+3]<20||Math.max(Math.abs(smooth[i]-smooth[j]),Math.abs(smooth[i+1]-smooth[j+1]),Math.abs(smooth[i+2]-smooth[j+2]))>52)edge=true;
    }
    if(edge)for(let k=0;k<3;k++)result[i+k]=Math.round(result[i+k]*.48);
  }
  return {data:result,width,height};
}
function alphaBounds({data,width,height}){
  let l=width,t=height,r=-1,b=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>20){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}
  if(r<l)return {x:0,y:0,width,height};
  const pad=2;l=Math.max(0,l-pad);t=Math.max(0,t-pad);r=Math.min(width-1,r+pad);b=Math.min(height-1,b+pad);
  return {x:l,y:t,width:r-l+1,height:b-t+1};
}
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function encode(source,maxSide,maxBytes){
  // PNG at every size: JPEG fallback would paint the removed background back in.
  for(let side=maxSide;side>=32;side=Math.floor(side*.8)){
    const ratio=Math.min(1,side/Math.max(source.width,source.height)),c=canvas(Math.max(1,Math.round(source.width*ratio)),Math.max(1,Math.round(source.height*ratio)));
    c.getContext('2d').drawImage(source,0,0,c.width,c.height);
    const data=c.toDataURL('image/png');if(data.length<=maxBytes*4/3)return data;
  }
  throw Error('This photo is too large. Choose a smaller photo.');
}
export async function editPhotoBoard(source){
  const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('This image could not be read. Choose a PNG or JPEG photo.'));image.src=source.image;});
  // Work on a bounded raster even for large camera originals.
  const ratio=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));
  const original=canvas(Math.max(1,Math.round(image.naturalWidth*ratio)),Math.max(1,Math.round(image.naturalHeight*ratio)));original.getContext('2d').drawImage(image,0,0,original.width,original.height);
  const originalPixels=original.getContext('2d').getImageData(0,0,original.width,original.height);
  let prepared=original,crop={x:0,y:0,width:original.width,height:original.height};
  let quarter=0,trim=true,pins=[],current;
  const dialog=document.createElement('dialog');dialog.className='photo-board-dialog';
  dialog.setAttribute('aria-labelledby','photo-board-title');
  dialog.innerHTML=`<form method="dialog"><header><div><span class="workspace-eyebrow">BREADBOARD · MY BOARDS</span><h2 id="photo-board-title">Create an illustrated board</h2></div><button value="cancel" formnovalidate aria-label="Close">×</button></header><div class="photo-board-layout"><section><div class="photo-board-preview"><img alt="Board preview"><svg aria-label="Board contacts" preserveAspectRatio="none"></svg></div><div class="photo-board-image-tools"><button type="button" data-rotate>Rotate 90°</button><label><input type="checkbox" checked data-trim> Remove background</label></div><label class="photo-background-strength">Background removal<input type="range" min="8" max="110" value="42" data-strength aria-label="Background removal strength"></label><p>Photo → illustrated component. Click the board to add contacts. Give each contact its pin name. Photo boards are available in Breadboard only.</p></section><section class="photo-board-fields"><label>Board name<input name="boardName" maxlength="100" required value="${xml(source.name.slice(0,100))}"></label><div class="photo-board-size"><label>Width (mm)<input name="width" type="number" min="2.54" max="508" step="0.01" value="50.8" required></label><label>Height (mm)<input name="height" type="number" min="2.54" max="508" step="0.01" required></label></div><p>Enter the actual dimensions for the 2.54 mm grid.</p><h3>Contacts <span data-count>0</span></h3><div class="photo-board-contacts"></div></section></div><p class="photo-board-error" role="alert"></p><footer><button value="cancel" formnovalidate>Cancel</button><button value="add" class="design-primary">Add to My boards</button></footer></form>`;
  document.body.append(dialog);const $=s=>dialog.querySelector(s),form=$('form'),width=form.elements.width,height=form.elements.height;
  function renderPins(){
    const svg=$('.photo-board-preview svg');svg.setAttribute('viewBox','0 0 100 100');svg.innerHTML=pins.map((p,i)=>`<circle cx="${p.x*100}" cy="${p.y*100}" r="1.7"/><text x="${p.x*100+2.5}" y="${p.y*100-2}">${i+1}</text>`).join('');
    $('[data-count]').textContent=pins.length;
    const list=$('.photo-board-contacts');list.replaceChildren();
    pins.forEach((p,i)=>{const row=document.createElement('div'),input=document.createElement('input'),remove=document.createElement('button');input.value=p.id;input.maxLength=40;input.required=true;input.setAttribute('aria-label','Contact '+(i+1)+' name');input.oninput=()=>p.id=input.value;remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove contact '+(i+1));remove.onclick=()=>{pins.splice(i,1);renderPins();};row.append(input,remove);list.append(row);});
  }
  function updateImage(){
    const box=trim?crop:{x:0,y:0,width:prepared.width,height:prepared.height},swap=quarter%2;
    current=canvas(swap?box.height:box.width,swap?box.width:box.height);const ctx=current.getContext('2d');ctx.translate(current.width/2,current.height/2);ctx.rotate(quarter*Math.PI/2);ctx.drawImage(prepared,box.x,box.y,box.width,box.height,-box.width/2,-box.height/2,box.width,box.height);
    $('.photo-board-preview img').src=current.toDataURL('image/png');$('.photo-board-preview').style.aspectRatio=current.width+'/'+current.height;$('.photo-board-preview').style.setProperty('--photo-ratio',current.width/current.height);
    height.value=Math.max(2.54,Math.min(508,Number(width.value)*current.height/current.width)).toFixed(2);renderPins();
  }
  $('[data-rotate]').onclick=()=>{quarter=(quarter+1)%4;pins=pins.map(p=>({...p,x:1-p.y,y:p.x}));const old=width.value;width.value=height.value;height.value=old;updateImage();};
  function prepare(){
    prepared=original;crop={x:0,y:0,width:original.width,height:original.height};
    if(trim){const cutout=removePhotoBackground(originalPixels,Number($('[data-strength]').value));prepared=canvas(original.width,original.height);prepared.getContext('2d').putImageData(new ImageData(cutout.data,cutout.width,cutout.height),0,0);crop=alphaBounds(cutout);}
    const scale=Math.min(1,800/Math.max(prepared.width,prepared.height)),illustration=canvas(Math.max(1,Math.round(prepared.width*scale)),Math.max(1,Math.round(prepared.height*scale)));
    const ctx=illustration.getContext('2d');ctx.drawImage(prepared,0,0,illustration.width,illustration.height);
    const painted=illustratePhoto(ctx.getImageData(0,0,illustration.width,illustration.height));ctx.putImageData(new ImageData(painted.data,painted.width,painted.height),0,0);
    crop={x:Math.round(crop.x*scale),y:Math.round(crop.y*scale),width:Math.max(1,Math.round(crop.width*scale)),height:Math.max(1,Math.round(crop.height*scale))};prepared=illustration;
    pins=[];updateImage();
  }
  $('[data-trim]').onchange=e=>{trim=e.target.checked;$('[data-strength]').disabled=!trim;prepare();};
  $('[data-strength]').onchange=prepare;
  width.onchange=()=>{height.value=Math.max(2.54,Math.min(508,Number(width.value)*current.height/current.width)).toFixed(2);};
  $('.photo-board-preview').onclick=e=>{if(pins.length>=120)return;const r=e.currentTarget.getBoundingClientRect();let n=1;while(pins.some(p=>p.id==='P'+n))n++;pins.push({id:'P'+n,x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))});renderPins();};
  prepare();dialog.showModal();
  return new Promise(resolve=>{
    let result=null,finished=false;
    const finish=value=>{if(finished)return;finished=true;dialog.close();dialog.remove();resolve(value);};
    form.onsubmit=e=>{if(e.submitter?.value!=='add'){e.preventDefault();finish(null);return;}
      try{const ids=pins.map(p=>p.id.trim());if(!form.elements.boardName.value.trim())throw Error('Enter a board name.');if(ids.some(id=>!id)||new Set(ids).size!==ids.length)throw Error('Each contact needs a unique name.');
        const w=Number(width.value)/2.54*10,h=Number(height.value)/2.54*10;
        result={id:'photo-'+crypto.randomUUID(),name:form.elements.boardName.value.trim(),width:w,height:h,image:encode(current,1200,800000),thumbnail:encode(current,224,100000),pins:pins.map((p,i)=>({id:ids[i],x:p.x*w,y:p.y*h,bus:''}))};
        e.preventDefault();finish(result);
      }catch(error){e.preventDefault();$('.photo-board-error').textContent=error.message;}
    };
    dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);},{once:true});
    dialog.addEventListener('close',()=>finish(null),{once:true});
  });
}
