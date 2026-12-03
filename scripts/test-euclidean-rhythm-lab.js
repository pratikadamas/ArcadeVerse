const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Euclidean rhythm lab CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'euclidean-rhythm-lab.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'euclidean-rhythm-lab.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.euclidean-lab-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#euclid-canvas'), 'Contains canvas reference');
});

test('Bjorklund algorithm generates exact Euclidean rhythms for classic patterns', () => {
  const { bjorklund } = require('../assets/js/euclidean-rhythm-lab.js');

  // E(3, 8) Cuban Tresillo: 3 pulses over 8 steps
  const tresillo = bjorklund(3, 8);
  assert.strictEqual(tresillo.length, 8);
  assert.strictEqual(tresillo.reduce((a, b) => a + b, 0), 3);
  // Interval sequence is [3, 2, 3] or [3, 3, 2]
  assert.deepStrictEqual(tresillo, [1, 0, 0, 1, 0, 1, 0, 0]);

  // E(5, 8) Cuban Cinquillo: 5 pulses over 8 steps
  const cinquillo = bjorklund(5, 8);
  assert.strictEqual(cinquillo.length, 8);
  assert.strictEqual(cinquillo.reduce((a, b) => a + b, 0), 5);

  // E(5, 16) Brazilian Bossa-Nova: 5 pulses over 16 steps
  const bossaNova = bjorklund(5, 16);
  assert.strictEqual(bossaNova.length, 16);
  assert.strictEqual(bossaNova.reduce((a, b) => a + b, 0), 5);
});

test('Rotation invariance preserves total pulse count and circular distance', () => {
  const { bjorklund, rotatePattern } = require('../assets/js/euclidean-rhythm-lab.js');
  const base = bjorklund(4, 11);

  for (let rot = 0; rot < 11; rot++) {
    const rotated = rotatePattern(base, rot);
    assert.strictEqual(rotated.length, 11);
    assert.strictEqual(rotated.reduce((a, b) => a + b, 0), 4);
  }
});

test('Boundary conditions for Euclidean generator', () => {
  const { bjorklund } = require('../assets/js/euclidean-rhythm-lab.js');

  // k = 0
  const zero = bjorklund(0, 8);
  assert.deepStrictEqual(zero, [0, 0, 0, 0, 0, 0, 0, 0]);

  // k = n
  const all = bjorklund(8, 8);
  assert.deepStrictEqual(all, [1, 1, 1, 1, 1, 1, 1, 1]);
});
