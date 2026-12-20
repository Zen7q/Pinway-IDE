export const profiles={
 esp32:{id:'esp32',name:'ESP32 Wi-Fi',clients:4,minUpdateMs:100,components:80,channels:8,history:120,assetBytes:262144,notes:'Бюджети Pinway. Фактичні Flash і статична RAM визначаються компілятором.'},
 esp8266:{id:'esp8266',name:'ESP8266 Wi-Fi',clients:2,minUpdateMs:250,components:30,channels:4,history:60,assetBytes:98304,notes:'Обмежений бюджет RAM. Потрібен установлений ESP8266 Arduino Core.'}
};
export function capability(board=''){
 if(/^esp8266:esp8266:/.test(board))return profiles.esp8266;
 if(/^esp32:esp32:/.test(board)&&!/(?:esp32h2|esp32p4|esp32h4)/i.test(board))return profiles.esp32;
 return {id:'unsupported',name:'Потрібен мережевий адаптер',clients:0,minUpdateMs:250,components:0,channels:0,history:0,assetBytes:0,notes:'Автономний Web-сервер доступний для ESP32 із Wi-Fi та ESP8266. USB-плати без Wi-Fi потребують окремого мережевого обладнання й адаптера.'};
}
export function resourceIssues(doc,profile,bytes=0){
 const out=[],add=text=>out.push({page:doc.pages[0].id,component:'',code:'capability',severity:'critical',text});
 if(profile.id==='unsupported'){add(profile.notes);return out;}
 const count=doc.pages.reduce((n,p)=>n+p.blocks.length,0),channels=new Set(doc.pages.flatMap(p=>p.blocks.filter(e=>e.kind==='chart').flatMap(e=>e.series.map(s=>s.binding))));
 if(count>profile.components)add(`Плата підтримує до ${profile.components} компонентів. Прибери ${count-profile.components} компонентів або вибери потужнішу плату.`);
 if(channels.size>profile.channels)add(`Зменш кількість показників графіків до ${profile.channels} або вибери потужнішу плату.`);
 if(bytes>profile.assetBytes)add(`Ресурси панелі займають ${bytes} байтів за бюджету ${profile.assetBytes}. Зменш зображення або вибери потужнішу плату.`);
 for(const p of doc.pages)for(const e of p.blocks)if(e.kind==='chart'&&e.history>profile.history)out.push({page:p.id,component:e.id,code:'history',severity:'critical',text:`Зменш діапазон історії до ${profile.history} вимірювань для цієї плати.`});
 for(const p of doc.pages)for(const e of p.blocks)if((e.updateMs||doc.updateMs)<profile.minUpdateMs)out.push({page:p.id,component:e.id,code:'rate',severity:'critical',text:`Інтервал оновлення має бути не менше ${profile.minUpdateMs} мс для цієї плати.`});
 return out;
}
