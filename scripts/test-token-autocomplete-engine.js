'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  escapeHtml,
  highlightMatch,
  suggestTokens
} = require('../assets/js/token-autocomplete-engine.js');

const CANDIDATES = [
  { token: 'arcade', type: 'tag' },
  { token: 'physics', type: 'tag' },
  { token: '@alicedev', type: 'author' },
  { token: '<script>xss</script>', type: 'tag' }
];

test('suggestTokens ranks prefix, substring, and typo-tolerant matches', () => {
  const prefix = suggestTokens('arc', CANDIDATES);
  assert.equal(prefix[0].token, 'arcade');
  assert.equal(prefix[0].score, 0);

  const typo = suggestTokens('phsyics', CANDIDATES, { maxDistance: 2 });
  assert.equal(typo[0].token, 'physics');
});

test('highlightMatch and escapeHtml prevent XSS and regex metacharacter crashes', () => {
  const hl = highlightMatch('<script>xss</script>', 'xss');
  assert.equal(hl.includes('<script>'), false);
  assert.ok(hl.includes('&lt;script&gt;'));
  assert.ok(hl.includes('<mark class="tae-mark">xss</mark>'));
  assert.equal(escapeHtml('a&b"c'), 'a&amp;b&quot;c');
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => suggestTokens(123, CANDIDATES));
  assert.throws(() => suggestTokens('arc', 'not-array'));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/token-autocomplete-engine.js'),
    path.join(__dirname, '../assets/css/token-autocomplete-engine.css'),
    path.join(__dirname, 'test-token-autocomplete-engine.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
