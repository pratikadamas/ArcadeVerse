'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var rr = require('../../features/a11y-reading-ruler_chanchall26/feature.js');

function memoryStorage(initial) {
  var store = {};
  if (initial !== undefined) store[rr.STORAGE_KEY] = initial;
  return {
    store: store,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); }
  };
}

test('clampY keeps the bar inside the viewport', function () {
  assert.equal(rr.clampY(-50, 40, 800), 0);
  assert.equal(rr.clampY(0, 40, 800), 0);
  assert.equal(rr.clampY(400, 40, 800), 380);
  assert.equal(rr.clampY(5000, 40, 800), 760);
  assert.equal(rr.clampY(NaN, 40, 800), 0);
  assert.equal(rr.clampY(100, 40, 20), 0);
});

test('clampY honours the clamped bar height', function () {
  assert.equal(rr.clampY(5000, 9999, 800), 800 - rr.MAX_HEIGHT);
  assert.equal(rr.clampY(5000, 1, 800), 800 - rr.MIN_HEIGHT);
});

test('opacity and height are clamped', function () {
  assert.equal(rr.clampOpacity(0), rr.MIN_OPACITY);
  assert.equal(rr.clampOpacity(-3), rr.MIN_OPACITY);
  assert.equal(rr.clampOpacity(1), rr.MAX_OPACITY);
  assert.equal(rr.clampOpacity(0.3), 0.3);
  assert.equal(rr.clampOpacity('abc'), rr.DEFAULTS.opacity);
  assert.equal(rr.clampHeight(2), rr.MIN_HEIGHT);
  assert.equal(rr.clampHeight(500), rr.MAX_HEIGHT);
  assert.equal(rr.clampHeight('64'), 64);
  assert.equal(rr.clampHeight(undefined), rr.DEFAULTS.height);
});

test('toggle persists and reloads cleanly', function () {
  var storage = memoryStorage();
  var a = rr.createReadingRuler({ storage: storage });
  assert.equal(a.get().enabled, false);
  assert.equal(a.toggle(), true);
  a.set({ height: 64, opacity: 0.35 });

  var b = rr.createReadingRuler({ storage: storage });
  assert.deepEqual(b.get(), { enabled: true, height: 64, opacity: 0.35 });
  assert.equal(b.toggle(), false);
  assert.equal(JSON.parse(storage.store[rr.STORAGE_KEY]).enabled, false);
});

test('corrupt or out-of-range saved data falls back to safe values', function () {
  var bad = rr.createReadingRuler({ storage: memoryStorage('{not json') });
  assert.deepEqual(bad.get(), rr.DEFAULTS);
  var wild = rr.createReadingRuler({ storage: memoryStorage(JSON.stringify({ enabled: 'yes', height: 9999, opacity: -1 })) });
  assert.deepEqual(wild.get(), { enabled: false, height: rr.MAX_HEIGHT, opacity: rr.MIN_OPACITY });
});

test('works without localStorage and when it throws', function () {
  var none = rr.createReadingRuler({ storage: null });
  assert.equal(none.toggle(), true);
  var broken = rr.createReadingRuler({
    storage: { getItem: function () { throw new Error('denied'); }, setItem: function () { throw new Error('denied'); } }
  });
  assert.equal(broken.toggle(), true);
  assert.equal(broken.get().enabled, true);
});

test('reset restores defaults and notifies listeners', function () {
  var r = rr.createReadingRuler({ storage: memoryStorage() });
  var seen = [];
  r.onChange(function (s) { seen.push(s.enabled); });
  r.set({ enabled: true, height: 100 });
  r.reset();
  assert.deepEqual(r.get(), rr.DEFAULTS);
  assert.deepEqual(seen, [true, false]);
});

test('zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'a11y-reading-ruler_chanchall26', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'a11y-reading-ruler_chanchall26', 'feature.css'),
    __filename
  ];
  var emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  files.forEach(function (f) {
    assert.equal(emoji.test(fs.readFileSync(f, 'utf8')), false, 'emoji in ' + f);
  });
});
