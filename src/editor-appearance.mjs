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
export const preferenceDefaults = {theme:'system',accent:'#75dfbc',updates:true,fontSize:13,wrap:true,autosave:false,restore:true,syntax:'auto',fontFamily:'system',lineHeight:1.6,tabSize:2,lineNumbers:true,activeLine:true,completion:true,autosaveDelay:1200,serialLimit:2000,follow:true,grid:true,motion:false};
export function codeScheme(preferences,light) { return codeSchemes[preferences.syntax] || codeSchemes[light?'github':'one-dark']; }
export function editorExtensions(p, light) {
  const c=codeScheme(p,light);
  const font={system:'var(--mono)',menlo:'Menlo,Consolas,monospace',mono:'monospace'}[p.fontFamily]||'var(--mono)';
  return [EditorState.tabSize.of(p.tabSize),indentUnit.of(' '.repeat(p.tabSize)),syntaxHighlighting(HighlightStyle.define([
    {tag:tags.keyword,color:c.keyword},{tag:[tags.string,tags.character],color:c.string},
    {tag:[tags.number,tags.bool,tags.null],color:c.number},{tag:tags.comment,color:c.comment,fontStyle:'italic'},
    {tag:[tags.function(tags.variableName),tags.function(tags.propertyName)],color:c.function},
    {tag:[tags.typeName,tags.className, tags.namespace],color:c.type}
  ])),EditorView.theme({
    '&':{'--editor-bg':c.bg,'--editor-text':c.fg,'--line-bg':c.line,backgroundColor:c.bg,color:c.fg,fontSize:p.fontSize+'px'},
    '.cm-scroller':{fontFamily:font,lineHeight:String(p.lineHeight)},
    '.cm-gutters':{backgroundColor:c.bg,color:c.comment,borderColor:c.line},
    '.cm-lineNumbers':{display:p.lineNumbers?'':'none'},
    '.cm-content':{caretColor:c.fg},
    '.cm-activeLine, .cm-activeLineGutter':{backgroundColor:p.activeLine?c.line:'transparent'},
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground':{backgroundColor:c.dark?'#ffffff25':'#0969da25'},
    '.cm-cursor':{borderLeftColor:c.fg},
    '.cm-tooltip':{backgroundColor:c.bg,color:c.fg,borderColor:c.comment},
    '.cm-panels':{backgroundColor:c.bg,color:c.fg}
  },{dark:c.dark})];
}
