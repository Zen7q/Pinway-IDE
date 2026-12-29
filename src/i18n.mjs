import mcpMessages from './locales/mcp.json' with {type:'json'};
import baseMessages from './locales/messages.json' with {type:'json'};
import webMessages from './locales/web.json' with {type:'json'};
const messages={...baseMessages,...webMessages,...mcpMessages};
export const languages=['en','uk','ru','es','de','fr','pt','pl','zh-CN','ja'];
export const validLanguage=value=>languages.includes(value)?value:'en';
const normalize=value=>value.trim().replace(/\s+/g,' ');
const aliases=new Map();
for(const [source,translations] of Object.entries(messages)) {
 aliases.set(normalize(source),source);
 if(translations.en&&!aliases.has(normalize(translations.en)))aliases.set(normalize(translations.en),source);
}
const prefixes=[...aliases.keys()].filter(k=>k==='Закрити'||k.endsWith(':')||k.endsWith('…')||(k.length>=12&&k.length<90)).sort((a,b)=>b.length-a.length);
const templates=Object.entries(messages).filter(([key])=>/\{\w+\}/.test(key)).map(([key,entry])=>{
 const names=[],parts=key.split(/(\{\w+\})/g),pattern=parts.map(part=>/^\{\w+\}$/.test(part)?(names.push(part.slice(1,-1)),'(.+?)'):part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('');
 return {entry,names,regex:new RegExp('^'+pattern+'$'),weight:key.replace(/\{\w+\}/g,'').length};
}).sort((a,b)=>b.weight-a.weight);
export function translate(value,locale='en') {
 const language=validLanguage(locale),key=normalize(value);
 const source=aliases.get(key);
 let result=source?(messages[source][language]||messages[source].en||key):null;
 if(result===null)for(const template of templates){const match=key.match(template.regex);if(!match)continue;const params=Object.fromEntries(template.names.map((name,i)=>[name,['advice','hint','mode'].includes(name)?translate(match[i+1],language):match[i+1]]));result=(template.entry[language]||template.entry.en).replace(/\{(\w+)\}/g,(_,name)=>params[name]);break;}
 if(result===null)for(const prefix of prefixes)if(key.startsWith(prefix+' ')||key.startsWith(prefix+': ')){
  const entry=messages[aliases.get(prefix)];result=(entry[language]||entry.en)+translate(key.slice(prefix.length),language);break;
 }
 if(result===null)return value;
 return (value.match(/^\s*/)?.[0]||'')+result+(value.match(/\s*$/)?.[0]||'');
}
