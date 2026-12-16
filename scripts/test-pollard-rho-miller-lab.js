const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const prm = require('../assets/js/pollard-rho-miller-lab.js');

test('deterministic primality on 64-bit primes and Carmichael numbers', () => {
  const primes = [2n, 1000000007n, 2305843009213693951n, 18446744073709551557n];
  for (const p of primes) {
    assert.equal(prm.millerRabinTrace(p).isPrime, true, `expected ${p} to be prime`);
  }

  const carmichaels = [561n, 1105n, 1729n, 41041n];
  for (const c of carmichaels) {
    const res = prm.millerRabinTrace(c);
    assert.equal(res.isPrime, false, `expected Carmichael ${c} to be composite`);
    assert.ok(res.witness !== null, `expected witness for ${c}`);
  }
});

test('complete prime factorization of composite inputs', () => {
  assert.deepEqual(prm.factorize(561n), [3n, 11n, 17n]);
  assert.deepEqual(prm.factorize(1729n), [7n, 13n, 19n]);

  const p1 = 1000000007n;
  const p2 = 1000000009n;
  assert.deepEqual(prm.factorize(p1 * p2), [p1, p2]);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/pollard-rho-miller-lab.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/pollard-rho-miller-lab.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
