const test = require('node:test');
const assert = require('node:assert/strict');
const crc = require('../assets/js/crc-polynomial-syndrome.js');

test('CRC canonical 123456789 check vectors and single-bit error detection', () => {
  const bytes = Buffer.from('123456789', 'ascii');
  assert.equal(crc.computeCrc(bytes, crc.PRESETS['CRC-8']), 0xf4);
  assert.equal(crc.computeCrc(bytes, crc.PRESETS['CRC-16/CCITT-FALSE']), 0x29b1);
  assert.equal(crc.computeCrc(bytes, crc.PRESETS['CRC-16/MODBUS']), 0x4b37);

  const orig = crc.computeCrc(bytes, crc.PRESETS['CRC-32']);
  const flipped = crc.computeCrc(crc.flipBit(bytes, 13), crc.PRESETS['CRC-32']);
  assert.notEqual(orig, flipped);
});

test('crc-polynomial-syndrome exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/crc-polynomial-syndrome.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/crc-polynomial-syndrome.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/crc-polynomial-syndrome.css'), 'utf8')), false);
});
