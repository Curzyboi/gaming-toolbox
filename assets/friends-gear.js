const $ = id => document.getElementById(id);
const base = './data/wow-forever-gear/';
const idPattern = /^(us|eu|kr|tw)-[a-z0-9]+(?:-[a-z0-9]+)+$/;
const slots = ['HEAD','NECK','SHOULDER','BACK','CHEST','WRIST','HAND','WAIST','LEG','FEET',
  'FINGER_1','FINGER_2','TRINKET_1','TRINKET_2','MAIN_HAND','OFF_HAND','RANGED','SHIRT','TABARD'];
const quality = new Set(['poor','common','uncommon','rare','epic','legendary','artifact','heirloom']);
const hosts = new Set(['render.worldofwarcraft.com','render-us.worldofwarcraft.com','render-eu.worldofwarcraft.com']);
const roster = new Map();
let range = 30;
const number = n => typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString(undefined,{maximumFractionDigits:2}) : '—';
const date = s => s && Number.isFinite(Date.parse(s)) ? new Date(s).toLocaleString() : 'Unknown';
const el = (tag, text, cls) => { const node = document.createElement(tag); if (text != null) node.textContent = text; if (cls) node.className = cls; return node; };
function imageUrl(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && hosts.has(u.hostname) && !u.username && !u.password && !u.port ? u.href : null; } catch { return null; }
}
function picture(url, label, cls) {
  const safe = imageUrl(url);
  if (!safe) return el('span', '◇', 'placeholder');
  const img = el('img', null, cls); img.src = safe; img.alt = label; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => img.replaceWith(el('span','◇','placeholder')), {once:true});
  return img;
}
async function getJson(path) {
  const r = await fetch(path, {cache:'no-store', signal:AbortSignal.timeout(15000)});
  if (!r.ok) throw new Error('Data unavailable');
  return r.json();
}
function baseline(history, current, days) {
  const end = Date.parse(current.updatedAt), start = end - days * 86400000;
  const earlier = history.filter(s => Date.parse(s.updatedAt) < end && s.updatedAt.slice(0,10) !== current.updatedAt.slice(0,10));
  return earlier.filter(s => Date.parse(s.updatedAt) <= start).at(-1) || earlier[0] || null;
}
function changeLabel(history, current, days) {
  const before = baseline(history, current, days);
  if (before?.averageItemLevel == null || current.averageItemLevel == null) return 'Progress unavailable';
  const d = Math.round((current.averageItemLevel - before.averageItemLevel) * 100) / 100;
  return `${d > 0 ? '+' : ''}${number(d)} avg since ${new Date(before.updatedAt).toLocaleDateString()}`;
}
function identity(c) {
  const row = el('div', null, 'identity');
  row.append(picture(c.portrait, '', 'portrait'));
  const label = el('div'); label.append(el('h3', c.name), el('p', `Level ${c.level} · ${c.className}`));
  row.append(label); return row;
}
function renderCards() {
  const query = $('search').value.trim().toLowerCase(), cls = $('class-filter').value, sort = $('sort').value;
  const entries = [...roster.values()].filter(({current:c}) => c.name.toLowerCase().includes(query) && (!cls || c.className === cls));
  entries.sort(({current:a},{current:b}) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'class' ?
    a.className.localeCompare(b.className) || a.name.localeCompare(b.name) :
    (b.averageItemLevel ?? -Infinity) - (a.averageItemLevel ?? -Infinity) || a.name.localeCompare(b.name));
  const cards = $('cards'); cards.replaceChildren();
  if (!entries.length) cards.append(el('p','No characters match the filters.'));
  for (const {current:c, history} of entries) {
    const card = el('a', null, 'card'); card.href = '#' + c.id;
    card.append(identity(c), el('div', `${number(c.averageItemLevel)} avg`, 'metric'),
      el('p', changeLabel(history, c, 7), 'delta'), el('small', `Updated ${date(c.updatedAt)}`));
    cards.append(card);
  }
}
function slotCard(item, label, previous) {
  const node = el('div', null, 'slot');
  node.append(picture(item?.icon, '', 'item-icon'));
  const body = el('div'); body.append(el('small', label));
  const q = quality.has(item?.quality) ? item.quality : 'common';
  body.append(el('strong', item?.name || 'Empty / unavailable', `quality-${q}`));
  if (item) {
    body.append(el('small', `Item level ${number(item.itemLevel)} · ${item.quality}`));
    if (previous?.itemLevel != null && item.itemLevel != null && item.itemLevel > previous.itemLevel) body.append(el('span','Upgrade','badge'));
  }
  node.append(body); return node;
}
function chart(history, current) {
  const ns = 'http://www.w3.org/2000/svg';
  const points = [...history.filter(s => Date.parse(s.updatedAt) < Date.parse(current.updatedAt)), current]
    .filter(s => typeof s.averageItemLevel === 'number' && Number.isFinite(s.averageItemLevel));
  const start = Date.parse(current.updatedAt) - range * 86400000;
  const shown = points.filter(s => Date.parse(s.updatedAt) >= start);
  if (!shown.length) return el('p','No item-level data for this period.');
  const values = shown.map(s => s.averageItemLevel), min = Math.min(...values), max = Math.max(...values);
  const svg = document.createElementNS(ns,'svg'); svg.setAttribute('viewBox','0 0 600 180'); svg.setAttribute('class','chart');
  svg.setAttribute('role','img'); svg.setAttribute('aria-label','Average equipped item level over time');
  const firstTime = Date.parse(shown[0].updatedAt), lastTime = Date.parse(shown.at(-1).updatedAt);
  const x = i => lastTime === firstTime ? 320 : 48 + (Date.parse(shown[i].updatedAt)-firstTime) / (lastTime-firstTime) * 532;
  const y = n => max === min ? 80 : 145 - (n-min) / (max-min) * 120;
  for (const n of [...new Set([min,max])]) {
    const line = document.createElementNS(ns,'line'); for (const [k,v] of Object.entries({x1:48,x2:580,y1:y(n),y2:y(n),class:'grid'})) line.setAttribute(k,v);
    const label = document.createElementNS(ns,'text'); label.setAttribute('x','2'); label.setAttribute('y',String(y(n)+4)); label.textContent = number(n); svg.append(line,label);
  }
  const line = document.createElementNS(ns,'polyline'); line.setAttribute('class','line');
  line.setAttribute('points', shown.map((s,i) => `${x(i)},${y(s.averageItemLevel)}`).join(' ')); svg.append(line);
  shown.forEach((s,i) => { const dot = document.createElementNS(ns,'circle'); dot.setAttribute('cx',x(i)); dot.setAttribute('cy',y(s.averageItemLevel)); dot.setAttribute('r','3');
    const title = document.createElementNS(ns,'title'); title.textContent = `${date(s.updatedAt)} · ${number(s.averageItemLevel)}`; dot.append(title); svg.append(dot); });
  const first = document.createElementNS(ns,'text'); first.setAttribute('x','48'); first.setAttribute('y','172'); first.textContent = new Date(shown[0].updatedAt).toLocaleDateString();
  const last = document.createElementNS(ns,'text'); last.setAttribute('x','580'); last.setAttribute('y','172'); last.setAttribute('text-anchor','end'); last.textContent = new Date(current.updatedAt).toLocaleDateString();
  svg.append(first,last); return svg;
}
function renderDetail(c, history) {
  const detail = $('detail'); detail.replaceChildren();
  const head = el('div',null,'detail-head');
  const back = el('a','← All friends'); back.href = '#';
  const armory = el('a','Blizzard Armory ↗'); const locale = {us:'en-us',eu:'en-gb',kr:'ko-kr',tw:'zh-tw'}[c.region];
  armory.href = `https://worldofwarcraft.blizzard.com/${locale}/forever/${c.region}/armory/character/${c.slug}`;
  armory.target = '_blank'; armory.rel = 'noopener noreferrer'; head.append(back,armory); detail.append(head,identity(c));
  const summary = el('div',null,'summary');
  for (const [label,value] of [['Average equipped',number(c.averageItemLevel)],['Total equipped',number(c.totalItemLevel)],['Last updated',date(c.updatedAt)]]) {
    const box = el('div',null,'box'); box.append(el('small',label),el('strong',value)); summary.append(box);
  }
  detail.append(summary,el('p',`Item levels known for ${c.knownItemLevels} of ${c.countedSlots} counted slots. Last logout ${date(c.lastLoginAt)}.`));
  const gear = el('section',null,'box'); gear.append(el('h2','Equipped gear'));
  const layout = el('div',null,'equipment'), left = el('div',null,'slot-list'), right = el('div',null,'slot-list'), figure = el('div',null,'figure');
  figure.append(picture(c.portrait,'Character portrait','portrait'));
  const previous = history.filter(s => s.updatedAt.slice(0,10) < c.updatedAt.slice(0,10)).at(-1);
  const old = new Map((previous?.items || []).map(i => [i.slot,i]));
  const items = new Map(c.items.map(i => [i.slot,i]));
  const allSlots = [...new Set([...slots.filter(s => !['SHIRT','TABARD'].includes(s)), ...c.items.map(i => i.slot)])];
  allSlots.forEach((slot,i) => { const item = items.get(slot); const label = item?.slotName || slot.replaceAll('_',' ').toLowerCase();
    (i % 2 === 0 ? left : right).append(slotCard(item,label,old.get(slot))); });
  layout.append(left,figure,right); gear.append(layout); detail.append(gear);
  const progress = el('section',null,'box'); progress.append(el('h2','Gear progression'));
  const controls = el('div',null,'range'); const plot = el('div');
  function draw() {
    controls.replaceChildren(); plot.replaceChildren(el('p',changeLabel(history,c,range)),chart(history,c));
    const before = baseline(history,c,range);
    if (before?.totalItemLevel != null && c.totalItemLevel != null) {
      const delta = c.totalItemLevel - before.totalItemLevel;
      plot.append(el('p',`Total item level change ${delta > 0 ? '+' : ''}${number(delta)}`));
    }
    for (const days of [7,30,90]) { const b = el('button',`${days} days`); b.type = 'button'; b.setAttribute('aria-pressed',String(days === range)); b.onclick = () => {range = days; draw();}; controls.append(b); }
  }
  progress.append(controls,plot); draw(); detail.append(progress);
  const changes = el('section',null,'box'); changes.append(el('h2','Changes since previous daily snapshot'));
  if (!previous) changes.append(el('p','A previous daily snapshot is needed to compare gear.'));
  else {
    const list = el('div',null,'changes');
    for (const slot of new Set([...old.keys(), ...items.keys()])) {
      const a = old.get(slot), b = items.get(slot);
      if (a?.id === b?.id && a?.itemLevel === b?.itemLevel) continue;
      const delta = a?.itemLevel != null && b?.itemLevel != null ? b.itemLevel - a.itemLevel : null;
      const kind = !a ? 'Newly equipped' : !b ? 'Unequipped' : delta > 0 ? 'Upgrade' : delta < 0 ? 'Downgrade' : 'Replaced';
      list.append(el('div',`${kind} · ${slot.replaceAll('_',' ')} · ${a?.name || 'Empty'} → ${b?.name || 'Empty'} · ${new Date(c.updatedAt).toLocaleDateString()}`,'change'));
    }
    if (!list.childElementCount) list.append(el('p','No slot changes detected.'));
    changes.append(list);
  }
  detail.append(changes);
}
function route() {
  const id = location.hash.slice(1), entry = roster.get(id);
  $('roster').hidden = Boolean(entry) || !roster.size;
  $('detail').hidden = !entry;
  if (entry) renderDetail(entry.current, entry.history);
  else if (roster.size) renderCards();
}
async function init() {
  try {
    const ids = await getJson(base + 'index.json');
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !idPattern.test(id))) throw new Error('Invalid tracker index');
    let failed = 0;
    await Promise.all(ids.map(async id => {
      try {
        const [current,history] = await Promise.all([getJson(base + `characters/${id}.json`),getJson(base + `history/${id}.json`)]);
        if (current.id !== id || !idPattern.test(current.id) || !Array.isArray(current.items) || !Array.isArray(history) ||
            !['us','eu','kr','tw'].includes(current.region) || !/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(current.slug)) throw new Error('Invalid character');
        roster.set(id,{current,history:history.sort((a,b) => Date.parse(a.updatedAt)-Date.parse(b.updatedAt))});
      } catch { failed++; }
    }));
    const classes = [...new Set([...roster.values()].map(e => e.current.className))].sort();
    for (const cls of classes) { const opt = el('option',cls); opt.value = cls; $('class-filter').append(opt); }
    $('status').textContent = !ids.length ? 'No successful snapshots yet. Configure friends and run the daily workflow.' :
      failed ? `${failed} character snapshot(s) could not be loaded.` : '';
    route();
  } catch { $('status').textContent = 'The friends gear data is unavailable right now.'; }
}
for (const id of ['search','class-filter','sort']) $(id).addEventListener(id === 'search' ? 'input' : 'change',renderCards);
window.addEventListener('hashchange',route);
init();
