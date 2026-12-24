(async () => {
  const $ = id => document.getElementById(id);
  const assert = (ok, message) => {if(!ok)throw Error(message);};
  const wait = async predicate => {for(let i=0;i<150;i++){if(predicate())return;await new Promise(r=>setTimeout(r,25));}throw Error('UI timeout');};
  const check = () => {
    const header=document.querySelector('.chrome').getBoundingClientRect();
    assert(header.top===0&&header.height<=56.1,'Header is no longer a single row');
    assert(document.documentElement.scrollWidth<=innerWidth,'Window controls overflow the viewport');
    for(const id of ['application-menu','window-minimize','window-maximize','window-close']){
      const el=$(id),rect=el.getBoundingClientRect();
      assert(rect.width>0&&rect.height>0&&getComputedStyle(el).visibility==='visible',id+' is hidden');
      assert(rect.left>=0&&rect.right<=innerWidth&&rect.bottom<=header.bottom,id+' is clipped');
      assert(el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),id+' cannot receive pointer input');
    }
  };
  try {
    await wait(()=>$('caption').textContent&&$('window-close'));
    for(const theme of ['dark','light']){
      document.documentElement.dataset.theme=theme;
      check();
      for(const workspace of ['build','display','web','code']){
        $('workspace-toggle').click();document.querySelector(`[data-workspace="${workspace}"]`).click();
        await wait(()=>$('workspace-toggle').querySelector('span').textContent.toLowerCase().endsWith(workspace));
        check();
      }
    }
    $('window-maximize').click();await wait(()=>document.documentElement.hasAttribute('data-maximized'));
    $('window-maximize').click();await wait(()=>!document.documentElement.hasAttribute('data-maximized'));
    $('home').click();await wait(()=>!$('welcome').hidden);check();
    assert(!testErrors.length,testErrors.join('\n'));
    document.body.dataset.chromeResult='pass';
    document.body.dataset.chromeReport='One header, Code/Build/Display/Web/Home, both themes, accessible window controls, maximize/restore';
  } catch(error){document.body.dataset.chromeResult='fail';document.body.dataset.chromeReport=error.stack;}
})();
