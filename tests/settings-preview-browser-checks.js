// Run through display-harness.cjs?settingschecks with the real editor bundle.
(async()=>{
 const $=id=>document.getElementById(id),assert=(ok,message)=>{if(!ok)throw Error(message);};
 const wait=async fn=>{for(let i=0;i<120;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('UI timeout');};
 const change=async(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));await new Promise(requestAnimationFrame);};
 const keyword=()=>[...$('settings-code-preview').querySelectorAll('.cm-line span')].find(el=>el.textContent==='void');
 try{
  await wait(()=>$('caption').textContent);$('settings-view').click();
  const custom=$('setting-accent'),swatches=$('accent-swatches');
  assert(swatches.children.length===7&&swatches.lastElementChild===custom,'Custom accent is not the seventh swatch');
  document.querySelector('[data-settings-tab=appearance]').click();
  for(const theme of ['dark','light']){
   await change('setting-theme',theme);
   const rect=custom.getBoundingClientRect(),first=swatches.firstElementChild.getBoundingClientRect();
   assert(rect.width===first.width&&rect.height===first.height&&rect.top===first.top,'Swatches do not share a row and size');
   assert(getComputedStyle(custom).borderRadius==='50%','Custom accent is not circular');
  }
  await change('setting-accent','#ab3456');assert(custom.classList.contains('custom-selected'),'Custom selection is not marked');
  swatches.firstElementChild.click();assert(!custom.classList.contains('custom-selected'),'Preset selection leaves custom marked');
  document.querySelector('[data-settings-tab=editor]').click();
  await change('setting-font','13');const before=getComputedStyle($('settings-code-preview').querySelector('.cm-editor')).fontSize;
  await change('setting-font','20');assert(before!==getComputedStyle($('settings-code-preview').querySelector('.cm-editor')).fontSize,'Font size preview is stale');
  await change('setting-fontFamily','menlo');const font=getComputedStyle($('settings-code-preview').querySelector('.cm-scroller')).fontFamily;
  await change('setting-fontFamily','mono');assert(font!==getComputedStyle($('settings-code-preview').querySelector('.cm-scroller')).fontFamily,'Font family preview is stale');
  await change('setting-lineHeight','1.4');const spacing=getComputedStyle($('settings-code-preview').querySelector('.cm-scroller')).lineHeight;
  await change('setting-lineHeight','1.8');assert(spacing!==getComputedStyle($('settings-code-preview').querySelector('.cm-scroller')).lineHeight,'Line spacing preview is stale');
  await change('setting-syntax','github');const color=getComputedStyle(keyword()).color;
  await change('setting-syntax','dracula');assert(color!==getComputedStyle(keyword()).color,'Syntax preview is stale');
  assert(!testErrors.length,testErrors.join('\n'));document.body.dataset.settingsResult='pass';
  document.body.dataset.settingsReport='Seven circular accents in both themes; custom/preset selection; live font size, font family, line spacing and syntax colors';
 }catch(error){document.body.dataset.settingsResult='fail';document.body.dataset.settingsReport=error.stack;}
})();
