'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  shouldShrinkNavbar,
  resolveActiveRoute
} = require('../assets/js/compact-sticky-navbar.js');

test('shouldShrinkNavbar triggers strictly above threshold (scrollY > 48)', () => {
  assert.equal(shouldShrinkNavbar(0), false);
  assert.equal(shouldShrinkNavbar(48), false);
  assert.equal(shouldShrinkNavbar(49), true);
  assert.equal(shouldShrinkNavbar(200), true);
});

test('resolveActiveRoute matches hash or falls back to first route', () => {
  const routes = [
    { id: 'catalog', label: 'Catalog', href: '#catalog' },
    { id: 'about', label: 'About', href: '#about' }
  ];
  assert.equal(resolveActiveRoute(routes, '#about').id, 'about');
  assert.equal(resolveActiveRoute(routes, '#missing').id, 'catalog');
  assert.equal(resolveActiveRoute([], '#about'), null);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => shouldShrinkNavbar(-5));
  assert.throws(() => shouldShrinkNavbar(NaN));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/compact-sticky-navbar.js'),
    path.join(__dirname, '../assets/css/compact-sticky-navbar.css'),
    path.join(__dirname, 'test-compact-sticky-navbar.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
