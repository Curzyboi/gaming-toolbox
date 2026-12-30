import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateFriends, parseCharacter, appendDaily, createBlizzardClient, safeImage } from './friends-gear-core.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = join(root, 'data', 'wow-forever-gear');
const probe = process.argv.includes('--probe');
async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
async function save(path, value) {
  await mkdir(dirname(path), { recursive:true });
  await writeFile(path + '.tmp', JSON.stringify(value, null, 2) + '\n');
  await rename(path + '.tmp', path);
}
const friends = validateFriends(await readJson(join(root, 'data', 'wow-forever-friends.json'), null));
const client = createBlizzardClient({ clientId:process.env.BLIZZARD_CLIENT_ID, clientSecret:process.env.BLIZZARD_CLIENT_SECRET });
const active = [];
let successes = 0;
const iconCache = new Map();

for (const friend of friends) {
  try {
    const base = `/profile/wow/character/${friend.slug}`;
    const profile = await client.request(friend.region, base);
    const equipment = await client.request(friend.region, base + '/equipment');
    if (probe) {
      const items = Array.isArray(equipment?.equipped_items) ? equipment.equipped_items : [];
      console.log(JSON.stringify({ id:friend.id, profileFields:Object.keys(profile).sort(),
        equipmentFields:Object.keys(equipment).sort(), itemFields:Object.keys(items[0] || {}).sort(),
        itemCount:items.length, itemsWithLevels:items.filter(i => typeof i.level?.value === 'number').length }));
      parseCharacter(friend, profile, equipment, null);
      successes++;
      continue;
    }
    let media = null;
    try { media = await client.request(friend.region, base + '/character-media'); }
    catch { console.warn(`${friend.id}: portrait unavailable.`); }
    const icons = {};
    for (const item of equipment.equipped_items || []) {
      const id = item?.item?.id;
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      const key = `${friend.region}:${id}`;
      if (!iconCache.has(key)) {
        let icon = null;
        try {
          const result = await client.request(friend.region, `/data/wow/media/item/${id}`, 'static');
          icon = safeImage(result.assets?.find(a => a.key === 'icon')?.value);
        } catch { /* Item media can be unavailable in Forever. */ }
        iconCache.set(key, icon);
      }
      icons[id] = iconCache.get(key);
    }
    const snapshot = parseCharacter(friend, profile, equipment, media, icons);
    const historyPath = join(data, 'history', friend.id + '.json');
    const history = await readJson(historyPath, []);
    const next = appendDaily(history, snapshot);
    await save(historyPath, next);
    await save(join(data, 'characters', friend.id + '.json'), snapshot);
    active.push(friend.id);
    successes++;
    console.log(`${friend.id}: saved successful snapshot.`);
  } catch (error) {
    console.warn(`${friend.id}: update failed; previous snapshot preserved. ${error.message}`);
    if (!probe) {
      const previous = await readJson(join(data, 'characters', friend.id + '.json'), null);
      if (previous?.id === friend.id) active.push(friend.id);
    }
  }
}
if (friends.length && !successes) throw new Error('No characters updated successfully. Existing data was kept.');
if (!probe) await save(join(data, 'index.json'), active);
console.log(`${probe ? 'Probed' : 'Updated'} ${successes}/${friends.length} characters.`);
