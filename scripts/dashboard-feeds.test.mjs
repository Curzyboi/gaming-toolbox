import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('dashboard reloads both tiles on a new deployment and keeps content on failure', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(match => match[1]).find(source => source.includes('let publishedFeedVersion'));
  assert(script, 'dashboard feed script exists');
  const target = () => ({ dataset:{}, isConnected:true, innerHTML:'', querySelector:() => null });
  const targets = { 'home-wow-feed':target(), 'home-poe-feed':target() };
  const document = {
    getElementById:id => targets[id] || null,
    body:{ classList:{ contains:() => true } }
  };
  let listener, version = 1, fail = false;
  const requests = [];
  const window = { addEventListener:(_, callback) => { listener = callback; } };
  const storage = { getItem:() => null, setItem:() => {} };
  const fetch = async url => {
    requests.push(url);
    if (fail) throw Error('Unavailable');
    const wow = url.includes('wow-forever');
    return { ok:true, json:async () => [{
      title:'Update ' + version, category:'hotfix', updatedAt:'2026-12-30T15:00:00Z',
      url: wow ? 'https://worldofwarcraft.blizzard.com/en-us/news/123' :
        'https://pathofexile2.com/community/post/123'
    }] };
  };
  runInNewContext(script, { window, document, fetch, localStorage:storage, sessionStorage:storage, AbortSignal, Intl, Date });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  assert.match(targets['home-wow-feed'].innerHTML, /Update 1/);
  assert.match(targets['home-poe-feed'].innerHTML, /Update 1/);
  version = 2;
  listener({ detail:{ builtAt:'2026-12-30T16:00:00Z' } });
  await settle();
  assert.match(targets['home-wow-feed'].innerHTML, /Update 2/);
  assert.match(targets['home-poe-feed'].innerHTML, /Update 2/);
  assert(requests.slice(-2).every(url => url.includes('?build=')));
  fail = true;
  listener({ detail:{ builtAt:'2026-12-30T17:00:00Z' } });
  await settle();
  assert.match(targets['home-wow-feed'].innerHTML, /Update 2/);
});
