export const identifier = value => typeof value==='string'&&/^[A-Za-z_]\w{0,62}$/.test(value);
export const cppTypes = {
 bool:{type:'boolean'},byte:{type:'number',min:0,max:255,integer:true},uint8_t:{type:'number',min:0,max:255,integer:true},int8_t:{type:'number',min:-128,max:127,integer:true},
 uint16_t:{type:'number',min:0,max:65535,integer:true},int16_t:{type:'number',min:-32768,max:32767,integer:true},
 uint32_t:{type:'number',min:0,max:4294967295,integer:true},int32_t:{type:'number',min:-2147483648,max:2147483647,integer:true},
 int:{type:'number',min:-32768,max:32767,integer:true},unsigned:{type:'number',min:0,max:65535,integer:true},
 long:{type:'number',min:-2147483648,max:2147483647,integer:true},short:{type:'number',min:-32768,max:32767,integer:true},
 float:{type:'number',min:-3.4028234e38,max:3.4028234e38},double:{type:'number',min:-3.4028234e38,max:3.4028234e38}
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
 return symbol;
}
export function argumentValue(arg,payload){
 if(arg?.source==='literal')return arg.value;
 if(arg?.source==='value')return payload;
 if(arg?.source==='x'||arg?.source==='y')return payload?.[arg.source];
 return undefined;
}
export function actionProblems(action,component,catalog){
 if(!action||action.type==='none')return [];
 if(action.type==='gpio')return Number.isInteger(action.pin)&&action.pin>=0&&action.pin<=99&&typeof action.level==='boolean'?[]:['Вкажи GPIO та рівень HIGH або LOW.'];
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
   if(component.kind==='toggle'?p.type!=='boolean':component.kind==='input'||component.kind==='select'?p.type!=='text':p.type!=='number'||component.min<(p.min??-Infinity)||component.max>(p.max??Infinity)||p.integer&&(!Number.isInteger(component.step)||!Number.isInteger(component.min)))errors.push(`Аргумент ${p.name}: значення компонента несумісне з типом функції.`);
  }else if(['x','y'].includes(a.source)&&component.kind==='joystick'){
   if(p.type!=='number'||component.min<(p.min??-Infinity)||component.max>(p.max??Infinity))errors.push(`Аргумент ${p.name}: діапазон джойстика несумісний.`);
  }else errors.push(`Аргумент ${p.name}: вибери доступне джерело значення.`);
 });
 return errors;
}
export function previewEvent(component,event,payload,values,symbols){
 const next={...values},messages=[],action=component.events[event];
 if(event==='change'&&component.binding){const s=symbols.find(s=>s.name===component.binding);if(s&&!s.readonly&&s.kind!=='function'&&matches(payload,s))next[s.name]=payload;else messages.push('Значення не відповідає прив’язці.');}
 const errors=actionProblems(action,component,symbols);if(errors.length)return {values:next,messages:errors};
 if(action?.type==='set')next[action.name]=action.value;
 if(action?.type==='call'){
  const fn=symbols.find(s=>s.name===action.name),args=action.args.map(a=>argumentValue(a,payload));
  if(args.some((value,i)=>!matches(value,fn.parameters[i])))messages.push('Аргументи події не відповідають типам функції.');
  else messages.push(`Симуляція ${action.name}(${args.map(a=>JSON.stringify(a)).join(', ')}). C++ у прев’ю не виконується.`);
 }
 if(action?.type==='gpio')messages.push(`Симуляція GPIO ${action.pin} → ${action.level?'HIGH':'LOW'}.`);
 return {values:next,messages};
}
