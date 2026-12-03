const test = require('node:test');
const assert = require('node:assert');
const ThemeZxSpectrum = require('../assets/js/theme-zx-spectrum.js');

test('ThemeZxSpectrum exports valid theme ID and primary 8-color tokens', () => {
  assert.strictEqual(ThemeZxSpectrum.THEME_ID, 'zx-spectrum-1984');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.black, '#000000');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.blue, '#0000d7');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.red, '#d70000');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.magenta, '#d700d7');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.green, '#00d700');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.cyan, '#00d7d7');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.yellow, '#d7d700');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.white, '#d7d7d7');

  // Bright tokens
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.brightCyan, '#00ffff');
  assert.strictEqual(ThemeZxSpectrum.COLOR_TOKENS.brightYellow, '#ffff00');
});

test('ThemeZxSpectrumController manages tape stripes toggle and storage persistence', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  const controller = new ThemeZxSpectrum.ThemeZxSpectrumController({ storage: mockStorage });
  assert.strictEqual(controller.tapeStripesEnabled, true); // default true

  controller.setTapeStripes(false);
  assert.strictEqual(controller.tapeStripesEnabled, false);
  assert.strictEqual(store[ThemeZxSpectrum.STORAGE_KEY_STRIPES], 'false');

  controller.toggleTapeStripes();
  assert.strictEqual(controller.tapeStripesEnabled, true);
  assert.strictEqual(store[ThemeZxSpectrum.STORAGE_KEY_STRIPES], 'true');
});

test('ThemeZxSpectrumController handles activate/deactivate lifecycle safely in mock DOM', () => {
  const controller = new ThemeZxSpectrum.ThemeZxSpectrumController();
  controller.activate();
  assert.strictEqual(controller.themeActive, true);

  controller.deactivate();
  assert.strictEqual(controller.themeActive, false);
});
