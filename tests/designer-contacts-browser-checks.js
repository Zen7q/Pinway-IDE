// Real SVG hit-testing regression: already-wired terminals must accept new cables.
(async()=>{
  const $=s=>document.querySelector(s);
  const wait=async fn=>{for(let i=0;i<160;i++){if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('Timed out');};
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const contact=(part,pin)=>$(`[data-contact-layer] [data-contact="${part}"][data-pin="${pin}"]`);
  const press=(part,pin)=>{
    const node=contact(part,pin),box=node.getBoundingClientRect(),x=box.x+box.width/2,y=box.y+box.height/2;
    const hit=document.elementFromPoint(x,y);
    assert(hit===node,`Occupied contact ${part}/${pin} is obscured`);
    // A mouse click must use the real topmost SVG target, not call wireTerminal directly.
    hit.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:1,clientX:x,clientY:y}));
    $('.design-viewport').dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,pointerId:1,clientX:x,clientY:y}));
  };
  try{
    await wait(()=>$('#caption')?.textContent);
    $('#workspace-toggle').click();$('[data-workspace="build"]').click();
    await wait(()=>contact('r','1'));
    // Synthetic pointer events do not establish a browser-native active pointer.
    $('.design-viewport').setPointerCapture=()=>{};
    for(const theme of ['dark','light']){
      document.documentElement.dataset.theme=theme;
      for(const mode of ['breadboard','schematic','pcb']){
        $(`[data-action="${mode}"]`).click();
        // Both sides of the resistor already have wires. Add a third to one side.
        press('extra','A');press('r','1');
        await wait(()=>window.testCircuit.links.length===3);
        assert(window.testCircuit.links.some(l=>[l.a,l.b].some(r=>r.part==='r'&&r.pin==='1')&&[l.a,l.b].some(r=>r.part==='extra')), 'Branch endpoint was not saved');
        $('[data-action="undo"]').click();await wait(()=>window.testCircuit.links.length===2);
        // Start at the occupied contact as well as ending there.
        press('r','2');press('extra','K');await wait(()=>window.testCircuit.links.length===3);
        $('[data-action="undo"]').click();await wait(()=>window.testCircuit.links.length===2);
      }
    }
    assert(!testErrors.length,testErrors.join('\n'));
    document.body.insertAdjacentHTML('beforeend','<pre id="contact-result" style="position:fixed;inset:15px;z-index:9999;background:#14352c;color:white;padding:24px">PASS: occupied resistor contacts accept third cables from either direction in all 3 views, dark/light; undo preserves original wires.</pre>');
  }catch(e){document.body.insertAdjacentHTML('beforeend','<pre id="contact-result" style="position:fixed;inset:15px;z-index:9999;background:#521b25;color:white;padding:24px"></pre>');$('#contact-result').textContent='FAIL: '+e.stack;}
})();
