/**
 * scripts/test-palette-quantizer.js
 * Automated unit tests for PaletteQuantizer
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const PaletteQuantizer = require('../assets/js/palette-quantizer.js');

test('PaletteQuantizer: color conversions and luminance', () => {
  const black = PaletteQuantizer.hexToRgb('#000000');
  assert.deepEqual(black, { r: 0, g: 0, b: 0 });

  const white = PaletteQuantizer.hexToRgb('#ffffff');
  assert.deepEqual(white, { r: 255, g: 255, b: 255 });

  const lumBlack = PaletteQuantizer.getRelativeLuminance(black);
  assert.equal(lumBlack, 0);

  const lumWhite = PaletteQuantizer.getRelativeLuminance(white);
  assert.equal(lumWhite, 1);
});

test('PaletteQuantizer: WCAG contrast ratio calculations', () => {
  // Max contrast between black and white is exactly 21:1
  const ratioMax = PaletteQuantizer.getContrastRatio('#000000', '#ffffff');
  assert.equal(ratioMax, 21.0);

  // Identical colors have contrast 1:1
  const ratioIdentical = PaletteQuantizer.getContrastRatio('#ff0000', '#ff0000');
  assert.equal(ratioIdentical, 1.0);

  // Evaluation ratings
  assert.equal(PaletteQuantizer.getWcagRating(21.0).rating, 'AAA');
  assert.equal(PaletteQuantizer.getWcagRating(5.0).rating, 'AA');
  assert.equal(PaletteQuantizer.getWcagRating(3.5).rating, 'AA Large');
  assert.equal(PaletteQuantizer.getWcagRating(2.0).rating, 'Fail');
});

test('PaletteQuantizer: Nearest palette matching', () => {
  const cgaPalette = PaletteQuantizer.PALETTES['cga'].colors;
  // Match pure cyan
  const matchCyan = PaletteQuantizer.findNearestPaletteColor({ r: 0, g: 255, b: 255 }, cgaPalette);
  assert.equal(matchCyan, '#55FFFF');

  // Match pure dark gray/black
  const matchBlack = PaletteQuantizer.findNearestPaletteColor({ r: 10, g: 10, b: 10 }, cgaPalette);
  assert.equal(matchBlack, '#000000');
});

test('PaletteQuantizer: Contrast matrix generation', () => {
  const colors = ['#000000', '#FFFFFF', '#55FFFF'];
  const matrix = PaletteQuantizer.generateContrastMatrix(colors);
  assert.equal(matrix.length, 3);
  assert.equal(matrix[0].length, 3);
  assert.equal(matrix[0][0].ratio, 1.0);
  assert.equal(matrix[0][1].ratio, 21.0);
  assert.equal(matrix[0][1].pass, true);
});

test('PaletteQuantizer: Image data quantization buffer', () => {
  const dummyImageData = {
    data: new Uint8ClampedArray([
      255, 0, 0, 255,   // red
      0, 255, 255, 255  // cyan
    ])
  };
  const cgaPalette = PaletteQuantizer.PALETTES['cga'].colors;
  PaletteQuantizer.quantizeImageData(dummyImageData, cgaPalette);
  // Red in CGA mode 4 (black, cyan, magenta, white) should map to Magenta (#FF55FF)
  assert.equal(dummyImageData.data[0], 255); // r
  assert.equal(dummyImageData.data[1], 85);  // g
  assert.equal(dummyImageData.data[2], 255); // b
});
