import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateFriends, validId, parseCharacter, appendDaily, compareSlots, createBlizzardClient, safeImage } from './friends-gear-core.mjs';

const [friend] = validateFriends([{name:'Test Hero', slug:'test-hero', region:'us'}]);
const profile = { name:'Test', surname:'Hero', character_class:{name:'Warrior'}, level:60, last_login_timestamp:1700000000000 };
const item = (slot, id, level) => ({slot:{type:slot,name:slot}, item:{id}, name:'Item '+id,
  quality:{type:'EPIC'}, ...(level == null ? {} : {level:{value:level}})});
const equipment = {equipped_items:[item('HEAD',1,40),item('CHEST',2,60),item('SHIRT',3,1)]};
const day = new Date('2026-01-01T12:00:00Z');

test('validates realm-free IDs and rejects paths and duplicates', () => {
  assert.equal(friend.id,'us-test-hero');
  assert(!validId('us-../../secret'));
  assert.throws(() => validateFriends([{name:'X',slug:'Test-Hero',region:'us'}]));
  assert.throws(() => validateFriends([friend,friend]));
});
test('maps equipment and excludes cosmetics without treating empty slots as zero', () => {
  const c = parseCharacter(friend,profile,equipment,{assets:[{key:'avatar',value:'https://render.worldofwarcraft.com/us/avatar.jpg'}]}, {}, day);
  assert.equal(c.totalItemLevel,100); assert.equal(c.averageItemLevel,50); assert.equal(c.countedSlots,2);
  assert.equal(c.items[0].quality,'epic'); assert(c.portrait); assert.equal(c.updatedAt,day.toISOString());
});
test('unknown levels remain unknown and invalid responses cannot erase a snapshot', () => {
  const c = parseCharacter(friend,profile,{equipped_items:[item('HEAD',1,null)]},null,{},day);
  assert.equal(c.totalItemLevel,null); assert.equal(c.averageItemLevel,null); assert.equal(c.knownItemLevels,0);
  assert.throws(() => parseCharacter(friend,profile,{equipped_items:[]},null));
  assert.throws(() => parseCharacter(friend,profile,{equipped_items:[item('HEAD',1,1),item('HEAD',2,2)]},null));
  assert.equal(safeImage('https://evil.example/icon.jpg'),null);
});
test('daily history is append-only and detects slot changes', () => {
  const a = parseCharacter(friend,profile,equipment,null,{},day);
  const b = parseCharacter(friend,profile,{equipped_items:[item('HEAD',4,45)]},null,{},new Date('2026-01-02T12:00:00Z'));
  assert.equal(appendDaily([a],a).length,1);
  assert.equal(appendDaily([a],b).length,2);
  assert.equal(compareSlots(a,b).find(x => x.slot === 'HEAD').kind,'upgrade');
});
test('client uses OAuth and Forever namespace, retries rate limits', async () => {
  const calls = []; let attempts = 0;
  const fetcher = async (url, options) => {
    calls.push([String(url),options]);
    if (String(url).includes('oauth.battle.net')) return Response.json({access_token:'test-token'});
    if (!attempts++) return new Response('',{status:429,headers:{'retry-after':'1'}});
    return Response.json(equipment);
  };
  const client = createBlizzardClient({clientId:'test',clientSecret:'test',fetcher,sleep:async () => {}});
  const result = await client.request('us','/profile/wow/character/test-hero/equipment');
  assert.equal(result.equipped_items.length,3); assert.equal(calls.length,3);
  assert(calls[1][0].includes('namespace=profile-forever-us')); assert(calls[1][0].includes('locale=en_US'));
  assert.equal(calls[1][1].headers.Authorization,'Bearer test-token');
  await assert.rejects(client.request('us','/../../evil'));
});

test('snapshot command preserves daily history and keeps data on failure', async () => {
  const root = await mkdtemp(join(tmpdir(),'friends-gear-test-'));
  const run = promisify(execFile);
  try {
    await mkdir(join(root,'scripts'));
    await mkdir(join(root,'data'),{recursive:true});
    for (const file of ['friends-gear-core.mjs','update-wow-forever-gear.mjs']) {
      await copyFile(new URL('./'+file,import.meta.url),join(root,'scripts',file));
    }
    await writeFile(join(root,'data/wow-forever-friends.json'),JSON.stringify([friend]));
    const mock = join(root,'mock-fetch.mjs');
    await writeFile(mock, `globalThis.fetch = async url => {
      const path = String(url);
      if (path.includes('oauth.battle.net')) return Response.json({access_token:'test'});
      if (process.env.MOCK_FAIL) return new Response('',{status:404});
      if (path.includes('/equipment')) return Response.json(${JSON.stringify(equipment)});
      if (path.includes('/character-media') || path.includes('/media/item/')) return Response.json({assets:[]});
      return Response.json(${JSON.stringify(profile)});
    };`);
    const args = ['--import',pathToFileURL(mock).href,join(root,'scripts/update-wow-forever-gear.mjs')];
    const env = {...process.env,BLIZZARD_CLIENT_ID:'test',BLIZZARD_CLIENT_SECRET:'test'};
    await run(process.execPath,args,{env});
    const history = join(root,'data/wow-forever-gear/history/us-test-hero.json');
    const current = join(root,'data/wow-forever-gear/characters/us-test-hero.json');
    await run(process.execPath,args,{env});
    assert.equal(JSON.parse(await readFile(history,'utf8')).length,1);
    const saved = await readFile(current,'utf8');
    await assert.rejects(run(process.execPath,args,{env:{...env,MOCK_FAIL:'1'}}));
    assert.equal(await readFile(current,'utf8'),saved);
    assert.equal(JSON.parse(await readFile(history,'utf8')).length,1);
  } finally { await rm(root,{recursive:true,force:true}); }
});
