const test = require('node:test');
const assert = require('node:assert/strict');
const { createReadingComfortController } = require('../assets/js/a11y-reading-comfort.js');

test('reading comfort persists to storage and toggles off cleanly', () => {
  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
  const classes = new Set();
  const mockRoot = {
    classList: {
      toggle: (cls, force) => (force ? classes.add(cls) : classes.delete(cls)),
    },
  };

  const ctrl = createReadingComfortController({ storage: mockStorage, rootEl: mockRoot });
  assert.equal(ctrl.readState(), false);
  assert.equal(ctrl.toggle(), true);
  assert.equal(ctrl.readState(), true);
  assert.ok(classes.has('a11y-reading-comfort'));

  assert.equal(ctrl.toggle(), false);
  assert.equal(ctrl.readState(), false);
  assert.ok(!classes.has('a11y-reading-comfort'));
});
