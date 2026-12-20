import {scanCodeVariables} from '../display/code-variables.mjs';
const scalar=new Set(['bool','byte','int','unsigned','long','short','float','double','int8_t','uint8_t','int16_t','uint16_t','int32_t','uint32_t']);
const typeOf=t=>t==='bool'?'boolean':'number';
// Conservative token walk. It suggests unambiguous scalar free functions only.
// No source rewriting or C++ reflection is performed here.
export function scanCodeSymbols(source){
 const scanned=scanCodeVariables(source),warnings=[...scanned.warnings];
 const clean=source.replace(/R"([^ ()\\\t\r\n]{0,16})\([\s\S]*?\)\1"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' '));
 let conditional=0;
 const visible=clean.split('\n').map(line=>{if(/^\s*#\s*(if|ifdef|ifndef)\b/.test(line))conditional++;const skip=conditional>0||/^\s*#/.test(line);if(/^\s*#\s*endif\b/.test(line))conditional--;return skip?'':line;}).join('\n');
 const tokens=visible.match(/[A-Za-z_]\w*|\d+|[^\s]/g)||[],functions=[],ambiguous=new Set();let depth=0,start=0;
 for(let i=0;i<tokens.length;i++){
  const token=tokens[i];
  if(token==='{'){
   if(depth===0){const signature=tokens.slice(start,i),open=signature.indexOf('('),name=signature[open-1],prefix=signature.slice(0,open-1);let valid=open>1&&signature.at(-1)===')'&&/^[A-Za-z_]\w*$/.test(name)&&prefix.length===1&&(prefix[0]==='void'||scalar.has(prefix[0]));const parameters=[];
    const args=signature.slice(open+1,-1);let group=[];
    const consume=()=>{if(group.length===1&&group[0]==='void')return;if(group.length!==2||!scalar.has(group[0])||!/^[A-Za-z_]\w*$/.test(group[1])){valid=false;return;}parameters.push({name:group[1],cppType:group[0],type:typeOf(group[0])});};
    for(const t of args){if(t===','){consume();group=[];}else group.push(t);}if(group.length)consume();
    if(valid&&!['setup','loop'].includes(name)){if(functions.some(f=>f.name===name))ambiguous.add(name);functions.push({name,kind:'function',cppType:prefix[0],parameters});}
   }depth++;
  }else if(token==='}'){depth--;if(depth===0)start=i+1;}else if(token===';'&&depth===0)start=i+1;
 }
 for(const name of ambiguous)warnings.push(`Перевантажена функція ${name} потребує явного адаптера.`);
 return {symbols:[...scanned.variables.map(v=>({...v,kind:'variable'})),...functions.filter(f=>!ambiguous.has(f.name))],warnings};
}
