const displayVersion = version => String(version).replace(/-alpha(?=\.|$)/, " alpha");
const $ = id => document.getElementById(id);
const names = { arduino: 'Arduino AVR', esp32: 'ESP32',esp8266:'ESP8266', build: 'Pinway Build', display: 'Pinway Display' };

export function mountInstallation({ call, theme, setTheme, autoUpdates, busy, setBusy, setStartupBusy = () => {}, beforeRemove, beforeUpdate, changed }) {
  let state = { packs: [] };
  let running = false;
  let step = 0;
  let requested = '';
  let update = null;
  let checking = false;
  const selected = new Set();
  const has = id => ['code', 'build', 'display','web'].includes(id) || state.packs.some(pack => pack.id === id && pack.installed);
  function message(text, error = false) {
    for (const id of ['package-status', 'setup-status', 'package-prompt-status']) {
      $(id).textContent = text;
      $(id).classList.toggle('error', error);
    }
  }
  function render() {
    const list = $('package-list');
    list.replaceChildren();
    for (const pack of state.packs) {
      const row = document.createElement('div');
      row.className = 'package-row';
      const detail = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = pack.name;
      const description = document.createElement('small');
      description.textContent = pack.description;
      detail.append(title, description);
      const action = document.createElement('button');
      action.type = 'button'; action.className = 'button compact';
      action.textContent = pack.required ? 'У комплекті' : pack.installed ? 'Деінсталювати' : 'Встановити';
      action.disabled = pack.required || running;
      action.dataset.pack = pack.id;
      action.onclick = () => void change(pack.id, !pack.installed);
      row.append(detail, action); list.append(row);
    }
    for (const id of ['esp32']) {
      const input = $('setup-' + id);
      input.checked = has(id) || selected.has(id);
      input.disabled = has(id) || running;
    }
    for (const button of document.querySelectorAll('#setup-dialog button, #package-prompt button')) button.disabled = running;
    $('setup-back').hidden = step === 0;
    $('setup-next').textContent = step === 1 ? 'Почати роботу' : 'Далі';
    document.querySelectorAll('[data-setup-step]').forEach(el => { el.hidden = Number(el.dataset.setupStep) !== step; });
    $('setup-step-label').textContent = `Крок ${step + 1} із 2`;
    document.querySelectorAll('.setup-steps span').forEach((el, index) => el.classList.toggle('active', index === step));
    $('package-prompt-install').textContent = 'Встановити ' + (names[requested] || 'пакет');
  }
  async function refresh() {
    state = await call('packs'); render(); return state;
  }
  async function change(id, install) {
    if (running || busy()) { message('Зачекайте завершення поточної операції.'); return false; }
    if (!install && !await beforeRemove(id)) return false;
    running = true; setBusy(true); message((install ? 'Встановлення ' : 'Видалення ') + names[id] + '…'); render();
    try {
      state = await call(install ? 'packInstall' : 'packRemove', id);
      message(install ? names[id] + ' встановлено.' : names[id] + ' видалено. Ваші проєкти збережені.');
      await changed(state);
      return true;
    } catch (error) {
      message(error.message + ' Можна повторити спробу.', true);
      try { await refresh(); await changed(state); } catch { /* Keep the actionable original error. */ }
      return false;
    } finally { running = false; setBusy(false); render(); }
  }
  function offer(id) {
    requested = id; message('');
    $('package-prompt-title').textContent = 'Додати ' + names[id] + '?';
    $('package-prompt-description').textContent = state.packs.find(p => p.id === id)?.description || '';
    render(); if (!$('package-prompt').open) $('package-prompt').showModal();
    return new Promise(resolve => $('package-prompt').addEventListener('close', () => resolve(has(id)), { once: true }));
  }
  $('package-prompt-install').onclick = async () => {
    if (await change(requested, true)) $('package-prompt').close();
  };
  $('package-prompt-later').onclick = () => $('package-prompt').close();
  for (const id of ['esp32']) $('setup-' + id).onchange = event => {
    if (event.target.checked) selected.add(id); else selected.delete(id);
  };
  $('setup-theme').onchange = event => setTheme(event.target.value);
  $('setup-back').onclick = () => { step = Math.max(0, step - 1); render(); };
  $('setup-next').onclick = async () => {
    if (step < 1) { step++; render(); return; }
    for (const id of selected) if (!has(id) && !await change(id, true)) return;
    try {
      await call('finishSetup'); state.onboarded = true; $('setup-dialog').close();
    } catch (error) { message(error.message, true); }
  };
  for (const id of ['setup-dialog', 'package-prompt']) $(id).addEventListener('cancel', event => {
    if (running || id === 'setup-dialog') event.preventDefault();
  });
  async function checkUpdates(startup = false) {
    if (checking) return;
    checking = true; $('update-check').disabled = true;
    $('update-status').textContent = 'Перевірка оновлень…';
    try {
      update = await call('updateCheck', startup ? {startup:true} : undefined);
      $('update-status').textContent = update.available ? 'Доступна версія ' + displayVersion(update.version) + '.'
        : update.published ? 'У вас актуальна версія.' : 'Нових опублікованих версій поки немає.';
      for (const button of document.querySelectorAll('[data-update]')) button.hidden = !update.available;
      return update;
    } catch (error) {
      $('update-status').textContent = 'Не вдалося перевірити оновлення. Поточна версія працює далі.';
    } finally { checking = false; $('update-check').disabled = false; }
  }
  $('update-check').onclick = () => void checkUpdates();
  function showUpdate(automatic = false) {
    if (!update?.available) return;
    $('settings-dialog').close();
    const explanation = document.createElement('span');
    explanation.textContent = 'Pinway will download the update, restart automatically, and keep your installed tools.';
    $('update-version').replaceChildren('Версія ' + displayVersion(update.version) + '. ', explanation);
    for (const button of $('update-dialog').querySelectorAll('button')) button.hidden = automatic;
    if (!$('update-dialog').open) $('update-dialog').showModal();
  }
  document.querySelectorAll('[data-update]').forEach(button => { button.onclick = () => showUpdate(); });
  async function installUpdate(automatic = false) {
    if (running || (!automatic && busy())) return false;
    running = true; $('update-download').disabled = true;
    for (const button of $('update-dialog').querySelectorAll('.dismiss')) button.disabled = true;
    $('update-download-status').textContent = 'Завантаження інсталятора…';
    let restarting = false;
    try {
      // Startup has not restored/opened a project: do not overwrite recovery
      // with an empty session or ask the user to save an unopened project.
      if (!automatic && !await beforeUpdate()) return false;
      setBusy(true);
      await call('updateInstall');
      restarting = true;
      $('update-download-status').textContent = 'Restarting Pinway…';
      return true;
    } catch (error) {
      $('update-download-status').textContent = error.message;
      $('update-status').textContent = error.message;
      if (automatic) $('update-dialog').close();
      return false;
    } finally {
      if (!restarting) {
        running = false; setBusy(false); $('update-download').disabled = false;
        for (const button of $('update-dialog').querySelectorAll('.dismiss')) button.disabled = false;
      }
    }
  }
  $('update-download').onclick = () => installUpdate();
  $('update-dialog').addEventListener('cancel',event=>{if(running)event.preventDefault();});
  return {
    has, offer, refresh,
    subscribe(type, data) {
      if (type === 'packProgress') {
        message(data.total ? `Завантаження ${names[data.id]} · ${Math.round(data.received / data.total * 100)}%` : data.message);
      }
      if (type === 'console' && running && data) {
        const line = data.trim().split('\n').at(-1);
        if (line) message(line.slice(-180));
      }
      if (type === 'updateProgress') $('update-download-status').textContent = 'Завантаження · ' + Math.round(data.received / data.total * 100) + '%';
    },
    async initialize() {
      await refresh();
      $('version').textContent = 'v' + (state.versionLabel || displayVersion(state.version));
      $('installed-version').textContent = 'Версія ' + (state.versionLabel || displayVersion(state.version));
      if (autoUpdates() && state.automaticUpdatesSupported) {
        setStartupBusy(true); setBusy(true);
        let restarting = false;
        try {
          const available = await checkUpdates(true);
          if (available?.available && available.version !== state.blockedAutomaticVersion) {
            showUpdate(true);
            if (await installUpdate(true)) { restarting = true; return true; }
          }
        } finally { if (!restarting) {setStartupBusy(false);setBusy(false);} }
      }
      if (!state.onboarded) {
        $('setup-theme').value = theme(); render(); $('setup-dialog').showModal();
      }
      return false;
    }
  };
}
