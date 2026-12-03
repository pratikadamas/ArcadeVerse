const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Dither palette studio CSS and JS files exist', () => {
  const cssPath = path.join(__dirname, '..', 'assets', 'css', 'dither-palette-studio.css');
  const jsPath = path.join(__dirname, '..', 'assets', 'js', 'dither-palette-studio.js');

  assert.ok(fs.existsSync(cssPath), 'CSS file should exist');
  assert.ok(fs.existsSync(jsPath), 'JS file should exist');

  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('.dither-studio-wrapper'), 'Contains wrapper class');
  assert.ok(css.includes('#dither-canvas'), 'Contains canvas reference');
});

test('Bayer matrix generation matches recursive definition and dimensions', () => {
  const { generateBayerMatrix } = require('../assets/js/dither-palette-studio.js');

  const bayer2 = generateBayerMatrix(2);
  assert.strictEqual(bayer2.length, 2);
  assert.deepStrictEqual(bayer2, [
    [0, 2],
    [3, 1]
  ]);

  const bayer4 = generateBayerMatrix(4);
  assert.strictEqual(bayer4.length, 4);
  assert.strictEqual(bayer4[0].length, 4);
  // Check corner properties
  assert.strictEqual(bayer4[0][0], 0);
  assert.strictEqual(bayer4[0][1], 8);
  assert.strictEqual(bayer4[1][0], 12);
  assert.strictEqual(bayer4[1][1], 4);

  const bayer8 = generateBayerMatrix(8);
  assert.strictEqual(bayer8.length, 8);
  assert.strictEqual(bayer8[0].length, 8);
});

test('Error diffusion kernels have exact mathematical weight sum equal to divisor', () => {
  const { ERROR_KERNELS } = require('../assets/js/dither-palette-studio.js');

  // Floyd-Steinberg divisor 16
  const fsWeights = ERROR_KERNELS.floydSteinberg.weights.reduce((sum, w) => sum + w.weight, 0);
  assert.strictEqual(fsWeights, ERROR_KERNELS.floydSteinberg.divisor);

  // Atkinson divisor 8 (Atkinson diffuses 6/8 and drops 2/8)
  const atkWeights = ERROR_KERNELS.atkinson.weights.reduce((sum, w) => sum + w.weight, 0);
  assert.strictEqual(atkWeights, 6);

  // Jarvis divisor 48
  const jnjWeights = ERROR_KERNELS.jarvis.weights.reduce((sum, w) => sum + w.weight, 0);
  assert.strictEqual(jnjWeights, ERROR_KERNELS.jarvis.divisor);
});

test('Quantized output colors strictly belong to the specified palette', () => {
  const { DitherEngine, PALETTES } = require('../assets/js/dither-palette-studio.js');

  // Create 4x4 test RGB gradient image
  const w = 4;
  const h = 4;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    src[i * 4 + 0] = (i * 17) % 256;
    src[i * 4 + 1] = (i * 33) % 256;
    src[i * 4 + 2] = (i * 59) % 256;
    src[i * 4 + 3] = 255;
  }

  const output = DitherEngine.ditherErrorDiffusion(src, w, h, 'floydSteinberg', 'gameboy');
  const gbPalette = PALETTES.gameboy;

  for (let i = 0; i < w * h; i++) {
    const r = output[i * 4 + 0];
    const g = output[i * 4 + 1];
    const b = output[i * 4 + 2];

    const match = gbPalette.some(p => p[0] === r && p[1] === g && p[2] === b);
    assert.ok(match, `Output color [${r}, ${g}, ${b}] must belong to Game Boy palette`);
  }
});
