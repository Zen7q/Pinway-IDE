/** Insert the complete plain-text clipboard payload in one CodeMirror change. */
export function pastePlainText(view,event) {
  if (view.state.readOnly) return false;
  const data=event.clipboardData;
  if (!data) return false;
  const text=data.getData('text/plain') || data.getData('text/uri-list');
  if (!text) return false;
  event.preventDefault();
  view.dispatch({...view.state.replaceSelection(text),scrollIntoView:true,userEvent:'input.paste'});
  return true;
}
