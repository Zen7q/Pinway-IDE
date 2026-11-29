import {xml} from './graphics';
export function choosePhotoSource(source,generate){
  const dialog=document.createElement('dialog');dialog.className='photo-board-dialog photo-ai-dialog';dialog.setAttribute('aria-labelledby','photo-ai-title');
  dialog.innerHTML=`<form><header><div><span class="workspace-eyebrow">NEW BREADBOARD COMPONENT</span><h2 id="photo-ai-title">Turn a photo into a board</h2></div><button type="button" data-cancel aria-label="Close">×</button></header><div class="photo-ai-content"><img alt="Source board photo" src="${xml(source.image)}"><section><h3>Redraw with Gemini</h3><p>Create a clean, top-down component illustration. Review the drawing, set its physical size and mark its contacts in the next step.</p><label>Gemini API key<input type="password" name="apiKey" autocomplete="off" spellcheck="false" placeholder="Google AI Studio API key" maxlength="512"></label><p class="photo-ai-disclosure">Generate sends this photo to Google Gemini. API usage is billed to your Google account. Your key is used for this request and is not saved.</p><p>Already have an illustration? Use the original image instead.</p></section></div><p data-status role="status"></p><footer><button type="button" data-cancel>Cancel</button><button type="button" data-original>Use original image</button><button class="design-primary" type="submit">Generate with Gemini</button></footer></form>`;
  document.body.append(dialog);dialog.showModal();
  const form=dialog.querySelector('form'),key=form.elements.apiKey,status=dialog.querySelector('[data-status]');
  return new Promise(resolve=>{
    let done=false,running=false;
    const finish=value=>{if(done)return;done=true;key.value='';dialog.close();dialog.remove();resolve(value);};
    for(const b of dialog.querySelectorAll('[data-cancel]'))b.onclick=()=>finish(null);
    dialog.querySelector('[data-original]').onclick=()=>finish(source);
    dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
    form.onsubmit=async e=>{
      e.preventDefault();if(running)return;
      if(key.value.trim().length<20){status.textContent='Enter your Gemini API key to generate an illustration.';key.focus();return;}
      running=true;const apiKey=key.value.trim();key.value='';
      for(const b of form.querySelectorAll('button:not([data-cancel])'))b.disabled=true;
      status.textContent='Gemini is drawing your board… This can take a minute.';
      try{const result=await generate({image:source.image,apiKey});if(!done)finish({...source,...result});}
      catch(error){if(!done){status.textContent=error.message||String(error);running=false;for(const b of form.querySelectorAll('button'))b.disabled=false;}}
    };
  });
}
