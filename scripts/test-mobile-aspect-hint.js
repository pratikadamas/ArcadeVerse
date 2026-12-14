const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const hint = require('../assets/js/mobile-aspect-hint.js');

test('evaluateAspectHint recommends orientation on mismatched mobile viewports unless dismissed', () => {
  const showLand = hint.evaluateAspectHint('landscape', 390, 844, [], 'game-1');
  assert.equal(showLand.show, true);
  assert.equal(showLand.recommended, 'landscape');

  assert.equal(hint.evaluateAspectHint('landscape', 390, 844, ['game-1'], 'game-1').show, false);
  assert.equal(hint.evaluateAspectHint('landscape', 844, 390, [], 'game-1').show, false);
  assert.equal(hint.evaluateAspectHint('landscape', 1280, 800, [], 'game-1').show, false);
});

test('zero Unicode emojis across mobile-aspect-hint files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/mobile-aspect-hint.js', '../assets/css/mobile-aspect-hint.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
