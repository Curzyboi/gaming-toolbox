import test from 'node:test';
import assert from 'node:assert/strict';
import health from '../assets/site-updated.js';

const { evaluateFeedHealth } = health;
const checked = '2026-12-30T06:00:00Z';
const now = Date.parse('2026-12-30T06:30:00Z');
const success = { conclusion:'success', updated_at:'2026-12-30T06:01:00Z' };

test('reports a recent validated build with a successful run as healthy', () => {
  assert.equal(evaluateFeedHealth(checked, success, now).state, 'healthy');
});
test('warns about a newer failed run or an overdue check', () => {
  assert.equal(evaluateFeedHealth(checked, { ...success, conclusion:'failure' }, now).state, 'warning');
  assert.equal(evaluateFeedHealth(checked, success, now + 7200000).state, 'warning');
});
test('does not claim health when status data is unavailable', () => {
  assert.equal(evaluateFeedHealth(checked, null, now).state, 'unknown');
  assert.equal(evaluateFeedHealth(null, success, now).state, 'unknown');
});
test('ignores a failure older than the successful validation', () => {
  assert.equal(evaluateFeedHealth(checked, { conclusion:'failure', updated_at:'2026-12-30T05:00:00Z' }, now).state, 'healthy');
});
