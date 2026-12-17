const test = require('node:test');
const assert = require('node:assert/strict');
const { hasUnreadMilestone, markMilestoneSeen } = require('../assets/js/whats-new-drawer.js');

test('hasUnreadMilestone and markMilestoneSeen track versioned read state', () => {
  const store = new Map();
  const mock = { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v) };
  assert.equal(hasUnreadMilestone('2.4.0', mock), true);
  markMilestoneSeen('2.4.0', mock);
  assert.equal(hasUnreadMilestone('2.4.0', mock), false);
  assert.equal(hasUnreadMilestone('2.5.0', mock), true);
});
