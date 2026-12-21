import {translate,validLanguage} from './i18n.mjs';
const skip='script,style,svg,textarea,pre,code,[contenteditable],.cm-editor,[translate="no"],#caption,#breadcrumb,.tree-node,.file-tab-name,.recent-row strong,#console-log,#serial-log';
const textSources=new WeakMap(),attributeSources=new WeakMap();
const attributes=['title','aria-label','placeholder'];
let language='en',observer;
function text(node) {
 if(!node.parentElement||node.parentElement.closest(skip))return;
 const current=node.nodeValue;
 let record=textSources.get(node);
 if(!record||current!==record.rendered)record={source:current,rendered:current};
 const value=translate(record.source,language);
 record.rendered=value;textSources.set(node,record);
 if(current!==value)node.nodeValue=value;
}
function attrs(el) {
 if(el.closest('[translate="no"],svg,.cm-editor'))return;
 let records=attributeSources.get(el);if(!records){records={};attributeSources.set(el,records);}
 for(const name of attributes){
  const current=el.getAttribute(name);if(current===null)continue;
  let record=records[name];if(!record||current!==record.rendered)record={source:current};
  const value=translate(record.source,language);record.rendered=value;records[name]=record;
  if(current!==value)el.setAttribute(name,value);
 }
}
function walk(root){
 if(root.nodeType===3){text(root);return;}
 if(root.nodeType!==1||root.closest(skip))return;
 attrs(root);
 for(const child of root.childNodes)walk(child);
}
export function applyLanguage(value){
 language=validLanguage(value);document.documentElement.lang=language;
 walk(document.body);
 if(!observer){
  observer=new MutationObserver(records=>{
   for(const record of records){
    if(record.type==='attributes')attrs(record.target);
    else if(record.type==='characterData')text(record.target);
    else for(const child of record.addedNodes)walk(child);
   }
  });
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
 }
 window.dispatchEvent(new CustomEvent('pinway:languagechange',{detail:language}));
}
