(function () {
  'use strict';
  const DEFAULT_LINKS = [];
  const WMO = {
    0:'Clear sky', 1:'Mostly clear', 2:'Partly cloudy', 3:'Overcast',
    45:'Fog', 48:'Freezing fog', 51:'Light drizzle', 53:'Drizzle', 55:'Heavy drizzle',
    56:'Freezing drizzle', 57:'Freezing drizzle', 61:'Light rain', 63:'Rain', 65:'Heavy rain',
    66:'Freezing rain', 67:'Freezing rain', 71:'Light snow', 73:'Snow', 75:'Heavy snow',
    77:'Snow grains', 80:'Light showers', 81:'Rain showers', 82:'Heavy showers',
    85:'Snow showers', 86:'Heavy snow showers', 95:'Thunderstorm', 96:'Thunderstorm with hail', 99:'Thunderstorm with hail'
  };
  function weatherCondition(code, isDay) {
    const label = code === 0 ? (isDay ? 'Sunny' : 'Clear') :
      code === 1 ? (isDay ? 'Mostly sunny' : 'Mostly clear') : WMO[code] || 'Current conditions';
    const icon = code === 0 || code === 1 ? (isDay ? 'sun' : 'moon') :
      code === 2 ? (isDay ? 'partly-sunny' : 'partly-night') : code === 3 ? 'cloud' :
      code >= 95 ? 'storm' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' :
      code >= 51 && code <= 82 ? 'rain' : 'fog';
    return { label, icon };
  }
  function forecastDays(data) {
    const daily = data?.daily;
    if (!Array.isArray(daily?.time)) return [];
    return daily.time.slice(0, 5).map((date, i) => ({
      date,
      code:daily.weather_code?.[i],
      high:daily.temperature_2m_max?.[i], low:daily.temperature_2m_min?.[i]
    }));
  }
  const WEATHER_PATHS = {
    sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
    moon:'M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5Z',
    cloud:'M7 18h11a4 4 0 0 0 .5-8 6.5 6.5 0 0 0-12.2 1.5A3.3 3.3 0 0 0 7 18Z',
    'partly-sunny':'M12 2v2 M4 5l2 2 M2 11h2 M18 5l-2 2 M8 11a4 4 0 0 1 8-1 M9 20h10a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.4 1.2A3 3 0 0 0 9 20Z',
    'partly-night':'M14 3a6 6 0 0 0-6 8 M8 20h11a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.4 1.2A3 3 0 0 0 8 20Z',
    rain:'M6 14h12a4 4 0 0 0 .5-8 6.5 6.5 0 0 0-12.2 1.5A3.3 3.3 0 0 0 6 14Z M8 17l-1 3 M13 17l-1 3 M18 17l-1 3',
    snow:'M6 13h12a4 4 0 0 0 .5-8A6.5 6.5 0 0 0 6.3 6.5 3.3 3.3 0 0 0 6 13Z M8 17v4 M6 19h4 M16 17v4 M14 19h4',
    storm:'M6 13h12a4 4 0 0 0 .5-8A6.5 6.5 0 0 0 6.3 6.5 3.3 3.3 0 0 0 6 13Z M13 14l-4 5h4l-2 4 6-7h-4l2-2',
    fog:'M4 9h16 M2 13h20 M5 17h14'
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
  if (typeof module !== 'undefined' && module.exports) module.exports = { safeUrl, validPlace, WMO, weatherCondition, forecastDays };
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
  function weatherIcon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'weather-symbol');
    svg.setAttribute('aria-hidden', 'true');
    function shape(tag, attrs) {
      const node = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      svg.append(node);
    }
    const path = (d, fill, stroke = 'none', width = 1.6) =>
      shape('path', { d, fill, stroke, 'stroke-width':width, 'stroke-linecap':'round', 'stroke-linejoin':'round' });
    const sun = (cx, cy, radius) => {
      shape('circle', { cx, cy, r:radius + 1, fill:'#f59e0b' });
      shape('circle', { cx, cy, r:radius, fill:'#ffbf32' });
    };
    const cloud = () => {
      path('M6.5 19h11a4.3 4.3 0 0 0 .2-8.6 6.2 6.2 0 0 0-11.7 1.7A3.5 3.5 0 0 0 6.5 19Z', '#aab8c7');
      path('M6.5 17.9h11a3.7 3.7 0 0 0 .2-7.4A5.8 5.8 0 0 0 6.4 12a3 3 0 0 0 .1 5.9Z', '#e4eaf1');
    };
    if (name === 'sun') {
      path('M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2', 'none', '#f9b72d', 1.7);
      sun(12, 12, 5);
    } else if (name === 'moon') path(WEATHER_PATHS.moon, '#c5d4ec');
    else if (name === 'partly-sunny' || name === 'partly-night') {
      if (name === 'partly-sunny') sun(8, 8, 4.5);
      else path('M12 3a6 6 0 1 0 2 10A7 7 0 0 1 12 3Z', '#c5d4ec');
      cloud();
    } else if (name === 'cloud') cloud();
    else if (name === 'rain' || name === 'snow' || name === 'storm') {
      path('M6 14h12a4 4 0 0 0 .5-8A6.5 6.5 0 0 0 6.3 7.5 3.3 3.3 0 0 0 6 14Z', '#c7d2df');
      if (name === 'rain') path('M8 17l-1 4 M13 17l-1 4 M18 17l-1 4', 'none', '#65b8f5', 2);
      if (name === 'snow') path('M8 17v5 M5.5 19.5h5 M16 17v5 M13.5 19.5h5', 'none', '#bce5ff', 1.5);
      if (name === 'storm') path('M13 14l-4 5h4l-2 4 6-7h-4l2-2Z', '#ffbf32');
    } else path(WEATHER_PATHS.fog, 'none', '#aab8c7', 2);
    return svg;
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
  if (!read('gameDefaultsRemoved', false)) {
    links = links.filter(l => !(
      (l.name === 'WoW Forever' && safeUrl(l.url) === 'https://wowforeverclasses.com/updates') ||
      (l.name === 'PoE 2' && safeUrl(l.url) === 'https://pathofexile2.com/community/patch-notes')
    ));
    save('links', links);
    save('gameDefaultsRemoved', true);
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
      icon.textContent = link.name.slice(0, 2).toUpperCase();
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
  async function loadWeather(force = false) {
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
      if (!current || !Number.isFinite(current.temperature_2m)) throw Error();
      const suffix = unit === 'fahrenheit' ? '°F' : '°C';
      const currentCondition = weatherCondition(current.weather_code, current.is_day === 1);
      const currentRow = element('div', null, 'weather-current');
      currentRow.append(weatherIcon(currentCondition.icon),
        element('span', Math.round(current.temperature_2m) + suffix, 'weather-temp'),
        element('span', currentCondition.label, 'weather-description'),
        element('span', place.name.split(',')[0], 'widget-muted'));
      const days = forecastDays(data);
      const grid = element('div', null, 'forecast-grid');
      for (const [index, day] of days.entries()) {
        const date = new Date(day.date + 'T12:00:00');
        const label = index === 0 ? 'Today' : Number.isFinite(date.getTime())
          ? new Intl.DateTimeFormat(undefined, { weekday:'short' }).format(date) : 'Forecast';
        const condition = weatherCondition(day.code, true);
        const tile = element('div', null, 'forecast-tile');
        tile.append(element('div', label, 'forecast-day'), weatherIcon(condition.icon),
          element('span', condition.label, 'widget-sr-only'));
        if (Number.isFinite(day.high) && Number.isFinite(day.low)) {
          const range = element('div', null, 'forecast-range');
          range.append(element('span', Math.round(day.high) + '°', 'forecast-high'),
            element('span', Math.round(day.low) + '°', 'forecast-low'));
          range.setAttribute('aria-label', 'High ' + Math.round(day.high) + suffix + ', low ' + Math.round(day.low) + suffix);
          tile.append(range);
        }
        grid.append(tile);
      }
      output.replaceChildren(currentRow, ...(days.length ? [grid] : []));
    }
    if (!force && weatherCache && Date.now() - weatherCache.at < 900000) {
      display(weatherCache.data);
      return;
    }
    output.textContent = 'Loading weather…';
    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({
        latitude:String(place.latitude), longitude:String(place.longitude),
        current:'temperature_2m,weather_code,is_day', daily:'weather_code,temperature_2m_max,temperature_2m_min',
        temperature_unit:unit, timezone:'auto', forecast_days:'5'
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
    if (document.visibilityState === 'visible' && document.getElementById('dashboard-widgets')) loadWeather(true);
  }, 900000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && document.getElementById('dashboard-widgets')) loadWeather();
  });
})();
