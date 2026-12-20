export function randomPassword(length=8,rng=crypto){
 const alphabet='abcdefghijklmnopqrstuvwxyz0123456789';let result='';
 while(result.length<length){const bytes=new Uint8Array(32);rng.getRandomValues(bytes);for(const byte of bytes){if(byte<252)result+=alphabet[byte%36];if(result.length===length)break;}}
 return result;
}
export function defaultNetwork(){return {mode:'ap',hostname:'pinway',apSsid:'Pinway',apPassword:randomPassword(),ssid:'',staPassword:'',passwordEnabled:true,webPassword:randomPassword(16)};}
export function networkIssues(network){
 const issues=[],bytes=s=>new TextEncoder().encode(s||'').length;
 if(!network||!['ap','sta'].includes(network.mode))return ['Вибери мережевий режим.'];
 if(typeof network.hostname!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(network.hostname))issues.push('Ім’я пристрою має містити малі латинські літери, цифри й дефіс.');
 if(typeof network.apSsid!=='string'||bytes(network.apSsid)<1||bytes(network.apSsid)>32||/[\x00-\x1f\x7f]/.test(network.apSsid))issues.push('Назва AP має містити від 1 до 32 байтів без керівних символів.');
 const psk=p=>typeof p==='string'&&(/^[\x20-\x7e]{8,63}$/.test(p)||/^[a-f\d]{64}$/i.test(p));
 if(!psk(network.apPassword))issues.push('Пароль AP має містити 8–63 друковані ASCII-символи або 64 шістнадцяткові цифри.');
 if(network.mode==='sta'){
  const ssid=network.ssid??'',password=network.staPassword??'';
  if(typeof ssid!=='string'||bytes(ssid)>32||/[\x00-\x1f\x7f]/.test(ssid))issues.push('SSID мережі має містити до 32 байтів без керівних символів.');
  if(password!==''&&!psk(password))issues.push('Перевір пароль Wi-Fi. Для відкритої мережі залиш поле порожнім.');
 }
 if(network.passwordEnabled&&(typeof network.webPassword!=='string'||network.webPassword.length<8||network.webPassword.length>128||/[\x00-\x1f\x7f]/.test(network.webPassword)))issues.push('Пароль вебпанелі має містити 8–128 символів без керівних символів.');
 return issues;
}
// The browser-facing manifest deliberately excludes every network credential.
export function publicDocument(doc){const {network,symbols,...panel}=structuredClone(doc);return panel;}
