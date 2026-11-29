import {xml} from './graphics';
// Cloudflare's reference input is kept below 512px; the original stays in the review flow.
async function referenceImage(source){
  const image=new Image();image.src=source;await image.decode();
  const scale=Math.min(1,512/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/png');
}
export function choosePhotoSource(source,generate,credentials=async()=>({saved:false})){
  const dialog=document.createElement('dialog');dialog.className='photo-board-dialog photo-ai-dialog';dialog.setAttribute('aria-labelledby','photo-ai-title');
  dialog.innerHTML=`<form><header><div><span class="workspace-eyebrow">NEW BREADBOARD COMPONENT</span><h2 id="photo-ai-title">Turn a photo into a component</h2></div><button type="button" data-cancel aria-label="Close">×</button></header><div class="photo-ai-content"><img alt="Source component photo" src="${xml(source.image)}"><section><h3>Cloudflare Workers AI</h3><p>FLUX.2 klein redraws your photo as a clean, top-down illustration. Review the drawing, set its size and mark contacts in the next step.</p><label>Account ID<input name="accountId" autocomplete="off" spellcheck="false" placeholder="32-character Cloudflare Account ID" maxlength="32"></label><label>API token<input type="password" name="apiToken" autocomplete="off" spellcheck="false" placeholder="Workers AI API token" maxlength="512"></label><div class="photo-ai-credentials"><button type="button" data-save>Save credentials</button><button type="button" data-forget hidden>Remove saved</button><span data-saved></span></div><p class="photo-ai-disclosure">Generate sends this photo to Cloudflare Workers AI. Usage counts toward your Cloudflare allowance or billing. Save credentials stores them securely in your system keychain.</p><p class="photo-ai-help">Cloudflare dashboard → Workers AI → Use REST API. Copy the Account ID and create a token with Workers AI Read and Edit permissions.</p></section></div><p data-status role="status"></p><footer><button type="button" data-cancel>Cancel</button><button type="button" data-original>Use original image</button><button class="design-primary" type="submit">Generate illustration</button></footer></form>`;
  document.body.append(dialog);dialog.showModal();
  const form=dialog.querySelector('form'),key=form.elements.apiToken,account=form.elements.accountId,status=dialog.querySelector('[data-status]'),savedLabel=dialog.querySelector('[data-saved]'),forget=dialog.querySelector('[data-forget]');
  return new Promise(resolve=>{
    let done=false,running=false,saved=false,loading=true;
    const busy=value=>{running=value;for(const b of form.querySelectorAll('button:not([data-cancel]):not([data-original])'))b.disabled=value;key.disabled=value;account.disabled=value;};
    const showSaved=value=>{saved=!!value.saved;savedLabel.textContent=saved?'Saved in system keychain':'';forget.hidden=!saved;key.placeholder=saved?'Saved token · enter to replace':'Workers AI API token';};
    const fields=()=>({accountId:account.value.trim(),apiToken:key.value.trim()});
    const valid=()=>{if(!/^[\da-f]{32}$/i.test(account.value.trim())){status.textContent='Enter your 32-character Cloudflare Account ID.';account.focus();return false;}if(!saved&&key.value.trim().length<20){status.textContent='Enter a Workers AI API token.';key.focus();return false;}return true;};
    const finish=value=>{if(done)return;done=true;key.value='';dialog.close();dialog.remove();resolve(value);};
    for(const b of dialog.querySelectorAll('[data-cancel]'))b.onclick=()=>finish(null);
    dialog.querySelector('[data-original]').onclick=()=>{if(!running)finish(source);};
    dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
    busy(true);
    credentials('photoAiStatus').then(value=>{if(!done){showSaved(value);if(value.accountId)account.value=value.accountId;}}).catch(error=>{if(!done)status.textContent=error.message||String(error);}).finally(()=>{loading=false;if(!done)busy(false);});
    dialog.querySelector('[data-save]').onclick=async()=>{
      if(running||loading||!valid())return;busy(true);
      try{const value=await credentials('photoAiSaveCredentials',fields());if(!done){showSaved(value);key.value='';status.textContent='Credentials saved. You can reuse them after restarting Pinway.';}}
      catch(error){if(!done)status.textContent=error.message||String(error);}
      finally{if(!done)busy(false);}
    };
    forget.onclick=async()=>{
      if(running||loading)return;busy(true);
      try{const value=await credentials('photoAiDeleteCredentials');if(!done){showSaved(value);status.textContent='Saved credentials removed.';}}
      catch(error){if(!done)status.textContent=error.message||String(error);}
      finally{if(!done)busy(false);}
    };
    form.onsubmit=async e=>{
      e.preventDefault();if(running||loading||!valid())return;busy(true);
      status.textContent='Cloudflare is drawing your component… This can take a minute.';
      try{const result=await generate({...fields(),image:await referenceImage(source.image)});if(!done)finish({...source,...result});}
      catch(error){if(!done){status.textContent=error.message||String(error);busy(false);}}
    };
  });
}
