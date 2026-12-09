const test = require('node:test');
const assert = require('node:assert/strict');
const badge = require('../assets/js/offline-ready-badge.js');

test('formatStatus formats all PWA service-worker readiness states', () => {
  assert.equal(badge.formatStatus('unsupported').label, 'Offline Unavailable');
  assert.equal(badge.formatStatus('caching').label, 'Caching Shell...');
  assert.equal(badge.formatStatus('ready').label, 'Offline Ready');
  assert.equal(badge.formatStatus('update').label, 'Update Available');
});
