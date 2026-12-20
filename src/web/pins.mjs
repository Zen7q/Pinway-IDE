export function pinClaims(code,display,circuit,symbols=[]){
 const out=[],values=new Map(symbols.filter(s=>s.kind!=='function'&&Number.isInteger(s.value)).map(s=>[s.name,s.value]));
 const clean=code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>' '.repeat(m.length));
 for(const match of clean.matchAll(/\bpinMode\s*\(\s*(\d+|[A-Za-z_]\w*)\s*,\s*(INPUT|OUTPUT|INPUT_PULLUP|INPUT_PULLDOWN)\s*\)/g)){const pin=/^\d+$/.test(match[1])?Number(match[1]):values.get(match[1]);if(Number.isInteger(pin))out.push({pin,source:'Code',reserved:match[2]!=='OUTPUT',label:`Code pinMode(${match[1]}, ${match[2]})`});}
 for(const [name,pin]of Object.entries(display?.hardware?.pins||{}))if(Number.isInteger(pin)&&pin>=0)out.push({pin,source:'Display',reserved:true,label:'Display '+name});
 for(const p of display?.pages||[])for(const e of p.elements||[])if(e.action?.type==='gpio')out.push({pin:e.action.pin,source:'Display',reserved:false,label:'Display '+e.name});
 const boards=new Set((circuit?.parts||[]).filter(p=>/board|arduino|esp32|esp8266|nodemcu/i.test(p.kind+' '+p.label)).map(p=>p.uid));
 for(const link of circuit?.links||[])for(const ref of [link.a,link.b])if(boards.has(ref?.part)){const m=String(ref.pin).match(/^(?:GPIO|IO|D)?(\d+)$/i);if(m)out.push({pin:Number(m[1]),source:'Build',reserved:false,label:'Build '+ref.pin});}
 return out;
}
export function gpioIssues(doc,board,claims=[]){
 const result=[],shared=new Set(doc.sharedPins||[]);
 const valid=pin=>/^esp8266:/.test(board)?[0,1,2,3,4,5,12,13,14,15,16].includes(pin):/esp32c3/i.test(board)?pin>=0&&pin<=10||pin>=18&&pin<=21:/esp32s3/i.test(board)?pin>=0&&pin<=21||pin>=35&&pin<=48:pin>=0&&pin<=5||pin>=12&&pin<=19||pin>=21&&pin<=23||pin>=25&&pin<=27||pin>=32&&pin<=33;
 for(const page of doc.pages)for(const e of page.blocks)for(const a of Object.values(e.events))if(a.type==='gpio'){
  const add=(text,severity='critical')=>result.push({page:page.id,component:e.id,code:'gpio-conflict',text,severity});
  if(!valid(a.pin)){add(`GPIO ${a.pin} недоступний для виходу в цьому профілі. Вибери інший контакт.`);continue;}
  const conflicts=claims.filter(c=>c.pin===a.pin);for(const claim of conflicts)if(claim.reserved||!shared.has(a.pin))add(`GPIO ${a.pin} зайнятий: ${claim.label}. ${claim.reserved?'Вибери інший контакт або зміни налаштування джерела.':'Підтверди спільне використання або вибери інший контакт.'}`);
  if([0,2,12,15].includes(a.pin))add(`GPIO ${a.pin} може впливати на завантаження плати. Перевір схему й документацію модуля.`,'warning');
 }
 return result;
}
