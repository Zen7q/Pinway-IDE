import test from 'node:test';
import assert from 'node:assert/strict';
import messages from '../src/locales/messages.json' with {type:'json'};
import {translate,validLanguage,languages} from '../src/i18n.mjs';

test('all bundled messages have all ten offline translations',()=>{
 for(const [key,entry] of Object.entries(messages))for(const lang of languages)assert.ok(entry[lang]?.trim(),`${key}: ${lang}`);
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
