(function () {
  'use strict';
  const directory = new URL('./backgrounds/', document.currentScript.src);
  const key = 'gamingToolboxWidget:background';
  let mode = 'daily';
  try { mode = JSON.parse(localStorage.getItem(key)) || 'daily'; } catch {}
  let photos = [];
  let active = '';
  let request = 0;
  const backdrop = document.createElement('div');
  backdrop.className = 'dashboard-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  document.body.prepend(backdrop);

  function currentPhoto() {
    if (mode === 'charcoal' || !photos.length) return null;
    if (mode !== 'daily') return photos.find(p => p.file === mode) || null;
    const now = new Date();
    const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
    return photos[day % photos.length];
  }
  function refresh() {
    const photo = currentPhoto();
    const file = photo?.file || '';
    if (file === active) return;
    active = file;
    const id = ++request;
    document.body.classList.remove('photo-background');
    backdrop.style.backgroundImage = '';
    if (!file) return;
    const url = new URL(file, directory).href;
    const image = new Image();
    image.onload = () => {
      if (id !== request) return;
      backdrop.style.backgroundImage = 'url("' + url + '")';
      document.body.classList.add('photo-background');
    };
    image.onerror = () => { if (id === request) active = ''; };
    image.src = url;
  }
  function link(label, href) {
    const a = document.createElement('a');
    a.textContent = label;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  async function init() {
    try {
      const response = await fetch(new URL('credits.json', directory));
      if (!response.ok) return;
      const data = await response.json();
      if (!Array.isArray(data)) return;
      photos = data.filter(p => p && /^[a-z0-9-]+\.jpg$/.test(p.file) &&
        typeof p.title === 'string' && typeof p.author === 'string' &&
        [p.source, p.licenseUrl].every(u => typeof u === 'string' && u.startsWith('https://')));
      if (mode !== 'daily' && mode !== 'charcoal' && !photos.some(p => p.file === mode)) mode = 'daily';
      refresh();
      const settings = document.querySelector('#dashboard-settings-dialog .settings-list');
      if (!settings || !photos.length) return;
      const label = document.createElement('label');
      label.textContent = 'Background';
      const select = document.createElement('select');
      select.className = 'widget-input';
      for (const [value, title] of [['daily','Daily photos'], ['charcoal','Charcoal'], ...photos.map(p => [p.file,p.title])]) {
        select.add(new Option(title, value));
      }
      select.value = mode;
      select.onchange = () => {
        mode = select.value;
        try { localStorage.setItem(key, JSON.stringify(mode)); } catch {}
        refresh();
      };
      label.append(select);
      settings.append(label);
      const credits = document.createElement('details');
      credits.className = 'photo-credits';
      const summary = document.createElement('summary');
      summary.textContent = 'Photo credits';
      credits.append(summary);
      for (const p of photos) {
        const row = document.createElement('p');
        row.append(link(p.title, p.source), ' · ' + p.author + ' · ', link(p.license, p.licenseUrl));
        credits.append(row);
      }
      settings.append(credits);
    } catch { /* Keep the charcoal background when photos are unavailable. */ }
  }
  init();
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
