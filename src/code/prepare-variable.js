import {prepareLocalVariable} from './local-variables.mjs';
// All writes are delegated to the IDE's guarded Code buffer transaction.
export async function prepareVariableDialog({source,entry,commit}){
 const plan=prepareLocalVariable(source,entry),dialog=document.createElement('dialog');dialog.className='variable-prepare-dialog';
 const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
 const title=node('h2','Підготувати для панелі'),description=node('p','Змінна зберігатиме значення між викликами функції. Початкове значення задаватиметься один раз під час запуску. Локальне ім’я в коді залишиться, але посилатиметься на окрему спільну змінну.');
 const label=node('p',plan.local.qualifiedName+' → '+plan.name);label.setAttribute('translate','no');
 const grid=document.createElement('div');grid.className='variable-prepare-diff';
 for(const [caption,code]of [['Поточний Code',plan.before],['Запропонований Code',plan.after]]){const section=document.createElement('section'),pre=node('pre',code);pre.setAttribute('translate','no');section.append(node('h3',caption),pre);grid.append(section);}
 const status=node('p',''),cancel=node('button','Скасувати'),apply=node('button','Підготувати для панелі');cancel.type=apply.type='button';
 let result=null,busy=false;
 cancel.onclick=()=>dialog.close();dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 apply.onclick=async()=>{busy=true;apply.disabled=cancel.disabled=true;try{await commit(plan);result=plan.name;dialog.close();}catch(error){status.textContent=error.message;busy=false;apply.disabled=cancel.disabled=false;}};
 dialog.append(title,label,description,grid,status,cancel,apply);document.body.append(dialog);dialog.showModal();
 return await new Promise(resolve=>dialog.addEventListener('close',()=>{dialog.remove();resolve(result);},{once:true}));
}
