'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  isMobileViewport,
  computeSectionStates,
  toggleSectionId
} = require('../assets/js/mobile-footer-accordion.js');

const SECTIONS = [
  { id: 'explore', title: 'Explore', links: [] },
  { id: 'about', title: 'About', links: [] }
];

test('isMobileViewport distinguishes mobile (<768px) from desktop (>=768px)', () => {
  assert.equal(isMobileViewport(375), true);
  assert.equal(isMobileViewport(767), true);
  assert.equal(isMobileViewport(768), false);
  assert.equal(isMobileViewport(1280), false);
});

test('Desktop keeps all sections expanded while mobile respects openIds', () => {
  const openIds = new Set(['explore']);
  const desktopStates = computeSectionStates(SECTIONS, openIds, false);
  assert.equal(desktopStates.every((s) => s.expanded === true), true);

  const mobileStates = computeSectionStates(SECTIONS, openIds, true);
  assert.equal(mobileStates[0].expanded, true);
  assert.equal(mobileStates[1].expanded, false);

  const toggled = toggleSectionId(openIds, 'explore');
  assert.equal(toggled.has('explore'), false);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => isMobileViewport(-10));
  assert.throws(() => computeSectionStates('not-array', new Set(), true));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/mobile-footer-accordion.js'),
    path.join(__dirname, '../assets/css/mobile-footer-accordion.css'),
    path.join(__dirname, 'test-mobile-footer-accordion.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
