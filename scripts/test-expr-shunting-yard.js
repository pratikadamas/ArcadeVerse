const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const esy = require('../assets/js/expr-shunting-yard.js');

test('operator precedence, unary negation, right-associative exponentiation, and functions', () => {
  assert.equal(esy.evaluate('2 + 3 * 4'), 14);
  assert.equal(esy.evaluate('2 ^ 3 ^ 2'), 512);
  assert.equal(esy.evaluate('-3 + 5 * max(2, 4)'), 17);
  assert.equal(esy.evaluate('sqrt(x^2 + y^2)', { x: 3, y: 4 }), 5);
});

test('balanced parentheses, division by zero, and safe variable binding', () => {
  assert.throws(() => esy.evaluate('(2 + 3'), SyntaxError);
  assert.throws(() => esy.evaluate('2 + 3)'), SyntaxError);
  assert.throws(() => esy.evaluate('10 / (5 - 5)'), RangeError);
  assert.throws(() => esy.evaluate('toString + 1', {}), ReferenceError);
  assert.throws(() => esy.evaluate(''), SyntaxError);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/expr-shunting-yard.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/expr-shunting-yard.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});
