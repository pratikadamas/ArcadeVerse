const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pill = require('../assets/js/resume-scroll-pill.js');

test('scroll row persistence expires stale entries and gates visibility threshold', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) || null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(pill.saveScrollRow(storage, 920, 10000), true);
  assert.equal(pill.readScrollRow(storage, 20000), 920);
  assert.equal(pill.shouldShowResumePill(920, 0, 360), true);
  assert.equal(pill.shouldShowResumePill(920, 400, 360), false);
  assert.equal(pill.readScrollRow(storage, 10000 + pill.TTL_MS + 1), null);
});

test('zero Unicode emojis across resume-scroll-pill files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/resume-scroll-pill.js', '../assets/css/resume-scroll-pill.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
