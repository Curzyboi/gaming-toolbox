import test from 'node:test';
import assert from 'node:assert/strict';
import widgets from '../assets/dashboard-widgets.js';

test('shortcuts accept web addresses and reject executable or credentialed URLs', () => {
  assert.equal(widgets.safeUrl('example.com'), 'https://example.com/');
  assert.equal(widgets.safeUrl('https://example.com/path'), 'https://example.com/path');
  for (const url of ['javascript:alert(1)', 'data:text/html,test', 'file:///etc/passwd', 'https://user:pass@example.com', '']) {
    assert.equal(widgets.safeUrl(url), null);
  }
});

test('weather locations require valid coordinates', () => {
  assert.equal(widgets.validPlace({ name:'City', latitude:45, longitude:-90 }), true);
  assert.equal(widgets.validPlace({ name:'City', latitude:91, longitude:0 }), false);
  assert.equal(widgets.validPlace({ name:'City', latitude:0, longitude:181 }), false);
  assert.equal(widgets.validPlace(null), false);
});
