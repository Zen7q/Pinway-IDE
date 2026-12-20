import {scanCodeVariables} from '../display/code-variables.mjs';
import {cppTypes} from './bindings.mjs';
const scalar=new Set(Object.keys(cppTypes));
const typeOf=t=>cppTypes[t]?.type;
// Conservative token walk. It suggests unambiguous scalar free functions only.
// No source rewriting or C++ reflection is performed here.
export function scanCodeSymbols(source){
 const scanned=scanCodeVariables(source),warnings=[...scanned.warnings];
 const clean=source.replace(/R"([^ ()\\\t\r\n]{0,16})\([\s\S]*?\)\1"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' '));
 let conditional=0;
 const visible=clean.split('\n').map(line=>{if(/^\s*#\s*(if|ifdef|ifndef)\b/.test(line))conditional++;const skip=conditional>0||/^\s*#/.test(line);if(/^\s*#\s*endif\b/.test(line))conditional--;return skip?' '.repeat(line.length):line;}).join('\n');
 for(const m of source.matchAll(/\b(const\s+)?String\s+([A-Za-z_]\w*)\s*(?:=\s*("(?:\\.|[^"\\])*"))?\s*;/g)){
  if(!visible.slice(m.index,m.index+m[0].indexOf('String')+6).includes('String'))continue;
  let depth=0;for(const c of visible.slice(0,m.index)){if(c==='{')depth++;if(c==='}')depth--;}if(depth)continue;
  try{const value=m[3]?JSON.parse(m[3]):'';scanned.variables.push({name:m[2],cppType:'String',type:'text',value,readonly:!!m[1],source:'code'});}catch{warnings.push(`Текстова змінна ${m[2]} потребує ручної перевірки початкового значення.`);}
 }
 const tokens=visible.match(/[A-Za-z_]\w*|\d+|[^\s]/g)||[],functions=[],ambiguous=new Set();let depth=0,start=0;
 for(let i=0;i<tokens.length;i++){
  const token=tokens[i];
  if(token==='{'){
   if(depth===0){const signature=tokens.slice(start,i),open=signature.indexOf('('),name=signature[open-1],prefix=signature.slice(0,open-1),resultType=prefix.join(' ');let valid=open>1&&signature.at(-1)===')'&&/^[A-Za-z_]\w*$/.test(name)&&(resultType==='void'||scalar.has(resultType));const parameters=[];
    const args=signature.slice(open+1,-1);let group=[];
    const consume=()=>{if(group.length===1&&group[0]==='void')return;const cppType=group.slice(0,-1).join(' '),name=group.at(-1);if(group.length<2||!scalar.has(cppType)||!/^[A-Za-z_]\w*$/.test(name)){valid=false;return;}parameters.push({name,cppType,type:typeOf(cppType)});};
    for(const t of args){if(t===','){consume();group=[];}else group.push(t);}if(group.length)consume();
    if(valid&&!['setup','loop'].includes(name)){if(functions.some(f=>f.name===name))ambiguous.add(name);functions.push({name,kind:'function',cppType:resultType,parameters});}
   }depth++;
  }else if(token==='}'){depth--;if(depth===0)start=i+1;}else if(token===';'&&depth===0)start=i+1;
 }
 for(const name of ambiguous)warnings.push(`Перевантажена функція ${name} потребує явного адаптера.`);
 return {symbols:[...scanned.variables.map(v=>({...v,kind:'variable'})),...functions.filter(f=>!ambiguous.has(f.name))],warnings};
}
