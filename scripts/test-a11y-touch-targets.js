const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const tt = require('../assets/js/a11y-touch-targets.js');

test('WCAG 2.5.8 touch targets audit >= 44px bounds and toggle class cleanly', () => {
  assert.equal(tt.auditHitTarget(44, 44).compliant, true);
  assert.equal(tt.auditHitTarget(40, 44).compliant, false);
  const classes = new Set();
  const toggle = tt.createTouchTargetToggle({
    document: { body: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } } },
    storage: null
  });
  toggle.enable();
  assert.equal(classes.has(tt.BODY_CLASS), true);
  toggle.disable();
  assert.equal(classes.has(tt.BODY_CLASS), false);
});

test('zero Unicode emojis across a11y-touch-targets files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/a11y-touch-targets.js', '../assets/css/a11y-touch-targets.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
