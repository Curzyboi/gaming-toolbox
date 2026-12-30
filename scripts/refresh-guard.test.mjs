import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_AGE_MS, needsBackup } from './refresh-guard.mjs';

test('backup skips recent deployments and retries overdue or invalid status', () => {
  const now = Date.parse('2026-12-30T16:47:00Z');
  assert.equal(needsBackup({ builtAt: new Date(now - MAX_AGE_MS + 1).toISOString() }, now), false);
  assert.equal(needsBackup({ builtAt: new Date(now - MAX_AGE_MS).toISOString() }, now), true);
  assert.equal(needsBackup({ builtAt: new Date(now + 1).toISOString() }, now), true);
  assert.equal(needsBackup({}, now), true);
  assert.equal(needsBackup(null, now), true);
});
