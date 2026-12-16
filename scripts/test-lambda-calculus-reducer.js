const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lcr = require('../assets/js/lambda-calculus-reducer.js');

test('capture-avoidance correctness on shadowed variables', () => {
  const ast = lcr.parse('(\\x.\\y.x) y');
  const res = lcr.reduce(ast, { strategy: 'normal', maxSteps: 20 });
  assert.equal(res.halted, true);
  assert.equal(res.term.kind, 'Abs');
  assert.notEqual(res.term.param, 'y', 'bound variable must be alpha-renamed to avoid capturing free y');
  assert.equal(res.term.body.kind, 'Var');
  assert.equal(res.term.body.name, 'y');
});

test('Church arithmetic evaluation fidelity (2 + 3 = 5)', () => {
  const two = '(\\f.\\x.f (f x))';
  const three = '(\\f.\\x.f (f (f x)))';
  const plus = '(\\m.\\n.\\f.\\x.m f (n f x))';
  const five = lcr.parse('(\\f.\\x.f (f (f (f (f x)))))');

  const expr = lcr.parse(`${plus} ${two} ${three}`);
  const res = lcr.reduce(expr, { strategy: 'normal', maxSteps: 100 });
  assert.equal(res.halted, true);
  assert.equal(lcr.toDeBruijn(res.term), lcr.toDeBruijn(five));
});

test('non-terminating step limit guard on Omega combinator', () => {
  const omega = lcr.parse('(\\x.x x) (\\x.x x)');
  const res = lcr.reduce(omega, { strategy: 'normal', maxSteps: 25 });
  assert.equal(res.halted, false);
  assert.equal(res.limitReached, true);
  assert.equal(res.steps, 25);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/lambda-calculus-reducer.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/lambda-calculus-reducer.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
