'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CSS_PATH = path.join(__dirname, '../../features/theater-mode_KhushiShah/feature.css');

test('theater-mode feature.css eliminates !important hacks and has balanced braces', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  assert.equal(css.includes('!important'), false, 'Disallowed !important found');

  const openCount = (css.match(/\{/g) || []).length;
  const closeCount = (css.match(/\}/g) || []).length;
  assert.equal(openCount, closeCount, 'Unbalanced CSS braces');
});

test('theater-mode feature.css includes focus-visible, forced-colors, and reduced-motion rules', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  assert.ok(css.includes(':focus-visible'));
  assert.ok(css.includes('@media (forced-colors: active)'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('a11y-reduced-motion'));
});

test('theater-mode feature.css and test file contain zero Unicode emojis', () => {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  assert.equal(emojiRegex.test(fs.readFileSync(CSS_PATH, 'utf8')), false);
  assert.equal(emojiRegex.test(fs.readFileSync(__filename, 'utf8')), false);
});
