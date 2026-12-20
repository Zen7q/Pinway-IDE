import {fresh,clone,canonical,validate} from './model.mjs';
// Persistence is independent from the view. The host's global Save decides when
// to write. Recovery never writes a project file by itself.
export function createWebSession({call,storage,restore=()=>true,changed=()=>{}}){
 let owner=null,doc=fresh(),base=null,saved=canonical(doc),ticket=0,queue=Promise.resolve(),undo=[],redo=[];
 const key=()=>`pinway.web.recovery:${owner}`;
 const dirty=()=>!!owner&&canonical(doc)!==saved;
 function recover(){if(!owner)return;if(dirty())storage.setItem(key(),JSON.stringify({base,doc}));else storage.removeItem(key());}
 return {
  get document(){return clone(doc);},get dirty(){return dirty();},get owner(){return owner;},
  get canUndo(){return undo.length>0;},get canRedo(){return redo.length>0;},warning:'',
  edit(change){if(!owner)throw Error('Відкрий проєкт.');const next=clone(doc);change(next);validate(next);if(canonical(next)===canonical(doc))return;undo.push(clone(doc));if(undo.length>100)undo.shift();redo=[];doc=next;recover();changed();},
  travel(back=true){const from=back?undo:redo,to=back?redo:undo;if(!from.length)return;to.push(doc);doc=from.pop();recover();changed();},
  async setProject(project){
   recover();const serial=++ticket;owner=null;doc=fresh();base=null;saved=canonical(doc);undo=[];redo=[];this.warning='';
   if(!project)return;
   const root=project.root,disk=await call('web',{op:'load',root});if(serial!==ticket)return;
   if(disk)validate(disk);owner=root;base=clone(disk);doc=disk||fresh();saved=canonical(doc);
   if(restore()){try{const raw=storage.getItem(key());if(raw){const r=JSON.parse(raw);validate(r.doc);if(canonical(r.base)===canonical(base))doc=r.doc;else this.warning='Чернетка відрізняється від документа на диску. Обидві версії збережено.';}}catch{this.warning='Не вдалося прочитати резервну чернетку. Документ на диску збережено.';}}
  },
  save(){const root=owner,value=clone(doc),stamp=ticket;
   const pending=queue.catch(()=>{}).then(async()=>{if(!root||stamp!==ticket)throw Error('Проєкт змінився перед збереженням Web.');if(canonical(value)===saved)return;validate(value);await call('web',{op:'save',root,document:value,base});if(stamp===ticket){base=value;saved=canonical(value);recover();}});queue=pending;return pending;
  },
  discardChanges(){if(owner)storage.removeItem(key());saved=canonical(doc);},
  recoverDraft(){if(!owner)return;const r=JSON.parse(storage.getItem(key()));validate(r.doc);this.edit(next=>{for(const k of Object.keys(next))delete next[k];Object.assign(next,r.doc);});this.warning='';}
 };
}
