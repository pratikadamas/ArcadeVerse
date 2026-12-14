const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ul = require('../assets/js/a11y-underline-links.js');

test('createUnderlineLinksToggle syncs body class and localStorage', () => {
  const classes = new Set();
  const store = new Map();
  const toggle = ul.createUnderlineLinksToggle({
    document: { body: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } } },
    storage: { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v) }
  });
  assert.equal(toggle.init(), false);
  assert.equal(toggle.enable(), true);
  assert.equal(classes.has(ul.BODY_CLASS), true);
  assert.equal(store.get(ul.STORAGE_KEY), 'true');
  assert.equal(toggle.toggle(), false);
  assert.equal(classes.has(ul.BODY_CLASS), false);
});

test('zero Unicode emojis across a11y-underline-links files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/a11y-underline-links.js', '../assets/css/a11y-underline-links.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
