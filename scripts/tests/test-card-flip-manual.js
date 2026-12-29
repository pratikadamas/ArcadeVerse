'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CardFlipManual = require('../../assets/js/card-flip-manual.js');

test('card-flip-manual.js imports cleanly in headless Node', () => {
  assert.equal(typeof CardFlipManual.analyzeControls, 'function');
  assert.equal(typeof CardFlipManual.extractManualSummary, 'function');
  assert.equal(typeof CardFlipManual.renderFlipButtonHtml, 'function');
  assert.equal(typeof CardFlipManual.flipCard, 'function');
  assert.equal(typeof CardFlipManual.init, 'function');
});

test('analyzeControls and extractManualSummary handle valid and empty inputs', () => {
  const analysis = CardFlipManual.analyzeControls({
    id: 'neon-pong',
    title: 'Neon Pong',
    controls: 'Arrow keys to move, Space to serve'
  });
  assert.ok(analysis && typeof analysis === 'object');

  const summary = CardFlipManual.extractManualSummary({});
  assert.ok(summary && typeof summary === 'object');
});

test('renderFlipButtonHtml and renderCardBackHtml escape XSS payloads safely', () => {
  const btnHtml = CardFlipManual.renderFlipButtonHtml('<script>alert(1)</script>');
  assert.equal(btnHtml.includes('<script>'), false);

  const backHtml = CardFlipManual.renderCardBackHtml({
    id: 'xss-game',
    title: '<img src=x onerror=alert(1)>',
    description: 'Safe desc'
  });
  assert.equal(backHtml.includes('<img'), false);
});

test('card-flip-manual.js and test-card-flip-manual.js contain zero Unicode emojis', () => {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  const src = fs.readFileSync(path.join(__dirname, '../../assets/js/card-flip-manual.js'), 'utf8');
  assert.equal(emojiRegex.test(src), false);
  assert.equal(emojiRegex.test(fs.readFileSync(__filename, 'utf8')), false);
});
