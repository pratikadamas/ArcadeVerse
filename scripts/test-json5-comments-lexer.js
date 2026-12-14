const test = require('node:test');
const assert = require('node:assert/strict');
const j5 = require('../assets/js/json5-comments-lexer.js');

test('JSON5 parser handles comments, trailing commas, unquoted keys, and rejects unterminated comments', () => {
  const parsed = j5.parseJson5("{ /* block */ key: 'val', arr: [1, 2,], hex: 0x10, }");
  assert.deepEqual(parsed, { key: 'val', arr: [1, 2], hex: 16 });
  assert.throws(() => j5.parseJson5('{ /* unterminated'), /Unterminated block comment/);
});

test('json5-comments-lexer exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/json5-comments-lexer.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/json5-comments-lexer.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/json5-comments-lexer.css'), 'utf8')), false);
});
