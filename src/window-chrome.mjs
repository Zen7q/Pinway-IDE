// Windows shares the workspace header instead of adding native title/menu rows.
export function mountWindowChrome({document, chrome, openMenu, reportError}) {
  if (!chrome) return null;
  const header = document.querySelector('.chrome');
  if (!header || header.querySelector('.window-controls')) return null;
  const invoke = action => Promise.resolve().then(action).catch(reportError);
  const menu = document.createElement('button');
  menu.id = 'application-menu';
  menu.className = 'application-menu-button icon-button';
  menu.type = 'button';
  menu.title = menu.ariaLabel = 'Меню Pinway';
  menu.setAttribute('aria-haspopup', 'menu');
  menu.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  header.prepend(menu);
  const controls = document.createElement('div');
  controls.className = 'window-controls';
  controls.setAttribute('role', 'group');
  controls.ariaLabel = 'Керування вікном';
  const icons = {minimize: '<path d="M3 8.5h10"/>', maximize: '<rect x="3.5" y="3.5" width="9" height="9"/>', restore: '<path d="M5.5 5.5v-3h8v8h-3"/><rect x="2.5" y="5.5" width="8" height="8"/>', close: '<path d="m3 3 10 10M13 3 3 13"/>'};
  const labels = {minimize: 'Згорнути вікно', maximize: 'Розгорнути вікно', restore: 'Відновити розмір вікна', close: 'Закрити вікно'};
  const draw = (button, state) => {
    button.title = button.ariaLabel = labels[state];
    button.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${icons[state]}</svg>`;
  };
  for (const name of ['minimize', 'maximize', 'close']) {
    const button = document.createElement('button');
    button.id = `window-${name}`;
    button.type = 'button';
    draw(button, name);
    controls.append(button);
  }
  header.append(controls);
  const maximize = controls.querySelector('#window-maximize');
  const refresh = async () => {
    const maximized = await chrome.isMaximized();
    document.documentElement.toggleAttribute('data-maximized', maximized);
    draw(maximize, maximized ? 'restore' : 'maximize');
  };
  // Keep the editor/input focused for native Edit menu commands.
  menu.addEventListener('mousedown', event => event.preventDefault());
  const showMenu = () => invoke(async () => {
    const scale = (document.defaultView.devicePixelRatio || 1) / await chrome.scaleFactor();
    const bounds = menu.getBoundingClientRect();
    await openMenu({x: bounds.left * scale, y: bounds.bottom * scale});
  });
  menu.addEventListener('click', showMenu);
  controls.querySelector('#window-minimize').onclick = () => invoke(() => chrome.minimize());
  maximize.onclick = () => invoke(async () => { await chrome.toggleMaximize(); await refresh(); });
  // close() raises CloseRequested, preserving the existing unsaved-project flow.
  controls.querySelector('#window-close').onclick = () => invoke(() => chrome.close());
  const dragTarget = target => target?.closest?.('.chrome') === header &&
    !target.closest('button,input,select,textarea,a,.popover,.toolbar,.workspace-switch,#design-topbar,.window-controls');
  header.addEventListener('mousedown', event => {
    if (event.button === 0 && event.detail < 2 && dragTarget(event.target)) {
      event.preventDefault();
      invoke(() => chrome.startDragging());
    }
  });
  header.addEventListener('dblclick', event => {
    if (event.button === 0 && dragTarget(event.target)) {
      event.preventDefault();
      invoke(async () => { await chrome.toggleMaximize(); await refresh(); });
    }
  });
  document.addEventListener('keydown', event => {
    // F10 / Alt+F open the complete native application menu, including Edit.
    if (event.key === 'F10' && !event.shiftKey || event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'f') {
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      showMenu();
    }
  });
  invoke(async () => { await chrome.onResized(() => invoke(refresh)); await refresh(); });
  return {refresh, menu, controls};
}
