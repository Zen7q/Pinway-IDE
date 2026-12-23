import {cppLanguage} from '@codemirror/lang-cpp';
import {cppTypes} from '../web/bindings.mjs';

// Discovery only: local declarations never become firmware globals implicitly.
export function scanLocalVariables(source){
 const tree=cppLanguage.parser.parse(source),locals=[];
 const text=n=>source.slice(n.from,n.to),children=n=>{const out=[];for(let c=n.firstChild;c;c=c.nextSibling)out.push(c);return out;};
 let conditional=0;const excluded=[];
 for(const line of source.matchAll(/[^\n]*(?:\n|$)/g)){
  if(/^\s*#\s*(if|ifdef|ifndef)\b/.test(line[0]))conditional++;
  if(conditional>0)excluded.push([line.index,line.index+line[0].length]);
  if(/^\s*#\s*endif\b/.test(line[0]))conditional=Math.max(0,conditional-1);
 }
 const hidden=n=>excluded.some(([a,b])=>n.from>=a&&n.from<b);
 for(let fn=tree.topNode.firstChild;fn;fn=fn.nextSibling){
  if(fn.name!=='FunctionDefinition'||hidden(fn))continue;
  const parts=children(fn),signature=parts.find(n=>n.name==='FunctionDeclarator'),body=parts.find(n=>n.name==='CompoundStatement');
  const name=signature?.firstChild;if(name?.name!=='Identifier'||!body)continue;
  const scope=text(name);
  const visit=node=>{
   if(node.name==='FunctionDefinition'||node.name==='LambdaExpression')return;
   if(node.name==='Declaration'&&!hidden(node)){
    const members=children(node),typeNode=members.find(n=>['PrimitiveType','SizedTypeSpecifier','TypeIdentifier'].includes(n.name));
    const cppType=typeNode&&text(typeNode).replace(/\s+/g,' '),type=cppTypes[cppType];
    if(type)for(const item of members.filter(n=>n.name==='InitDeclarator')){
     const identifier=item.firstChild;if(identifier?.name!=='Identifier')continue;
     const initial=identifier.nextSibling;
     const literal=initial?text(initial).trim().replace(/^\{\s*([\s\S]*?)\s*\}$/,'$1'):'';
     let value=type.type==='boolean'?false:type.type==='text'?'':0,known=!initial;
     if(type.type==='text'&&/^"(?:\\.|[^"\\])*"$/.test(literal))try{value=JSON.parse(literal);known=true;}catch{}
     if(type.type==='boolean'&&/^(true|false)$/.test(literal)){value=literal==='true';known=true;}
     if(type.type==='number'&&/^[+-]?(?:0[xX][\da-fA-F]+|\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[uUlLfF]*$/.test(literal)){
      value=/^[+-]?0[xX]/.test(literal)?Number(literal.replace(/[uUlL]+$/,'')):Number(literal.replace(/[uUlLfF]+$/,''));known=Number.isFinite(value);
     }
     const direct=node.parent===body,single=members.filter(n=>n.name==='InitDeclarator').length===1;
     const simple=!/[\/]/.test(text(node))&&members.every(n=>['PrimitiveType','SizedTypeSpecifier','TypeIdentifier','InitDeclarator','const','constexpr','volatile','static',','].includes(n.name));
     const canPrepare=direct&&single&&simple&&known&&!members.some(n=>n.name==='constexpr')&&type.type!=='text';
     locals.push({canPrepare,literal,functionFrom:fn.from,volatile:members.some(n=>n.name==='volatile'),name:text(identifier),scope,qualifiedName:scope+'() → '+text(identifier),cppType,type:type.type,value:known?value:null,initialKnown:known,readonly:members.some(n=>n.name==='const'||n.name==='constexpr'),line:source.slice(0,identifier.from).split('\n').length,from:identifier.from,to:identifier.to,declarationFrom:node.from,declarationTo:node.to,storage:'local'});
    }
   }
   for(const child of children(node))visit(child);
  };
  visit(body);
 }
 return locals;
}

export function prepareLocalVariable(source,entry){
 const local=scanLocalVariables(source).find(v=>v.from===entry.from&&v.name===entry.name&&v.scope===entry.scope);
 if(!local||!local.canPrepare)throw Error('Цю змінну потрібно підготувати вручну в Code.');
 const used=new Set(source.match(/[A-Za-z_]\w*/g)||[]),stem=('pw_'+local.scope+'_'+local.name).slice(0,55);let name=stem,index=2;
 while(used.has(name))name=stem+'_'+index++;
 const qualifiers=(local.readonly?'const ':'')+(local.volatile?'volatile ':'');
 const declaration=`${qualifiers}${local.cppType} ${name} = ${local.literal||'0'};\n`;
 const alias=`auto& ${local.name} = ::${name};`;
 const edits=[{from:local.declarationFrom,to:local.declarationTo,insert:alias},{from:local.functionFrom,to:local.functionFrom,insert:declaration}].sort((a,b)=>b.from-a.from);
 let proposed=source;for(const edit of edits)proposed=proposed.slice(0,edit.from)+edit.insert+proposed.slice(edit.to);
 return {name,before:source,after:proposed,local};
}
