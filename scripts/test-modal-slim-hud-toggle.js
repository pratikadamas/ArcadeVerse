const test = require('node:test');
const assert = require('node:assert/strict');
const {
  STORAGE_KEY,
  readSlimState,
  writeSlimState,
  shouldHandleHotkey
} = require('../assets/js/modal-slim-hud-toggle.js');

test('readSlimState and writeSlimState persist boolean state', () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v)
  };
  assert.equal(readSlimState(mockStorage), false);
  writeSlimState(mockStorage, true);
  assert.equal(store.get(STORAGE_KEY), '1');
  assert.equal(readSlimState(mockStorage), true);
});

test('shouldHandleHotkey guards editable inputs and requires Alt+H', () => {
  assert.equal(shouldHandleHotkey({ altKey: true, key: 'h', target: { tagName: 'DIV' } }), true);
  assert.equal(shouldHandleHotkey({ altKey: true, key: 'h', target: { tagName: 'INPUT' } }), false);
  assert.equal(shouldHandleHotkey({ altKey: false, key: 'h', target: { tagName: 'DIV' } }), false);
});
