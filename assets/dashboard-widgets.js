(function () {
  'use strict';
  const DEFAULT_LINKS = [
    { name:'WoW Forever', url:'https://wowforeverclasses.com/updates' },
    { name:'PoE 2', url:'https://pathofexile2.com/community/patch-notes' }
  ];
  const WMO = {
    0:'Clear sky', 1:'Mostly clear', 2:'Partly cloudy', 3:'Overcast',
    45:'Fog', 48:'Freezing fog', 51:'Light drizzle', 53:'Drizzle', 55:'Heavy drizzle',
    56:'Freezing drizzle', 57:'Freezing drizzle', 61:'Light rain', 63:'Rain', 65:'Heavy rain',
    66:'Freezing rain', 67:'Freezing rain', 71:'Light snow', 73:'Snow', 75:'Heavy snow',
    77:'Snow grains', 80:'Light showers', 81:'Rain showers', 82:'Heavy showers',
    85:'Snow showers', 86:'Heavy snow showers', 95:'Thunderstorm', 96:'Thunderstorm with hail', 99:'Thunderstorm with hail'
  };
  function safeUrl(value) {
    try {
      const raw = String(value).trim();
      if (!raw || /\s/.test(raw)) return null;
      const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : 'https://' + raw);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && url.hostname.includes('.')
        ? url.href : null;
    } catch { return null; }
  }
  function validPlace(p) {
    return !!p && typeof p.name === 'string' && p.name.length <= 160 &&
      Number.isFinite(p.latitude) && Math.abs(p.latitude) <= 90 &&
      Number.isFinite(p.longitude) && Math.abs(p.longitude) <= 180;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { safeUrl, validPlace, WMO };
  if (typeof document === 'undefined') return;

  let memory = {};
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem('gamingToolboxWidget:' + key);
      return raw === null ? (memory[key] ?? fallback) : JSON.parse(raw);
    } catch { return memory[key] ?? fallback; }
  }
  function save(key, value) {
    memory[key] = value;
    try { localStorage.setItem('gamingToolboxWidget:' + key, JSON.stringify(value)); } catch {}
  }
  function element(tag, text, className) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function button(text, action, className = 'widget-button') {
    const el = element('button', text, className);
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
  }
  let place = read('place', null);
  if (!validPlace(place)) place = null;
  let unit = read('unit', navigator.language === 'en-US' ? 'fahrenheit' : 'celsius') === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const savedClock = read('clock', {});
  window.dashboardClockPreferences = {
    hourCycle:['12','24'].includes(savedClock?.hourCycle) ? savedClock.hourCycle : 'auto',
    seconds:savedClock?.seconds === true
  };
  window.updateHomeClock?.();
  let links = read('links', DEFAULT_LINKS);
  if (!Array.isArray(links)) links = DEFAULT_LINKS;
  links = links.filter(l => l && typeof l.name === 'string' && l.name.trim() && safeUrl(l.url)).slice(0, 12);
  if (!read('googleShortcutRemoved', false)) {
    links = links.filter(l => !(l.name.trim().toLowerCase() === 'google' && /^https?:\/\/(?:www\.)?google\.com\/?$/i.test(safeUrl(l.url))));
    save('links', links);
    save('googleShortcutRemoved', true);
  }
  let weatherCache = null;
  let weatherRequest = 0;
  let searchRequest = 0;
  let root;
  function mount() {
    root = document.getElementById('dashboard-widgets');
    if (!root || root.dataset.mounted) return;
    root.dataset.mounted = 'true';
    root.innerHTML =
      '<section class="home-panel widget" aria-labelledby="weather-title">' +
      '<div class="widget-head"><h2 id="weather-title">Weather</h2><button type="button" class="widget-button" id="weather-settings">Location</button></div>' +
      '<div id="weather-output" aria-live="polite"></div>' +
      '<div id="weather-config" hidden><form class="weather-search" id="weather-search">' +
      '<label for="weather-city" class="widget-muted">Search for a city</label>' +
      '<input class="widget-input" id="weather-city" maxlength="80" placeholder="City name" required>' +
      '<div class="widget-actions"><button class="widget-button" type="submit">Find city</button>' +
      '<button class="widget-button" type="button" id="weather-locate">Use my location</button></div></form>' +
      '<div class="weather-results" id="weather-results" aria-live="polite"></div></div>' +
      '<div class="widget-actions"><button type="button" class="widget-button" id="weather-unit"></button></div>' +
      '</section>' +
      '<section class="home-panel widget" aria-labelledby="shortcuts-title">' +
      '<div class="widget-head"><h2 id="shortcuts-title">Website shortcuts</h2><button type="button" class="widget-button" id="edit-shortcuts">Edit</button></div>' +
      '<div class="shortcut-grid" id="shortcut-grid"></div></section>' +
      '<dialog class="widget-dialog" id="shortcut-dialog"><h2 id="shortcut-dialog-title">Add shortcut</h2>' +
      '<form id="shortcut-form"><label>Name<input class="widget-input" id="shortcut-name" maxlength="40" required></label>' +
      '<label>Website URL<input class="widget-input" id="shortcut-url" maxlength="2048" placeholder="https://example.com" required></label>' +
      '<p class="widget-error" id="shortcut-error" role="alert"></p>' +
      '<div class="widget-actions"><button type="button" id="shortcut-delete">Delete</button>' +
      '<button type="button" id="shortcut-cancel">Cancel</button><button type="submit">Save</button></div></form></dialog>' +
      '<dialog class="widget-dialog settings-dialog" id="dashboard-settings-dialog" aria-labelledby="settings-title">' +
      '<h2 id="settings-title">Dashboard settings</h2><div class="settings-list">' +
      '<button type="button" id="settings-weather">Weather location</button>' +
      '<button type="button" id="settings-unit">Change temperature unit</button>' +
      '<button type="button" id="settings-shortcuts">Edit website shortcuts</button>' +
      '<label>Clock format<select class="widget-input" id="settings-clock">' +
      '<option value="auto">System default</option><option value="12">12-hour</option><option value="24">24-hour</option></select></label>' +
      '<label class="settings-check"><input type="checkbox" id="settings-seconds"> Show seconds</label></div>' +
      '<p class="widget-credit">Weather by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo ↗</a></p>' +
      '<div class="widget-actions"><button type="button" id="settings-close">Done</button></div></dialog>';
    const weatherSlot = document.getElementById('weather-slot');
    if (weatherSlot) weatherSlot.append(root.querySelector('[aria-labelledby="weather-title"]'));
    get('weather-settings').onclick = () => {
      const config = get('weather-config');
      config.hidden = !config.hidden;
      get('weather-settings').setAttribute('aria-expanded', String(!config.hidden));
      if (!config.hidden) get('weather-city').focus();
    };
    get('weather-settings').setAttribute('aria-expanded', 'false');
    get('weather-search').onsubmit = searchCity;
    get('weather-locate').onclick = locate;
    get('weather-unit').onclick = () => {
      unit = unit === 'fahrenheit' ? 'celsius' : 'fahrenheit';
      save('unit', unit);
      weatherCache = null;
      loadWeather();
    };
    get('edit-shortcuts').onclick = () => {
      editing = !editing;
      root.classList.toggle('editing-shortcuts', editing);
      get('edit-shortcuts').textContent = editing ? 'Done' : 'Edit';
      renderLinks();
    };
    get('shortcut-cancel').onclick = () => get('shortcut-dialog').close();
    get('shortcut-delete').onclick = () => {
      if (editIndex !== null) { links.splice(editIndex, 1); save('links', links); }
      get('shortcut-dialog').close();
      renderLinks();
    };
    get('shortcut-form').onsubmit = saveShortcut;
    const settings = get('dashboard-settings-dialog');
    get('dashboard-settings-button').onclick = () => settings.showModal();
    get('settings-close').onclick = () => settings.close();
    get('settings-weather').onclick = () => {
      settings.close();
      if (get('weather-config').hidden) get('weather-settings').click();
      else get('weather-city').focus();
    };
    get('settings-unit').onclick = () => {
      get('weather-unit').click();
      get('settings-unit').textContent = 'Temperature unit: ' + (unit === 'fahrenheit' ? '°F' : '°C');
    };
    get('settings-unit').textContent = 'Temperature unit: ' + (unit === 'fahrenheit' ? '°F' : '°C');
    get('settings-shortcuts').onclick = () => {
      settings.close();
      if (!editing) get('edit-shortcuts').click();
      get('shortcut-grid').scrollIntoView({ behavior:'smooth', block:'center' });
    };
    get('settings-clock').value = window.dashboardClockPreferences.hourCycle;
    get('settings-seconds').checked = window.dashboardClockPreferences.seconds;
    const saveClock = () => {
      window.dashboardClockPreferences = {
        hourCycle:get('settings-clock').value, seconds:get('settings-seconds').checked
      };
      save('clock', window.dashboardClockPreferences);
      window.updateHomeClock?.();
    };
    get('settings-clock').onchange = saveClock;
    get('settings-seconds').onchange = saveClock;
    editing = false;
    renderLinks();
    loadWeather();
  }
  function get(id) { return document.getElementById(id); }
  let editing = false;
  let editIndex = null;
  function openShortcut(index) {
    editIndex = index;
    const item = index === null ? { name:'', url:'' } : links[index];
    get('shortcut-dialog-title').textContent = index === null ? 'Add shortcut' : 'Edit shortcut';
    get('shortcut-name').value = item.name;
    get('shortcut-url').value = item.url;
    get('shortcut-error').textContent = '';
    get('shortcut-delete').hidden = index === null;
    get('shortcut-dialog').showModal();
  }
  function saveShortcut(event) {
    event.preventDefault();
    const name = get('shortcut-name').value.trim();
    const url = safeUrl(get('shortcut-url').value);
    if (!name || !url) {
      get('shortcut-error').textContent = 'Enter a name and a valid HTTP or HTTPS website address.';
      return;
    }
    if (editIndex === null) links.push({ name, url });
    else links[editIndex] = { name, url };
    save('links', links);
    get('shortcut-dialog').close();
    renderLinks();
  }
  function renderLinks() {
    const grid = get('shortcut-grid');
    grid.replaceChildren();
    links.forEach((link, index) => {
      const tile = editing ? button('', () => openShortcut(index), 'shortcut-tile') : element('a', null, 'shortcut-tile');
      if (!editing) { tile.href = safeUrl(link.url); tile.target = '_blank'; tile.rel = 'noopener noreferrer'; }
      const icon = element('span', null, 'shortcut-icon');
      const hostname = new URL(safeUrl(link.url)).hostname;
      const image = hostname === 'wowforeverclasses.com' ? './assets/wow-official.png' :
        hostname === 'pathofexile2.com' ? './assets/poe-official.png' : null;
      if (image) {
        const img = element('img');
        img.src = image;
        img.alt = '';
        icon.append(img);
      } else icon.textContent = hostname === 'www.google.com' || hostname === 'google.com' ? 'G' : link.name.slice(0, 2).toUpperCase();
      tile.append(icon, element('span', link.name));
      if (editing) tile.setAttribute('aria-label', 'Edit ' + link.name);
      grid.append(tile);
    });
    if (links.length < 12) {
      const add = button('', () => openShortcut(null), 'shortcut-tile shortcut-add');
      add.append(element('span', '+', 'shortcut-icon'), element('span', 'Add website'));
      grid.append(add);
    }
  }
  function selectPlace(p) {
    if (!validPlace(p)) return;
    place = p;
    save('place', p);
    weatherCache = null;
    get('weather-config').hidden = true;
    get('weather-settings').setAttribute('aria-expanded', 'false');
    get('weather-results').replaceChildren();
    loadWeather();
  }
  async function searchCity(event) {
    event.preventDefault();
    const query = get('weather-city').value.trim();
    const results = get('weather-results');
    if (!query) return;
    const request = ++searchRequest;
    results.textContent = 'Searching…';
    try {
      const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
      url.search = new URLSearchParams({ name:query, count:'5', language:'en', format:'json' });
      const response = await fetch(url, { signal:AbortSignal.timeout(12000) });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (request !== searchRequest || !results.isConnected) return;
      results.replaceChildren();
      for (const city of (data.results || [])) {
        const name = [...new Set([city.name, city.admin1, city.country].filter(Boolean))].join(', ');
        const p = { name, latitude:city.latitude, longitude:city.longitude };
        if (validPlace(p)) results.append(button(name, () => selectPlace(p)));
      }
      if (!results.children.length) results.textContent = 'No matching cities found.';
    } catch { if (request === searchRequest) results.textContent = 'City search unavailable. Try again.'; }
  }
  function locate() {
    const results = get('weather-results');
    if (!navigator.geolocation) { results.textContent = 'Location is unavailable. Search for a city instead.'; return; }
    results.textContent = 'Requesting location…';
    navigator.geolocation.getCurrentPosition(
      pos => selectPlace({ name:'Current location', latitude:pos.coords.latitude, longitude:pos.coords.longitude }),
      () => { results.textContent = 'Location unavailable or permission denied. Search for a city instead.'; },
      { timeout:10000, maximumAge:300000 }
    );
  }
  async function loadWeather() {
    if (!root?.isConnected) return;
    const output = get('weather-output');
    output.closest('section').classList.toggle('has-location', !!place);
    get('weather-unit').textContent = unit === 'fahrenheit' ? 'Switch to °C' : 'Switch to °F';
    if (!place) {
      output.replaceChildren(element('p', 'Choose a city or use your location to see local weather.', 'widget-muted'));
      return;
    }
    const request = ++weatherRequest;
    function display(data) {
      const current = data.current;
      const daily = data.daily;
      if (!current || !Number.isFinite(current.temperature_2m)) throw Error();
      const row = element('div', null, 'weather-current');
      const suffix = unit === 'fahrenheit' ? '°F' : '°C';
      row.append(element('span', Math.round(current.temperature_2m) + suffix, 'weather-temp'),
        element('span', WMO[current.weather_code] || 'Current conditions', 'weather-description'));
      output.replaceChildren(element('p', place.name, 'widget-muted'), row);
      const high = daily?.temperature_2m_max?.[0], low = daily?.temperature_2m_min?.[0];
      const details = [];
      if (Number.isFinite(high) && Number.isFinite(low)) details.push('High ' + Math.round(high) + suffix + ' · Low ' + Math.round(low) + suffix);
      if (Number.isFinite(current.relative_humidity_2m)) details.push('Humidity ' + current.relative_humidity_2m + '%');
      output.append(element('p', details.join('  |  '), 'widget-muted'));
    }
    if (weatherCache && Date.now() - weatherCache.at < 900000) {
      display(weatherCache.data);
      return;
    }
    output.textContent = 'Loading weather…';
    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({
        latitude:String(place.latitude), longitude:String(place.longitude),
        current:'temperature_2m,relative_humidity_2m,weather_code',
        daily:'temperature_2m_max,temperature_2m_min', temperature_unit:unit, timezone:'auto', forecast_days:'1'
      });
      const response = await fetch(url, { signal:AbortSignal.timeout(12000) });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (request !== weatherRequest || !output.isConnected) return;
      display(data);
      weatherCache = { at:Date.now(), data };
    } catch {
      if (request === weatherRequest && output.isConnected) output.textContent = 'Weather unavailable. Please try again later.';
    }
  }
  window.initDashboardWidgets = mount;
  mount();
  setInterval(() => {
    if (document.visibilityState === 'visible' && document.getElementById('dashboard-widgets')) loadWeather();
  }, 900000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && document.getElementById('dashboard-widgets')) loadWeather();
  });
})();
