const test = require('node:test');
const assert = require('node:assert/strict');
const {
  STORAGE_KEY,
  CLASS_NAME,
  resolveReducedTransparency,
  applyReducedTransparency
} = require('../assets/js/a11y-reduced-transparency.js');

test('resolveReducedTransparency honors explicit override and media query fallback', () => {
  const store = new Map([[STORAGE_KEY, '0']]);
  const mockStorage = { getItem: (k) => store.get(k) || null };
  assert.equal(resolveReducedTransparency(mockStorage, () => ({ matches: true })), false);

  const emptyStorage = { getItem: () => null };
  assert.equal(resolveReducedTransparency(emptyStorage, () => ({ matches: true })), true);
});

test('applyReducedTransparency toggles class cleanly', () => {
  const set = new Set();
  const rootEl = { classList: { add: (c) => set.add(c), remove: (c) => set.delete(c) } };
  applyReducedTransparency(rootEl, true);
  assert.equal(set.has(CLASS_NAME), true);
  applyReducedTransparency(rootEl, false);
  assert.equal(set.has(CLASS_NAME), false);
});
