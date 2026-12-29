// Navigation is independent of the electrical model and saved project data.
export const CATALOG = [
  {id:'boards',title:'Boards',glyph:'chip',description:'Arduino, ESP, Raspberry Pi & more',keywords:'плати плата',children:[['arduino','Arduino boards'],['esp','ESP boards'],['adafruit','Adafruit boards'],['raspberry','Raspberry Pi'],['other','Other boards']]},
  {id:'sensors',title:'Sensors',glyph:'activity',description:'Temperature, motion, distance & light',keywords:'датчики сенсори датчик',children:[['environment','Environment sensors'],['motion','Motion & orientation'],['distance','Distance & proximity'],['light','Light & color'],['other','Other sensors']]},
  {id:'displays',title:'Displays',glyph:'layers',description:'OLED, LCD, TFT & LED matrices',keywords:'дисплей екран дисплеї',children:[['oled','OLED displays'],['lcd','LCD displays'],['tft','TFT displays'],['matrix','LED matrices'],['other','Other displays']]},
  {id:'actuators',title:'Actuators',glyph:'activity',description:'Motors, servos, drivers & relays',keywords:'мотор двигун сервопривід реле',children:[['motors','Motors & servos'],['drivers','Motor drivers'],['relays','Relays'],['buzzers','Buzzers']]},
  {id:'inputs',title:'Inputs',glyph:'cursor',description:'Buttons, encoders, joysticks & touch',keywords:'кнопка перемикач енкодер потенціометр',children:[['buttons','Buttons'],['encoders','Encoders'],['joysticks','Joysticks'],['pots','Potentiometers'],['touch','Touch inputs'],['switches','Switches']]},
  {id:'modules',title:'Modules',glyph:'layers',description:'Power, communication, converters & audio',keywords:'модулі модуль живлення',children:[['power','Power & measurement'],['communication','Communication'],['converters','Converters & I/O'],['time','Time & storage'],['audio','Audio modules']]},
  {id:'components',title:'Components',glyph:'folder',description:'Passives, LEDs, semiconductors & breadboards',keywords:'компоненти резистор конденсатор макетка',children:[['passive','Passive components'],['lighting','LEDs & lighting'],['semiconductors','Semiconductors'],['prototyping','Breadboards & prototyping'],['other','Other components']]},
  {id:'mine',title:'My components',glyph:'folder',description:'Your imported and generated components',keywords:'мої власні імпортовані',children:[['imported','Imported components']]}
];
const root=id=>CATALOG.find(c=>c.id===id);
export function catalogLocation(def){
  const group=def.group||'',title=def.title||'';
  if(def.photo||group==='My boards')return ['mine','imported'];
  if(group==='Adafruit boards'||['ESP boards','Arduino boards','Other boards','Development boards'].includes(group)&&/adafruit|huzzah/i.test(title))return ['boards','adafruit'];
  if(group==='Arduino boards'||def.kind==='uno'||group==='ESP boards'&&/^Arduino\b/i.test(title))return ['boards','arduino'];
  if(group==='ESP boards'||def.kind==='esp32')return ['boards','esp'];
  if(group==='Raspberry Pi')return ['boards','raspberry'];
  if(group==='Other boards'||group==='Development boards')return ['boards','other'];
  if(group==='Environment sensors'||/temperature|humidity/i.test(title)&&group==='Sensors')return ['sensors','environment'];
  if(group==='Motion & orientation')return ['sensors','motion'];
  if(group==='Distance & proximity')return ['sensors','distance'];
  if(group==='Light & color sensors')return ['sensors','light'];
  if(group==='Other sensors'||group==='Sensors')return ['sensors','other'];
  if(group==='Displays')return ['displays',/OLED/i.test(title)?'oled':/TFT|IPS/i.test(title)?'tft':/matrix/i.test(title)?'matrix':/LCD|GLCD/i.test(title)?'lcd':'other'];
  if(group==='Relays')return ['actuators','relays'];
  if(group==='Motors & drivers')return ['actuators',/driver|controller|shield|hat|L293|L298|h.bridge|A4988|STSPIN|TMC2209|TB6612|DRV8833/i.test(title)?'drivers':'motors'];
  if(group==='Audio'&&/buzzer/i.test(title))return ['actuators','buzzers'];
  if(group==='Inputs & switches'||group==='Switches')return ['inputs',/joystick/i.test(title)?'joysticks':/encoder/i.test(title)?'encoders':/potentiometer/i.test(title)?'pots':/capacitive|touch/i.test(title)?'touch':/button/i.test(title)?'buttons':'switches'];
  if(group==='Power & measurement'||group==='Power')return ['modules','power'];
  if(group==='Communication')return ['modules','communication'];
  if(group==='Converters & I/O')return ['modules','converters'];
  if(group==='Time & storage')return ['modules','time'];
  if(group==='Audio')return ['modules','audio'];
  if(group==='Passive')return ['components','passive'];
  if(group==='Indicators'||group==='LEDs & lighting')return ['components','lighting'];
  if(group==='Semiconductors')return ['components','semiconductors'];
  if(group==='Prototyping')return ['components','prototyping'];
  return ['components','other'];
}
export function catalogTitle(path){const section=root(path[0]);return path.length===1?section?.title:section?.children.find(c=>c[0]===path[1])?.[1];}
export const catalogVisible = def => !['uno','esp32'].includes(def.kind);
const searchable = text => String(text).toLowerCase().replace(/[^a-z0-9\u0400-\u04ff]/g,'');
export function catalogItems(definitions,path=[],query=''){
  const q=query.trim().toLowerCase();
  const terms=q.split(/\s+/).map(searchable).filter(Boolean);
  return definitions.filter(def=>{
    if(!catalogVisible(def))return false;
    const location=catalogLocation(def);
    if(!q)return path.every((id,i)=>location[i]===id);
    const section=root(location[0]);
    const haystack=searchable([def.title,def.group,section.title,section.keywords,catalogTitle(location)].join(' '));
    return terms.every(term=>haystack.includes(term));
  });
}
export function catalogSections(definitions,path=[]){
  if(path.length>=2)return [];
  const entries=path.length?root(path[0])?.children.map(([id,title])=>({id,title,glyph:'folder',description:''})):CATALOG;
  return (entries||[]).map(entry=>({...entry,path:[...path,entry.id],count:catalogItems(definitions,[...path,entry.id]).length})).filter(entry=>entry.count);
}

// Keep familiar development boards at the front of the ESP subsection.
const espPriority=['board-esp32-devkit-v1','board-esp32-c3-supermini','board-esp32-devkitc-v4','board-esp32-s3-devkitc-1','board-esp32-c3-devkitc-02','board-esp32-s3-supermini','board-40c5f483a96f','board-d1b3e7aa017e','board-seeed-xiao-esp32c3','board-seeed-xiao-esp32s3','board-seeed-xiao-esp32c6','board-seeed-xiao-esp32c5'];
export function compareCatalogItems(a,b,path=[]){
 if(path[0]==='boards'&&path[1]==='esp'){
  const rank=d=>{const i=espPriority.indexOf(d.kind);return i<0?espPriority.length:i;};
  const delta=rank(a)-rank(b);if(delta)return delta;
 }
 return a.title.localeCompare(b.title);
}
