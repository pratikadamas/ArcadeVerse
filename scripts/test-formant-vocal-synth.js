const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Formant vocal synth CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'formant-vocal-synth.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'formant-vocal-synth.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.formant-synth-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#vowel-pad-canvas'), 'Contains canvas references');
});

test('Vowel preset formant tables provide canonical IPA acoustic benchmarks', () => {
  const { VOWEL_PRESETS } = require('../assets/js/formant-vocal-synth.js');

  // /i/ high front: low F1 (< 350 Hz), high F2 (> 2000 Hz)
  assert.ok(VOWEL_PRESETS.i.f1 < 350);
  assert.ok(VOWEL_PRESETS.i.f2 > 2000);

  // /a/ open: high F1 (> 600 Hz)
  assert.ok(VOWEL_PRESETS.a.f1 > 600);

  // /u/ high back: low F1 (< 400 Hz), low F2 (< 1000 Hz)
  assert.ok(VOWEL_PRESETS.u.f1 < 400);
  assert.ok(VOWEL_PRESETS.u.f2 < 1000);
});

test('2D vowel pad bilinear interpolation smoothly interpolates formant frequencies', () => {
  const { FormantVocalEngine, VOWEL_COORDINATES } = require('../assets/js/formant-vocal-synth.js');
  const engine = new FormantVocalEngine();

  // Test close to /i/ coordinate (1.0, 0.0)
  const formantsI = engine.interpolateFormants(1.0, 0.0);
  assert.ok(formantsI.f1 < 350, 'F1 should be low near /i/');
  assert.ok(formantsI.f2 > 2000, 'F2 should be high near /i/');

  // Test close to /a/ coordinate (0.5, 1.0)
  const formantsA = engine.interpolateFormants(0.5, 1.0);
  assert.ok(formantsA.f1 > 650, 'F1 should be high near /a/');

  // Smooth intermediate point
  const intermediate = engine.interpolateFormants(0.7, 0.5);
  assert.ok(intermediate.f1 >= formantsI.f1 && intermediate.f1 <= formantsA.f1);
});

test('Filter Q-factor bounds maintain acoustic stability', () => {
  const { FormantVocalEngine } = require('../assets/js/formant-vocal-synth.js');
  const engine = new FormantVocalEngine();

  const corners = [
    [0.0, 0.0],
    [1.0, 0.0],
    [0.5, 1.0],
    [0.0, 1.0],
    [1.0, 1.0]
  ];

  for (const [x, y] of corners) {
    const f = engine.interpolateFormants(x, y);
    assert.ok(f.q1 >= 4 && f.q1 <= 30, `Q1 out of bounds: ${f.q1}`);
    assert.ok(f.q2 >= 6 && f.q2 <= 35, `Q2 out of bounds: ${f.q2}`);
    assert.ok(f.q3 >= 8 && f.q3 <= 40, `Q3 out of bounds: ${f.q3}`);
  }
});
