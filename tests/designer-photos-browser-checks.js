(async()=>{
 const $=s=>document.querySelector(s),assert=(v,m)=>{if(!v)throw Error(m);},wait=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('Timed out');};
 try{
  await wait(()=>$('#caption')?.textContent);$('#workspace-toggle').click();$('[data-workspace="build"]').click();await wait(()=>$('#designer:not([hidden]) .design-category-card'));
  for(const theme of ['dark','light']){
   document.documentElement.dataset.theme=theme;$('[data-action="import-photo"]').click();await wait(()=>$('.photo-ai-dialog[open]'));$('[data-original]').click();await wait(()=>$('.photo-board-dialog[open]:not(.photo-ai-dialog)'));
   const dialog=$('.photo-board-dialog'),preview=$('.photo-board-preview'),box=preview.getBoundingClientRect();
   assert(box.width>100&&box.height>100,'Photo preview is missing');
   preview.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:box.left+box.width*.2,clientY:box.top+box.height*.3}));
   preview.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:box.left+box.width*.8,clientY:box.top+box.height*.7}));
   assert($('.photo-board-contacts').children.length===2,'Contacts were not created');
   $('.photo-board-contacts input').value='GND';$('.photo-board-contacts input').dispatchEvent(new Event('input'));
   const beforeY=Number($('.photo-board-preview svg circle').getAttribute('cy'));$('[data-rotate]').click();assert(Math.abs(Number($('.photo-board-preview svg circle').getAttribute('cx'))-(100-beforeY))<.00001,'Rotation lost pin position');
   $('.photo-board-dialog button[value=add]').click();await wait(()=>!$('.photo-board-dialog'));
   await wait(()=>window.testPhotoBoards?.length===(theme==='dark'?1:2));
   const saved=testPhotoBoards.at(-1);assert(saved.pins[0].id==='GND','Contact name was lost');assert(saved.thumbnail.startsWith('data:image/'),'No thumbnail');
   const card=$(`[data-kind="${saved.id}"]`);assert(card,'No custom board in catalog');card.click();
   await wait(()=>testCircuit.customBoards?.some(b=>b.id===saved.id));
   assert($('#design-scene image'),'Placed board has no photograph');
   const part=testCircuit.parts.at(-1);assert($(`[data-contact-layer] [data-contact="${part.uid}"][data-pin="GND"]`),'No usable contact');
   $('[data-action=schematic]').click();assert(!$('#design-scene image')&&!$(`[data-kind="${saved.id}"]`),'Photo board leaked into Schematic');assert($('[data-action=import-photo]').hidden,'Import available in Schematic');
   $('[data-action=pcb]').click();assert(!$('#design-scene image'),'Photo board leaked into PCB');
   $('[data-action=breadboard]').click();assert($('#design-scene image'),'Returning to Breadboard lost the photo');
  }
  $('[data-action=import-photo]').click();await wait(()=>$('.photo-ai-dialog[open]'));$('[data-original]').click();await wait(()=>$('.photo-board-dialog[open]:not(.photo-ai-dialog)'));$('.photo-board-dialog input[name=boardName]').value='';$('.photo-board-dialog button[value=cancel]').click();await wait(()=>!$('.photo-board-dialog'));
  assert(!testErrors.length,testErrors.join('\n'));
  window.photoTestResult='PASS: photo import, automatic thumbnail, contacts, rotation, placement, embedded persistence, Breadboard-only scope and cancel in dark/light.';
 }catch(e){window.photoTestResult='FAIL: '+e.stack;}
 const result=document.createElement('pre');result.id='photo-result';result.textContent=photoTestResult;document.body.append(result);
})();
