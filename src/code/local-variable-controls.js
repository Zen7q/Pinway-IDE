export function appendLocalVariables(parent,locals,prepare,{open=false}={}){
 if(!locals.length)return;
 const details=document.createElement('details');details.className='workspace-local-variables';details.open=open;
 const summary=document.createElement('summary');summary.textContent='Локальні змінні';const count=document.createElement('span');count.textContent=' · '+locals.length;count.setAttribute('translate','no');summary.append(count);details.append(summary);
 for(const local of locals){
  const row=document.createElement('div'),name=document.createElement('strong'),type=document.createElement('small'),button=document.createElement('button'),hint=document.createElement('p');
  name.textContent=local.qualifiedName;name.setAttribute('translate','no');type.textContent=local.cppType+' · L'+local.line;type.setAttribute('translate','no');
  button.type='button';button.textContent='Підготувати для панелі';button.disabled=!local.canPrepare||local.bindingCompatible===false;
  hint.textContent=local.bindingCompatible===false?'Тип змінної несумісний із компонентом.':!local.canPrepare?'Потребує ручної підготовки в Code.':'Локальна змінна існує лише під час виклику функції.';
  button.onclick=()=>void prepare(local);row.append(name,type,hint,button);details.append(row);
 }
 parent.append(details);
}
