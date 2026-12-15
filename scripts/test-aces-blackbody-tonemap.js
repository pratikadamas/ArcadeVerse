const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const abt = require('../assets/js/aces-blackbody-tonemap.js');

test('CIE D65 white-point chromaticity bounds at 6504K', () => {
  const d65 = abt.planckBlackbodyXYZ(6504);
  assert.ok(Math.abs(d65.x - 0.3127) < 0.015, `expected x near 0.3127, got ${d65.x}`);
  assert.ok(Math.abs(d65.y - 0.3290) < 0.015, `expected y near 0.3290, got ${d65.y}`);
});

test('monotonic luminance transfer functions across all tone mappers', () => {
  const mappers = [
    abt.tonemapReinhard,
    abt.tonemapUncharted2,
    abt.tonemapACES,
    abt.tonemapAgX
  ];
  const levels = [0.05, 0.25, 1.0, 4.0, 16.0];
  for (const fn of mappers) {
    let prev = -1;
    for (const lv of levels) {
      const out = fn([lv, lv, lv]);
      const lum = 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2];
      assert.ok(lum >= prev, `expected monotonic luminance: ${lum} >= ${prev}`);
      assert.ok(lum >= 0 && lum <= 1.0001, `expected bounded luminance in [0, 1], got ${lum}`);
      prev = lum;
    }
  }
});

test('out-of-gamut hue-preserving desaturation under AgX', () => {
  const low = abt.tonemapAgX([1.0, 0.05, 0.02]);
  const high = abt.tonemapAgX([20.0, 1.0, 0.4]);
  const spreadLow = Math.max(...low) - Math.min(...low);
  const spreadHigh = Math.max(...high) - Math.min(...high);
  assert.ok(spreadHigh < spreadLow, `expected high-intensity highlights to desaturate (${spreadHigh} < ${spreadLow})`);
  for (const c of high) {
    assert.ok(c >= 0 && c <= 1, 'AgX output must stay in [0, 1]');
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/aces-blackbody-tonemap.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/aces-blackbody-tonemap.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
