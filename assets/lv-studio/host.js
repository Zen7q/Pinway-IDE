import init,{pinway_request} from './lv-studio.js';
const send=(event,extra={})=>parent.postMessage({channel:'pinway-lvgl',event,...extra},location.origin);
window.pinwayHostAction=event=>send(event);
window.addEventListener('error',event=>send('error',{message:event.message||'LVGL editor error'}));
window.addEventListener('unhandledrejection',event=>send('error',{message:String(event.reason)}));
const originalError=console.error.bind(console);console.error=(...args)=>{originalError(...args);send('error',{message:args.map(String).join(' ')});};
window.addEventListener('contextmenu',event=>event.preventDefault());
try{
 await init();
 window.pinwayRequest=value=>JSON.parse(pinway_request(JSON.stringify(value)));
 const started=Date.now();
 const ready=()=>{try{window.pinwayRequest({op:'state'});send('ready');}catch(error){if(Date.now()-started<30000)setTimeout(ready,50);else send('error',{message:String(error)});}};ready();
}catch(error){if(!String(error).includes('Using exceptions for control flow')){document.querySelector('#loading').textContent='Display editor could not start: '+error;send('error',{message:String(error)});}}
