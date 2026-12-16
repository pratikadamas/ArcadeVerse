const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const arc = require('../assets/js/arithmetic-rans-coder.js');

test('exact lossless rANS and Arithmetic roundtrip on skewed binary corpus', () => {
  const binary = [];
  for (let i = 0; i < 400; i++) {
    binary.push(i % 10 === 0 ? 1 : 0);
  }

  const h = arc.computeShannonEntropy(binary);
  const ransEnc = arc.ransEncode(binary);
  const ransDec = arc.ransDecode(ransEnc);
  assert.deepEqual(ransDec, binary);

  const arithEnc = arc.arithmeticEncode(binary);
  const arithDec = arc.arithmeticDecode(arithEnc);
  assert.deepEqual(arithDec, binary);

  const ransBps = ransEnc.totalBits / binary.length;
  const arithBps = arithEnc.totalBits / binary.length;
  assert.ok(ransBps < h + 0.15, `rANS bps (${ransBps}) should be near entropy (${h})`);
  assert.ok(arithBps < h + 0.15, `Arithmetic bps (${arithBps}) should be near entropy (${h})`);
});

test('exact lossless roundtrip on UTF-8 ASCII corpus', () => {
  const text = 'ArcadeVerse entropy coding lab: rANS and Arithmetic range coding!';
  const syms = Array.from(text);

  assert.deepEqual(arc.ransDecode(arc.ransEncode(syms)), syms);
  assert.deepEqual(arc.arithmeticDecode(arc.arithmeticEncode(syms)), syms);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/arithmetic-rans-coder.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/arithmetic-rans-coder.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
