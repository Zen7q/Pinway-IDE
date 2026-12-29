import test from 'node:test';
import assert from 'node:assert/strict';
import mcpMessages from '../src/locales/mcp.json' with {type:'json'};
import messages from '../src/locales/messages.json' with {type:'json'};
import webMessages from '../src/locales/web.json' with {type:'json'};
import {translate,validLanguage,languages} from '../src/i18n.mjs';

test('all bundled messages have all ten offline translations',()=>{
 for(const [key,entry] of Object.entries({...messages,...webMessages,...mcpMessages}))for(const lang of languages){assert.ok(entry[lang]?.trim(),`${key}: ${lang}`);if(webMessages[key])assert.deepEqual([...entry[lang].matchAll(/\{\w+\}/g)].map(m=>m[0]).sort(),[...key.matchAll(/\{\w+\}/g)].map(m=>m[0]).sort(),`${key}: ${lang} placeholders`);}
});
test('Web translates complete dynamic issues without changing symbol names',()=>{
 assert.equal(translate('Помилка: Аргумент brightness: несумісний тип або діапазон.','en'),'Error: Argument brightness: incompatible type or range.');
 assert.equal(translate('Клієнтів: 4. Мінімальний інтервал: 100 мс. Історія: 120 вимірювань/канал.','en'),'Clients: 4. Minimum interval: 100 ms. History: 120 samples/channel.');
 for(const lang of languages.filter(l=>l!=='uk'))assert.doesNotMatch(translate('Зменш діапазон історії до 60 вимірювань для цієї плати.',lang),/[іїєґ]/i);
 assert.equal(translate('GPIO 2 зайнятий: Display LED. Підтверди спільне використання або вибери інший контакт.','en'),'GPIO 2 is in use: Display LED. Confirm sharing or choose another pin.');
});
test('English is the default and language switching starts from the original message',()=>{
 assert.equal(validLanguage(undefined),'en');
 assert.equal(translate('Налаштування'),'Settings');
 assert.equal(translate('Налаштування','uk'),'Налаштування');
 assert.equal(translate('Налаштування','es'),'Configuración');
 assert.equal(translate('Завантажити','en'),'Upload');
 assert.equal(translate('  Зберегти  ','en'),'  Save  ');
});
test('unknown content such as source and paths stays intact',()=>{
 for(const s of ['Serial.println("Hello!");','/Users/demo/Sketch.ino','GPIO21','ESP32-C3'])assert.equal(translate(s,'ja'),s);
});

test('settings translate ESP8266 details, versions and changing cursor positions',()=>{
 assert.equal(translate('ESP8266, NodeMCU, Wemos D1 mini · мережеві плати з обмеженою RAM','en'),'ESP8266, NodeMCU, Wemos D1 mini · network boards with limited RAM');
 assert.equal(translate('Версія 0.4.2 alpha','en'),'Version 0.4.2 alpha');
 assert.equal(translate('Ряд 18, стовп. 27','en'),'Line 18, column 27');
 assert.equal(translate('Ряд 18, стовп. 27','uk'),'Ряд 18, стовп. 27');
});
