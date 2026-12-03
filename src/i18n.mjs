import messages from './locales/messages.json' with {type:'json'};
export const languages=['en','uk','ru','es','de','fr','pt','pl','zh-CN','ja'];
export const validLanguage=value=>languages.includes(value)?value:'en';
const normalize=value=>value.trim().replace(/\s+/g,' ');
const aliases=new Map();
for(const [source,translations] of Object.entries(messages)) {
 aliases.set(normalize(source),source);
 if(translations.en&&!aliases.has(normalize(translations.en)))aliases.set(normalize(translations.en),source);
}
const prefixes=[...aliases.keys()].filter(k=>k==='Закрити'||k.endsWith(':')||k.endsWith('…')||(k.length>=12&&k.length<90)).sort((a,b)=>b.length-a.length);
export function translate(value,locale='en') {
 const language=validLanguage(locale),key=normalize(value);
 const source=aliases.get(key);
 let result=source?(messages[source][language]||messages[source].en||key):null;
 if(result===null)for(const prefix of prefixes)if(key.startsWith(prefix+' ')||key.startsWith(prefix+': ')){
  const entry=messages[aliases.get(prefix)];result=(entry[language]||entry.en)+key.slice(prefix.length);break;
 }
 if(result===null)return value;
 return (value.match(/^\s*/)?.[0]||'')+result+(value.match(/\s*$/)?.[0]||'');
}
