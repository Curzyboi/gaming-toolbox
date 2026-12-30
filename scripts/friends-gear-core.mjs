const regions = { us:'en_US', eu:'en_GB', kr:'ko_KR', tw:'zh_TW' };
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
const idPattern = /^(us|eu|kr|tw)-[a-z0-9]+(?:-[a-z0-9]+)+$/;
const iconHosts = new Set(['render.worldofwarcraft.com', 'render-us.worldofwarcraft.com', 'render-eu.worldofwarcraft.com']);

export function validateFriends(input) {
  if (!Array.isArray(input) || input.length > 100) throw new Error('Friends must be an array of at most 100 characters.');
  const seen = new Set();
  return input.map(f => {
    if (!f || !Object.hasOwn(regions, f.region) || typeof f.slug !== 'string' ||
        !slugPattern.test(f.slug) || f.slug.length > 60 || typeof f.name !== 'string' ||
        !f.name.trim() || f.name.length > 80) throw new Error('Invalid friend configuration.');
    const id = `${f.region}-${f.slug}`;
    if (!idPattern.test(id) || seen.has(id)) throw new Error('Duplicate or invalid character ID.');
    seen.add(id);
    return { id, name:f.name.trim(), slug:f.slug, region:f.region };
  });
}
export function validId(id) { return typeof id === 'string' && idPattern.test(id) && id.length <= 63; }
export function localeFor(region) {
  if (!Object.hasOwn(regions, region)) throw new Error('Unsupported region.');
  return regions[region];
}
export function safeImage(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && iconHosts.has(url.hostname) && !url.username && !url.password && !url.port ? url.href : null;
  } catch { return null; }
}
const text = x => typeof x === 'string' && x.trim() ? x.trim().slice(0, 150) :
  typeof x?.en_US === 'string' ? x.en_US.slice(0, 150) : null;
const number = x => typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : null;
const cosmetic = new Set(['SHIRT', 'TABARD']);

// Forever uses a realm-free character path. Optional fields may be absent.
export function parseCharacter(friend, profile, equipment, media, icons = {}, now = new Date()) {
  if (!profile || !text(profile.name) || !text(profile.character_class?.name) || !number(profile.level) ||
      !Array.isArray(equipment?.equipped_items) || !equipment.equipped_items.length) {
    throw new Error('Unexpected or incomplete Blizzard profile/equipment response.');
  }
  const used = new Set();
  const items = equipment.equipped_items.map(e => {
    const slot = text(e?.slot?.type);
    const id = number(e?.item?.id);
    const name = text(e?.name) || text(e?.item?.name);
    if (!slot || !id || !name || used.has(slot)) throw new Error('Incomplete or duplicate equipped item.');
    used.add(slot);
    return {
      slot, slotName:text(e.slot.name) || slot, id, name,
      itemLevel:number(e.level?.value), quality:text(e.quality?.type)?.toLowerCase() || 'unknown',
      icon:safeImage(icons[id])
    };
  });
  const counted = items.filter(i => !cosmetic.has(i.slot));
  const known = counted.filter(i => i.itemLevel !== null);
  const complete = counted.length > 0 && known.length === counted.length;
  const total = complete ? known.reduce((sum, i) => sum + i.itemLevel, 0) : null;
  const portrait = Array.isArray(media?.assets) ? media.assets.find(a => a.key === 'avatar')?.value : null;
  const login = number(profile.last_login_timestamp);
  return {
    id:friend.id, slug:friend.slug, region:friend.region,
    name:[text(profile.name), text(profile.surname)].filter(Boolean).join(' ') || friend.name,
    className:text(profile.character_class.name), level:profile.level,
    portrait:safeImage(portrait), totalItemLevel:total,
    averageItemLevel:total === null ? null : Math.round(total / counted.length * 100) / 100,
    knownItemLevels:known.length, countedSlots:counted.length,
    reportedEquippedItemLevel:number(profile.equipped_item_level),
    lastLoginAt:login && Number.isFinite(new Date(login).getTime()) ? new Date(login).toISOString() : null,
    updatedAt:now.toISOString(), items
  };
}

export function appendDaily(history, snapshot) {
  if (!Array.isArray(history)) throw new Error('Invalid existing history.');
  const day = snapshot.updatedAt.slice(0, 10);
  if (history.some(s => s.updatedAt?.slice(0, 10) === day)) return history;
  return [...history, snapshot].sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt));
}
export function compareSlots(previous, current) {
  const old = new Map((previous?.items || []).map(i => [i.slot, i]));
  return (current?.items || []).flatMap(item => {
    const before = old.get(item.slot);
    if (before?.id === item.id && before?.itemLevel === item.itemLevel) return [];
    const delta = before?.itemLevel != null && item.itemLevel != null ? item.itemLevel - before.itemLevel : null;
    return [{ slot:item.slot, before:before || null, after:item,
      kind:!before ? 'equipped' : delta > 0 ? 'upgrade' : delta < 0 ? 'downgrade' : 'replaced' }];
  });
}

export function createBlizzardClient({ clientId, clientSecret, fetcher = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)) }) {
  if (!clientId || !clientSecret) throw new Error('Set BLIZZARD_CLIENT_ID and BLIZZARD_CLIENT_SECRET.');
  let token;
  async function authenticate() {
    const response = await fetcher('https://oauth.battle.net/token', {
      method:'POST', headers:{ Authorization:'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),
        'Content-Type':'application/x-www-form-urlencoded' }, body:'grant_type=client_credentials',
      signal:AbortSignal.timeout(20000), redirect:'error'
    });
    if (!response.ok) throw new Error(`Blizzard OAuth HTTP ${response.status}.`);
    token = (await response.json()).access_token;
    if (typeof token !== 'string' || !token) throw new Error('Blizzard OAuth returned no token.');
  }
  async function request(region, path, namespace = 'profile') {
    const locale = localeFor(region);
    // Callers supply only locally constructed paths. Never follow API-provided URLs.
    if (!/^\/(?:profile\/wow\/character\/[a-z0-9-]+(?:\/(?:equipment|character-media))?|data\/wow\/media\/item\/\d+)$/.test(path)) {
      throw new Error('Invalid Blizzard API path.');
    }
    const url = new URL(path, `https://${region}.api.blizzard.com`);
    url.searchParams.set('namespace', `${namespace}-forever-${region}`);
    url.searchParams.set('locale', locale);
    if (!token) await authenticate();
    for (let attempt = 0; attempt < 4; attempt++) {
      let response;
      try {
        response = await fetcher(url, { headers:{ Authorization:`Bearer ${token}`, Accept:'application/json' },
          signal:AbortSignal.timeout(20000), redirect:'error' });
      } catch {
        if (attempt === 3) throw new Error('Blizzard network request failed.');
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      if (response.status === 401 && attempt === 0) { await authenticate(); continue; }
      if ((response.status === 429 || response.status >= 500) && attempt < 3) {
        const retry = Number(response.headers.get('retry-after'));
        await sleep(Math.min(60000, Math.max(1000 * 2 ** attempt, Number.isFinite(retry) ? retry * 1000 : 0)));
        continue;
      }
      if (!response.ok) throw new Error(`Blizzard API HTTP ${response.status}.`);
      return response.json();
    }
    throw new Error('Blizzard API retry limit reached.');
  }
  return { request };
}
