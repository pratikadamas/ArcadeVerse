const test = require('node:test');
const assert = require('node:assert');
const CardThumbZoom = require('../assets/js/card-thumb-zoom.js');

test('CardThumbZoom exports expected storage constants and classes', () => {
  assert.strictEqual(CardThumbZoom.STORAGE_KEY, 'arcadeverse_thumb_zoom');
  assert.strictEqual(CardThumbZoom.DISABLED_CLASS, 'arcade-thumb-zoom-disabled');
  assert.ok(typeof CardThumbZoom.getZoomPreference === 'function');
  assert.ok(typeof CardThumbZoom.setZoomPreference === 'function');
  assert.ok(CardThumbZoom.ThumbZoomController);
});

test('getZoomPreference and setZoomPreference manage state correctly in mock storage', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  // Defaults to true when unset
  assert.strictEqual(CardThumbZoom.getZoomPreference(mockStorage), true);

  CardThumbZoom.setZoomPreference(false, mockStorage);
  assert.strictEqual(store[CardThumbZoom.STORAGE_KEY], 'false');
  assert.strictEqual(CardThumbZoom.getZoomPreference(mockStorage), false);

  CardThumbZoom.setZoomPreference(true, mockStorage);
  assert.strictEqual(store[CardThumbZoom.STORAGE_KEY], 'true');
  assert.strictEqual(CardThumbZoom.getZoomPreference(mockStorage), true);
});

test('ThumbZoomController toggles enabled flag and persists preference', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  const controller = new CardThumbZoom.ThumbZoomController({ storage: mockStorage });
  assert.strictEqual(controller.isEnabled, true);

  controller.toggle();
  assert.strictEqual(controller.isEnabled, false);
  assert.strictEqual(store[CardThumbZoom.STORAGE_KEY], 'false');

  controller.toggle();
  assert.strictEqual(controller.isEnabled, true);
  assert.strictEqual(store[CardThumbZoom.STORAGE_KEY], 'true');
});

test('isReducedMotionActive returns boolean in headless environments', () => {
  const res = CardThumbZoom.isReducedMotionActive();
  assert.strictEqual(typeof res, 'boolean');
});
