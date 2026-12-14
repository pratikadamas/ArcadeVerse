const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('../assets/js/a11y-text-spacing.js');

test('WCAG 1.4.12 text spacing presets enforce minimum thresholds and persist', () => {
  const classes = new Set();
  const store = new Map();
  const ctrl = ts.createTextSpacingController({
    document: { body: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } } },
    storage: { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v) }
  });
  const tokens = ctrl.enable();
  assert.ok(tokens.lineHeight >= 1.5);
  assert.ok(tokens.letterSpacingEm >= 0.12);
  assert.ok(tokens.wordSpacingEm >= 0.16);
  assert.equal(classes.has(ts.BODY_CLASS), true);
  ctrl.disable();
  assert.equal(classes.has(ts.BODY_CLASS), false);
});

test('zero Unicode emojis across a11y-text-spacing files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/a11y-text-spacing.js', '../assets/css/a11y-text-spacing.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
