(async()=>{
 const $=id=>document.getElementById(id),assert=(ok,message)=>{if(!ok)throw Error(message);};
 const wait=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('UI timeout');};
 try{
  await wait(()=>$('caption').textContent&&testCalls.some(c=>c.action==='refreshLibraries'));
  $('libraries-view').click();await wait(()=>$('library-status').textContent&&!$('import-library').disabled);
  assert(!$('refresh-index'),'Obsolete sidebar refresh button remains');
  for(const id of ['query','import-library']){const a=$(id).getBoundingClientRect(),b=$('sidebar').getBoundingClientRect();assert(a.left>=b.left&&a.right<=b.right,id+' overflows sidebar');}
  $('import-library').click();document.querySelector('[data-import-library=zip]').click();
  await wait(()=>$('library-results').textContent.includes('PinwayLocalQA'));
  $('query').value='PinwayLocal';$('library-search').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
  await wait(()=>!$('import-library').disabled);assert($('library-results').textContent.includes('PinwayLocalQA'),'Custom library disappears from search');
  $('settings-view').click();document.querySelector('[data-settings-tab=libraries]').click();
  $('settings-upgrade-libraries').click();assert($('upgrade-libraries-dialog').open,'Bulk update has no confirmation');
  $('upgrade-libraries-dialog').querySelector('[value=cancel]').click();await wait(()=>!$('upgrade-libraries-dialog').open);
  assert(!testCalls.some(c=>c.action==='upgradeLibraries'),'Canceled bulk update ran');
  $('settings-upgrade-libraries').click();$('upgrade-libraries-dialog').querySelector('[value=upgrade]').click();
  await wait(()=>testCalls.some(c=>c.action==='upgradeLibraries')&&!$('settings-upgrade-libraries').disabled);
  assert($('library-results').textContent.includes('1.1.0'),'Updated versions are stale');
  if(new URLSearchParams(location.search).has('offline'))assert($('library-catalog-status').textContent.includes('cached')||$('library-catalog-status').textContent.includes('збережена'),'Offline catalog fallback missing');
  assert(!testErrors.length,testErrors.join('\n'));document.body.dataset.librariesResult='pass';document.body.dataset.librariesReport='Startup refresh, sidebar geometry, custom import/search, bulk update cancel/confirm and refreshed versions';
 }catch(error){document.body.dataset.librariesResult='fail';document.body.dataset.librariesReport=error.stack;}
})();
