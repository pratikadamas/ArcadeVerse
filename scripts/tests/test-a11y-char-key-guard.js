const test = require('node:test');
const assert = require('node:assert/strict');
const { shouldAllowShortcut, readGuardPreference, writeGuardPreference } = require('../../assets/standalone/js/a11y-char-key-guard.js');

test('shouldAllowShortcut gates bare character keys when guard is enabled', () => {
  assert.equal(shouldAllowShortcut({ key: 'g', altKey: false, ctrlKey: false, target: { tagName: 'DIV' } }, true), false);
  assert.equal(shouldAllowShortcut({ key: 'g', altKey: true, ctrlKey: false, target: { tagName: 'DIV' } }, true), true);
  assert.equal(shouldAllowShortcut({ key: 'g', altKey: false, ctrlKey: false, target: { tagName: 'DIV' } }, false), true);
  assert.equal(shouldAllowShortcut({ key: 'g', altKey: true, ctrlKey: false, target: { tagName: 'INPUT' } }, true), false);
});

test('readGuardPreference and writeGuardPreference persist state', () => {
  const store = new Map();
  const mock = { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v) };
  writeGuardPreference(mock, true);
  assert.equal(readGuardPreference(mock), true);
});
