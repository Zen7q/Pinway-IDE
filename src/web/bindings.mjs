export const identifier = value => typeof value==='string'&&/^[A-Za-z_]\w{0,62}$/.test(value);
export const cppTypes = {
 String:{type:'text'},
 bool:{type:'boolean'},byte:{type:'number',min:0,max:255,integer:true},uint8_t:{type:'number',min:0,max:255,integer:true},int8_t:{type:'number',min:-128,max:127,integer:true},
 uint16_t:{type:'number',min:0,max:65535,integer:true},int16_t:{type:'number',min:-32768,max:32767,integer:true},
 uint32_t:{type:'number',min:0,max:4294967295,integer:true},int32_t:{type:'number',min:-2147483648,max:2147483647,integer:true},
 int:{type:'number',min:-2147483648,max:2147483647,integer:true},unsigned:{type:'number',min:0,max:4294967295,integer:true},
 'unsigned int':{type:'number',min:0,max:4294967295,integer:true},'unsigned long':{type:'number',min:0,max:4294967295,integer:true},'unsigned short':{type:'number',min:0,max:65535,integer:true},
 long:{type:'number',min:-2147483648,max:2147483647,integer:true},short:{type:'number',min:-32768,max:32767,integer:true},
 float:{type:'number',min:-3.4028234e38,max:3.4028234e38},double:{type:'number',min:-Number.MAX_VALUE,max:Number.MAX_VALUE}
};
export function typedSymbol(symbol){return {...cppTypes[symbol.cppType],...symbol};}
export function matches(value,symbol){
 const s=typedSymbol(symbol);
 return s.type==='boolean'?typeof value==='boolean':s.type==='text'?typeof value==='string'&&value.length<=1000:
  s.type==='number'&&typeof value==='number'&&Number.isFinite(value)&&(!s.integer||Number.isInteger(value))&&(s.min===undefined||value>=s.min)&&(s.max===undefined||value<=s.max);
}
export function mergeSymbols(discovered,manual=[]){
 const names=new Set(discovered.map(s=>s.name));
 return [...discovered,...manual.filter(s=>s.manual&&!names.has(s.name))];
}
export function validateManualSymbol(symbol){
 if(!identifier(symbol?.name)||!['variable','function'].includes(symbol.kind)||!Object.hasOwn(cppTypes,symbol.cppType)&&symbol.cppType!=='void')throw Error('Вкажи коректне ім’я й підтримуваний тип C++.');
 if(symbol.kind==='variable'&&symbol.cppType==='void')throw Error('Змінна не може мати тип void.');
 if(symbol.kind==='function'&&(!Array.isArray(symbol.parameters)||symbol.parameters.length>8||symbol.parameters.some(p=>!identifier(p.name)||!Object.hasOwn(cppTypes,p.cppType))))throw Error('Функція підтримує до 8 явно типізованих скалярних аргументів.');
 for(const s of symbol.kind==='function'?symbol.parameters:[symbol]){const t=cppTypes[s.cppType];if(s.type!==undefined&&s.type!==t.type||s.integer!==undefined&&s.integer!==t.integer||s.min!==undefined&&(!Number.isFinite(s.min)||s.min<(t.min??-Infinity))||s.max!==undefined&&(!Number.isFinite(s.max)||s.max>(t.max??Infinity)))throw Error('Тип або діапазон символу суперечить типу C++.');}
 return symbol;
}
export function argumentValue(arg,payload){
 if(arg?.source==='literal')return arg.value;
 if(arg?.source==='value')return payload;
 if(arg?.source==='x'||arg?.source==='y')return payload?.[arg.source];
 return undefined;
}
export function componentValueType(component,symbols){
 const bound=symbols.find(s=>s.name===component.binding);if(bound)return bound.type;
 if(component.kind==='toggle')return 'boolean';if(component.kind==='slider')return 'number';
 const a=component.events.change,fn=a.type==='call'?symbols.find(s=>s.kind==='function'&&s.name===a.name):null;
 if(fn){const index=a.args.findIndex(arg=>arg.source==='value');if(index>=0)return fn.parameters[index]?.type||'text';}
 return ['input','select'].includes(component.kind)?'text':'number';
}
export function actionProblems(action,component,catalog){
 if(!action||action.type==='none')return [];
 if(action.type==='gpio')return Number.isInteger(action.pin)&&action.pin>=0&&action.pin<=99&&typeof action.level==='boolean'&&(action.mode!=='value'||component.kind==='toggle')?[]:['Вкажи GPIO та рівень HIGH або LOW.'];
 const symbol=catalog.find(s=>s.name===action.name);
 if(!symbol)return ['Прив’язаний символ не знайдено. Вибери заміну.'];
 if(action.type==='set'){
  if(symbol.kind==='function'||symbol.readonly)return ['Для запису потрібна змінювана змінна.'];
  return matches(action.value,symbol)?[]:['Тип або діапазон значення несумісний зі змінною.'];
 }
 if(action.type!=='call'||symbol.kind!=='function')return ['Вибери функцію для виклику.'];
 if(!Array.isArray(action.args)||action.args.length!==symbol.parameters.length)return ['Кількість аргументів функції не збігається.'];
 const errors=[];
 action.args.forEach((a,i)=>{
  const p=typedSymbol(symbol.parameters[i]);
  if(a.source==='literal'){if(!matches(a.value,p))errors.push(`Аргумент ${p.name}: несумісний тип або діапазон.`);}
  else if(a.source==='value'&&['slider','input','select','toggle'].includes(component.kind)){
   const bound=catalog.find(s=>s.name===component.binding),actual=component.kind==='toggle'?'boolean':component.kind==='slider'?'number':bound?.type||p.type;
   if(actual!==p.type||p.type==='number'&&(component.min<(p.min??-Infinity)||component.max>(p.max??Infinity)||p.integer&&(!Number.isInteger(component.step)||!Number.isInteger(component.min))))errors.push(`Аргумент ${p.name}: значення компонента несумісне з типом функції.`);
   if(p.type==='boolean'&&component.kind!=='toggle')errors.push(`Аргумент ${p.name}: для bool використай перемикач.`);
   if(component.kind==='select'&&p.type==='number'&&component.options.some(v=>!String(v).trim()||!matches(Number(v),p)))errors.push(`Аргумент ${p.name}: варіанти списку мають бути числами відповідного типу.`);
  }else if(['x','y'].includes(a.source)&&component.kind==='joystick'){
   if(p.type!=='number'||component.min<(p.min??-Infinity)||component.max>(p.max??Infinity))errors.push(`Аргумент ${p.name}: діапазон джойстика несумісний.`);
  }else errors.push(`Аргумент ${p.name}: вибери доступне джерело значення.`);
 });
 return errors;
}
export function previewEvent(component,event,payload,values,symbols){
 const next={...values},messages=[],action=component.events[event],reject=text=>({values:{...values},messages:Array.isArray(text)?text:[text],accepted:false});
 if(event==='change'&&component.kind==='slider'&&(!Number.isFinite(payload)||payload<component.min||payload>component.max))return reject('Значення не відповідає прив’язці.');
 if(event==='change'&&component.kind==='select'){
  const numeric=componentValueType(component,symbols)==='number';
  if(!component.options.some(v=>numeric?Number(v)===payload:v===payload))return reject('Значення не відповідає прив’язці.');
 }
 let binding;
 if(event==='change'&&component.binding&&['toggle','slider','input','select'].includes(component.kind)){
  binding=symbols.find(s=>s.name===component.binding);
  if(!binding||binding.readonly||binding.kind==='function'||!matches(payload,binding))return reject('Значення не відповідає прив’язці.');
 }
 const errors=actionProblems(action,component,symbols);if(errors.length)return reject(errors);
 if(action?.type==='call'){
  const fn=symbols.find(s=>s.name===action.name),args=action.args.map(a=>argumentValue(a,payload));
  if(args.some((value,i)=>!matches(value,fn.parameters[i])))return reject('Аргументи події не відповідають типам функції.');
  messages.push(`Симуляція ${action.name}(${args.map(a=>JSON.stringify(a)).join(', ')}). C++ у прев’ю не виконується.`);
 }
 // Match firmware: preflight the complete command before any simulated write.
 if(binding)next[binding.name]=payload;
 if(action?.type==='set')next[action.name]=action.value;
 if(action?.type==='gpio')messages.push(`Симуляція GPIO ${action.pin} → ${(action.mode==='value'?payload:action.level)?'HIGH':'LOW'}.`);
 return {values:next,messages,accepted:true};
}
