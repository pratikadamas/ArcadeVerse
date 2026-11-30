const test = require('node:test');
const assert = require('node:assert');
const ThemeIbmCga = require('../assets/js/theme-ibm-cga.js');

test('ThemeIbmCga exports valid theme identifiers and palette tokens', () => {
  assert.strictEqual(ThemeIbmCga.THEME_ID, 'ibm-pc-cga');
  assert.ok(ThemeIbmCga.PALETTES.palette1);
  assert.ok(ThemeIbmCga.PALETTES.palette0);

  // Palette 1 checks (Cyan/Magenta)
  assert.strictEqual(ThemeIbmCga.PALETTES.palette1.black, '#000000');
  assert.strictEqual(ThemeIbmCga.PALETTES.palette1.cyan, '#55ffff');
  assert.strictEqual(ThemeIbmCga.PALETTES.palette1.magenta, '#ff55ff');
  assert.strictEqual(ThemeIbmCga.PALETTES.palette1.white, '#ffffff');

  // Palette 0 checks (Green/Red/Yellow)
  assert.strictEqual(ThemeIbmCga.PALETTES.palette0.black, '#000000');
  assert.strictEqual(ThemeIbmCga.PALETTES.palette0.green, '#55ff55');
  assert.strictEqual(ThemeIbmCga.PALETTES.palette0.red, '#ff5555');
  assert.strictEqual(ThemeIbmCga.PALETTES.palette0.yellow, '#ffff55');
});

test('ThemeIbmCgaController toggles sub-palette and persists in storage', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  const controller = new ThemeIbmCga.ThemeIbmCgaController({ storage: mockStorage });
  assert.strictEqual(controller.currentPalette, 'palette1');

  // Toggle sub-palette to palette0
  const switched = controller.toggleSubPalette();
  assert.strictEqual(switched, 'palette0');
  assert.strictEqual(store[ThemeIbmCga.STORAGE_KEY_PALETTE], 'palette0');

  // Toggle back to palette1
  const switchedBack = controller.toggleSubPalette();
  assert.strictEqual(switchedBack, 'palette1');
  assert.strictEqual(store[ThemeIbmCga.STORAGE_KEY_PALETTE], 'palette1');
});

test('ThemeIbmCgaController handles scanlines option persistence', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  const controller = new ThemeIbmCga.ThemeIbmCgaController({ storage: mockStorage });
  assert.strictEqual(controller.scanlinesEnabled, false);

  controller.setScanlines(true);
  assert.strictEqual(controller.scanlinesEnabled, true);
  assert.strictEqual(store[ThemeIbmCga.STORAGE_KEY_SCANLINES], 'true');

  controller.setScanlines(false);
  assert.strictEqual(controller.scanlinesEnabled, false);
  assert.strictEqual(store[ThemeIbmCga.STORAGE_KEY_SCANLINES], 'false');
});
