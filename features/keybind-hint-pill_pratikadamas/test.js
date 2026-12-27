'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  detectPlatform,
  formatShortcutKeys,
  getHintsForContext,
  renderHintsHtml
} = require('./feature.js');

test('detectPlatform and formatShortcutKeys adapt Mod to Cmd on macOS and Ctrl elsewhere', () => {
  assert.equal(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)'), 'mac');
  assert.equal(detectPlatform('Mozilla/5.0 (Windows NT 10.0)'), 'standard');

  assert.deepEqual(formatShortcutKeys(['Mod', 'K'], 'mac'), ['Cmd', 'K']);
  assert.deepEqual(formatShortcutKeys(['Mod', 'K'], 'standard'), ['Ctrl', 'K']);
});

test('getHintsForContext returns context-specific hints and filters touch-irrelevant items', () => {
  const desktopHints = getHintsForContext('game-modal', { platform: 'standard', isTouchNarrow: false });
  assert.equal(desktopHints.length, 4);

  const touchHints = getHintsForContext('game-modal', { platform: 'standard', isTouchNarrow: true });
  assert.equal(touchHints.length, 1);
  assert.equal(touchHints[0].action, 'Close Modal');

  const html = renderHintsHtml(touchHints);
  assert.ok(html.includes('<kbd class="khp-kbd">Esc</kbd>'));
});

test('Repeated context evaluations do not mutate internal hint definitions', () => {
  for (let i = 0; i < 40; i++) {
    const h = getHintsForContext('catalog', { platform: 'mac', isTouchNarrow: false });
    assert.equal(h[0].keys[0], 'Cmd');
  }
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => formatShortcutKeys('not-array', 'mac'));
  assert.throws(() => getHintsForContext('', {}));
});

test('Feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'feature.css'),
    path.join(__dirname, 'test.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
