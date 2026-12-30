import test from 'node:test';
import assert from 'node:assert/strict';
import health from '../assets/site-updated.js';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('only a newer valid build triggers a feed refresh', () => {
  const first = '2026-12-30T14:00:00Z';
  assert.equal(health.isNewDeployment(first, '2026-12-30T15:00:00Z'), true);
  assert.equal(health.isNewDeployment(first, first), false);
  assert.equal(health.isNewDeployment(first, '2026-12-30T13:00:00Z'), false);
  assert.equal(health.isNewDeployment(first, 'invalid'), false);
  assert.equal(health.isNewDeployment(null, first), false);
});

test('status polling notifies the dashboard once per newer deployment', async () => {
  const source = await readFile(new URL('../assets/site-updated.js', import.meta.url), 'utf8');
  const events = [];
  let builtAt = '2026-12-30T14:00:00Z';
  const window = { dispatchEvent: event => events.push(event) };
  const document = {
    getElementById: id => id === 'site-updated' ? {} : null,
    addEventListener() {}
  };
  runInNewContext(source, {
    window, document, AbortSignal, Intl, Date, setInterval() {},
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    fetch: async () => ({ ok:true, json:async () => ({ builtAt, feedsCheckedAt:builtAt }) })
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(events.length, 0);
  builtAt = '2026-12-30T15:00:00Z';
  await window.refreshSiteStatus();
  await window.refreshSiteStatus();
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'dashboard:deployment');
  assert.equal(events[0].detail.builtAt, builtAt);
});
