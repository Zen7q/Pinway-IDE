// Browser integration harness: serves the actual UI with an in-memory native API.
// Run: node tests/display-harness.cjs, then open http://127.0.0.1:8467.
// No Arduino process, user files or device ports are accessed.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const addons=Object.fromEntries(['build','display','web'].map(id=>[id,{javascript:fs.readFileSync(path.join(root,'.toolchain/addons',id,'workspace.js'),'utf8'),css:fs.readFileSync(path.join(root,'.toolchain/addons',id,'workspace.css'),'utf8')}]));
const mock=`
if(new URLSearchParams(location.search).has('windows'))document.documentElement.dataset.windows='';

document.querySelector('#toolbar').before(document.querySelector('.zoom-controls'));
window.testErrors=[];addEventListener('error',e=>testErrors.push(e.message));addEventListener('unhandledrejection',e=>testErrors.push(String(e.reason)));
const stores=JSON.parse(localStorage.getItem('test-display-store')||'{}');
window.testCalls=[];window.testChoice=2;window.testProject='/test/'+(new URLSearchParams(location.search).get('project')||'One');window.testSubscriber=null;
const packageFlags={esp32:false};
const customLibraries={};
const packageState=()=>({version:'0.3.0',onboarded:!new URLSearchParams(location.search).has('setup'),packs:['arduino','esp32'].map(id=>({id,name:id,description:'Package '+id,required:id==='arduino',installed:id==='arduino'||packageFlags[id]}))});
const addonBundles=${JSON.stringify(addons)};
const code='void setup() {}\\nvoid loop() {}\\n';
let windowMaximized=false;
const testChrome=new URLSearchParams(location.search).has('windows')?{
 async minimize(){testCalls.push({action:'windowMinimize'});},async toggleMaximize(){windowMaximized=!windowMaximized;testCalls.push({action:'windowMaximize'});},async close(){testCalls.push({action:'windowClose'});},async isMaximized(){return windowMaximized;},async scaleFactor(){return devicePixelRatio;},async onResized(){},async startDragging(){testCalls.push({action:'windowDrag'});}
}:null;
window.pinway={chrome:testChrome,subscribe(fn){testSubscriber=fn;},async call(action,p){testCalls.push({action,p});
 if(action==='packs')return packageState();
 if(action==='packInstall'||action==='packRemove'){packageFlags[p]=action==='packInstall';return packageState();}
 if(action==='packModule')return addonBundles[p];
 if(action==='updateCheck')return {current:'0.3.0',version:'0.4.0',published:true,available:new URLSearchParams(location.search).has('update')};
 if(action==='finishSetup'||action==='updateInstall')return null;
 const project=()=>({root:testProject,primary:testProject+'/Main.ino',selected:testProject+'/Main.ino',name:testProject.split('/').pop()});
 if(action==='state')return {profiles:[],recent:[],templates:[],recovery:{primary:testProject+'/Main.ino',tabs:[],drafts:{}}};
 if(action==='reopen') {testProject=p.slice(0,p.lastIndexOf('/'));return project();}
 if(action==='select') {testProject='/test/Two';return project();}
 if(action==='close')return null;
 if(action==='list'||action==='children')return [{name:'Main.ino',path:testProject+'/Main.ino',editable:true,folder:false}];
 if(action==='files')return [];
 if(action==='read')return code;
 if(action==='ports')return [];
 if(action==='catalog'||action==='search')return [];
 if(action==='installed')return {...customLibraries};
 if(action==='importLibrary'){customLibraries.PinwayLocalQA='1.0.0';return true;}
 if(action==='upgradeLibraries'){for(const name of Object.keys(customLibraries))customLibraries[name]='1.1.0';return null;}
 if(action==='refreshLibraries'){if(new URLSearchParams(location.search).has('offline'))throw Error('offline');return null;}
 if(action==='designer'){
  if(p.op==='photoLibrary')return window.testPhotoBoards||[];
  if(p.op==='photoImport')return {name:'Test board',image:'data:image/png;base64,${fs.readFileSync(path.join(root,'assets/Pinway.png')).toString('base64')}'};
  if(p.op==='photoGenerate')return {image:'data:image/png;base64,${fs.readFileSync(path.join(root,'assets/Pinway.png')).toString('base64')}',generated:true};
  if(p.op==='photoSave'){(window.testPhotoBoards||=[]).push(structuredClone(p.board));return testPhotoBoards;}
  if(!new URLSearchParams(location.search).has('contactchecks')&&!new URLSearchParams(location.search).has('photochecks'))return p.op==='library'?[]:p.op==='inspect'?{nets:[]}:null;
  const poses=(x,y)=>Object.fromEntries(['breadboard','schematic','pcb'].map(m=>[m,{x,y,angle:0}]));
  const definition=(kind,title,pins)=>({kind,title,group:'Test',prefix:kind==='resistor'?'R':'D',shapes:Object.fromEntries(['breadboard','schematic','pcb'].map(m=>[m,{width:80,height:60,terminals:pins.map((id,n)=>({id,x:n*80,y:30,bus:''}))}]))});
  const ref=(part,pin)=>({part,pin});
  window.testCircuit ||= {format:'pinway.design/1',board:{x:600,y:400},parts:[{uid:'r',kind:'resistor',label:'R1',value:220,tint:'#ee786c',poses:poses(200,100)},{uid:'led',kind:'led',label:'D1',value:1000,tint:'#ee786c',poses:poses(400,100)},{uid:'extra',kind:'led',label:'D2',value:1000,tint:'#ee786c',poses:poses(200,270)}],links:[{uid:'one',a:ref('r','1'),b:ref('led','A'),tint:'#ef816e'},{uid:'two',a:ref('r','2'),b:ref('led','K'),tint:'#7aaee0'}],routing:{}};
  if(p.op==='library')return [definition('resistor','Resistor',['1','2']),definition('led','LED',['A','K'])];
  if(p.op==='projectLoad')return structuredClone(testCircuit);
  if(p.op==='projectSave'){window.testCircuit=structuredClone(p.circuit);return null;}
  if(p.op==='inspect')return {nets:p.circuit.links.map(l=>[l.a,l.b])};
  return null;
 }
 if(action==='display'||action==='web'){const key=action+':'+p.root;if(p.op==='load')return structuredClone(stores[key]||null);stores[key]=structuredClone(p.document);localStorage.setItem('test-display-store',JSON.stringify(stores));return null;}
 if(action==='dirtyPrompt')return testChoice;
 return null;
}};
`;
http.createServer((req,res)=>{
 let request=new URL(req.url,'http://localhost'),url=request.pathname;
 if(url==='/Pinway.png'){res.setHeader('Content-Type','image/png');res.end(fs.readFileSync(path.join(root,'assets/Pinway.png')));return;}
 if(url==='/installation-checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/installation-browser-checks.js')));return;}
 if(url==='/libraries-checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/libraries-browser-checks.js')));return;}
 if(url==='/settings-checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/settings-preview-browser-checks.js')));return;}
 if(url==='/window-checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/window-chrome-browser-checks.js')));return;}
 if(url==='/layout-checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/workspace-layout-browser-checks.js')));return;}
 if(url==='/web-editor-checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/web-editor-browser-checks.js')));return;}
 if(url==='/checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/display-browser-checks.js')));return;}
 if(url==='/photo-checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/designer-photos-browser-checks.js')));return;}
 if(url==='/contact-checks.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(root,'tests/designer-contacts-browser-checks.js')));return;}
 if(url==='/mock.js'){res.setHeader('Content-Type','text/javascript');res.end(mock);return;}
 if(url==='/'){res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.join(root,'src/index.html'),'utf8').replace('<html lang="uk">',request.searchParams.has('windows')?'<html lang="uk" data-host="tauri" data-windows>':request.searchParams.has('studio')?'<html lang="uk" data-host="tauri" data-macos>':'<html lang="uk">').replace('<script defer src="ui.bundle.js"></script>','<script defer src="mock.js"></script><script defer src="ui.bundle.js"></script>').replace('</body>', request.searchParams.has('librarychecks')?'<script defer src="libraries-checks.js"></script></body>':request.searchParams.has('settingschecks')?'<script defer src="settings-checks.js"></script></body>':request.searchParams.has('windowchecks')?'<script defer src="window-checks.js"></script></body>':request.searchParams.has('webchecks')?'<script defer src="web-editor-checks.js"></script></body>':request.searchParams.has('photochecks')?'<script defer src="photo-checks.js"></script></body>':request.searchParams.has('contactchecks')?'<script defer src="contact-checks.js"></script></body>':request.searchParams.has('layoutchecks')?'<script defer src="layout-checks.js"></script></body>':request.searchParams.has('checks')?'<script defer src="installation-checks.js"></script></body>':'</body>'));return;}
 const file=path.join(root,'src',url);if(!file.startsWith(root+'/src/')||!fs.existsSync(file)){res.statusCode=404;res.end();return;}
 res.setHeader('Content-Type',url.endsWith('.css')?'text/css':url.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(fs.readFileSync(file));
}).listen(8467,'127.0.0.1',()=>console.log('Display harness: http://127.0.0.1:8467'));
