const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const resizer = require('../assets/js/modal-freeform-resizer.js');

test('clampModalBounds enforces minimum floor and viewport bounds', () => {
  assert.deepEqual(resizer.clampModalBounds(120, 100, 1280, 800), { width: 360, height: 280 });
  assert.deepEqual(resizer.clampModalBounds(2000, 1200, 1024, 768), { width: 992, height: 720 });
  assert.deepEqual(resizer.stepResize({ width: 700, height: 500 }, 50, -20, { width: 1280, height: 800 }), {
    width: 750,
    height: 480
  });
});

test('saveModalSize and loadModalSize persist and clamp recovered geometry safely', () => {
  const store = new Map();
  const mock = { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v) };
  assert.equal(resizer.saveModalSize(mock, { width: 900, height: 600 }), true);
  assert.deepEqual(resizer.loadModalSize(mock, { width: 800, height: 600 }), { width: 768, height: 552 });
});

test('zero Unicode emojis across modal-freeform-resizer files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/modal-freeform-resizer.js', '../assets/css/modal-freeform-resizer.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
