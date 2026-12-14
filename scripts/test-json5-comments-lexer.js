const test = require('node:test');
const assert = require('node:assert/strict');
const j5 = require('../assets/js/json5-comments-lexer.js');

test('JSON5 parser handles comments, trailing commas, unquoted keys, and rejects unterminated comments', () => {
  const parsed = j5.parseJson5("{ /* block */ key: 'val', arr: [1, 2,], hex: 0x10, }");
  assert.deepEqual(parsed, { key: 'val', arr: [1, 2], hex: 16 });
  assert.throws(() => j5.parseJson5('{ /* unterminated'), /Unterminated block comment/);
});
