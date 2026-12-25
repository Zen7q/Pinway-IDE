import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting, indentUnit } from '@codemirror/language';
import { tags } from '@lezer/highlight';

export const codeSchemes = {
  'one-dark': {bg:'#151619',fg:'#abb2bf',comment:'#858b98',keyword:'#c678dd',string:'#98c379',number:'#e5c07b',function:'#61afef',type:'#e5c07b',line:'#20232a',dark:true},
  github: {bg:'#ffffff',fg:'#24292f',comment:'#57606a',keyword:'#cf222e',string:'#0a3069',number:'#0550ae',function:'#8250df',type:'#953800',line:'#f2f5f8',dark:false},
  dracula: {bg:'#282a36',fg:'#f8f8f2',comment:'#929cc2',keyword:'#ff79c6',string:'#f1fa8c',number:'#bd93f9',function:'#50fa7b',type:'#8be9fd',line:'#343746',dark:true},
  nord: {bg:'#2e3440',fg:'#eceff4',comment:'#96a5bc',keyword:'#81a1c1',string:'#a3be8c',number:'#b48ead',function:'#88c0d0',type:'#8fbcbb',line:'#3b4252',dark:true},
  monokai: {bg:'#272822',fg:'#f8f8f2',comment:'#a5a18e',keyword:'#f92672',string:'#e6db74',number:'#ae81ff',function:'#a6e22e',type:'#66d9ef',line:'#37382f',dark:true}
};
export const preferenceDefaults = {theme:'system',language:'en',accent:'#75dfbc',updates:true,libraryCatalogUpdates:true,fontSize:13,wrap:true,autosave:false,restore:true,syntax:'auto',fontFamily:'system',lineHeight:1.6,tabSize:2,lineNumbers:true,activeLine:true,completion:true,autosaveDelay:1200,serialLimit:2000,follow:true,grid:true,motion:false};
// Token colors follow the selected UI palette in automatic mode. Backgrounds
// always come from the interface tokens, independently of syntax selection.
const automaticSchemes={dark:'one-dark',light:'github',midnight:'dracula',nord:'nord',graphite:'monokai',paper:'github'};
const lightTokens={
 'one-dark':{comment:'#626975',keyword:'#9946b0',string:'#47782c',number:'#936313',function:'#236fba',type:'#986313',variable:'#b23a49'},
 dracula:{comment:'#68708b',keyword:'#a30c7a',string:'#786500',number:'#7445b2',function:'#147d32',type:'#116c7e',variable:'#9a3e34'},
 nord:{comment:'#64718a',keyword:'#3c597e',string:'#466b2e',number:'#825483',function:'#276375',type:'#29665c',variable:'#97514a'},
 monokai:{comment:'#6f6c5d',keyword:'#b51450',string:'#675b00',number:'#7140a6',function:'#497300',type:'#007080',variable:'#9c3e33'}
};
const darkVariables={'one-dark':'#e06c75',dracula:'#ffb86c',nord:'#d8dee9',monokai:'#fd971f',github:'#ffa657'};
export function codeScheme(preferences,light) {
 const automatic=automaticSchemes[preferences.theme] || (light?'github':'one-dark');
 const name=codeSchemes[preferences.syntax]?preferences.syntax:automatic;
 const base=codeSchemes[name];
 if(light && lightTokens[name])return {...base,...lightTokens[name]};
 if(!light && name==='github')return {...base,comment:'#929ba8',keyword:'#ff7b72',string:'#a5d6ff',number:'#79c0ff',function:'#d2a8ff',type:'#ffa657',variable:'#ffa657'};
 return {...base,variable:light?'#953800':darkVariables[name]};
}
export function editorExtensions(p, light) {
  const c=codeScheme(p,light);
  const font={system:'var(--mono)',menlo:'Menlo,Consolas,monospace',mono:'monospace'}[p.fontFamily]||'var(--mono)';
  return [EditorState.tabSize.of(p.tabSize),indentUnit.of(' '.repeat(p.tabSize)),syntaxHighlighting(HighlightStyle.define([
    {tag:tags.keyword,color:c.keyword},{tag:[tags.string,tags.character],color:c.string},
    {tag:[tags.number,tags.bool,tags.null],color:c.number},{tag:tags.comment,color:c.comment,fontStyle:'italic'},
    {tag:[tags.function(tags.variableName),tags.function(tags.propertyName)],color:c.function},
    {tag:[tags.typeName,tags.className, tags.namespace],color:c.type},
    {tag:[tags.variableName,tags.propertyName],color:c.variable},
    {tag:[tags.operator,tags.meta],color:c.keyword}
  ])),EditorView.theme({
    '&':{backgroundColor:'var(--editor-bg)',color:'var(--editor-text)',fontSize:p.fontSize+'px'},
    '.cm-scroller':{fontFamily:font,lineHeight:String(p.lineHeight)},
    '.cm-gutters':{backgroundColor:'var(--editor-bg)',color:'var(--sub)',borderColor:'var(--border)'},
    '.cm-lineNumbers':{display:p.lineNumbers?'':'none'},
    '.cm-content':{caretColor:'var(--editor-text)'},
    '.cm-activeLine, .cm-activeLineGutter':{backgroundColor:p.activeLine?'var(--line-bg)':'transparent'},
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground':{backgroundColor:light?'#0969da25':'#ffffff25'},
    '.cm-cursor':{borderLeftColor:'var(--editor-text)'},
    '.cm-tooltip':{backgroundColor:'var(--surface)',color:'var(--text)',borderColor:'var(--control-border)'},
    '.cm-panels':{backgroundColor:'var(--surface)',color:'var(--text)'}
  },{dark:!light})];
}
