const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ssr = require('../../assets/standalone/js/search-synonym-resolver.js');

test('case-insensitive query normalization and single alias mapping', () => {
  const res = ssr.resolveQuery('  MUSIC  ');
  assert.equal(res.normalized, 'music');
  assert.deepEqual(res.expandedTerms, ['Rhythm']);
  assert.deepEqual(res.matchedAliases, [{ alias: 'music', genre: 'Rhythm' }]);
});

test('multi-word alias token expansion', () => {
  const res = ssr.resolveQuery('retro   cars  sim');
  assert.deepEqual(res.expandedTerms, ['Arcade', 'Racing', 'Simulation']);
  assert.equal(res.matchedAliases.length, 3);
});

test('unknown-query passthrough safety', () => {
  const res = ssr.resolveQuery('quantum-chess');
  assert.deepEqual(res.expandedTerms, ['quantum-chess']);
  assert.deepEqual(res.matchedAliases, []);

  const empty = ssr.resolveQuery('   ');
  assert.deepEqual(empty.expandedTerms, []);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/search-synonym-resolver.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/css/search-synonym-resolver.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
