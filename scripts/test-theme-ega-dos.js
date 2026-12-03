const test = require('node:test');
const assert = require('node:assert');
const ThemeEgaDos = require('../assets/js/theme-ega-dos.js');

test('ThemeEgaDos exports valid theme ID and all 16 EGA color tokens', () => {
  assert.strictEqual(ThemeEgaDos.THEME_ID, 'ega-16-dos');
  assert.strictEqual(Object.keys(ThemeEgaDos.EGA_PALETTE).length, 16);

  assert.strictEqual(ThemeEgaDos.EGA_PALETTE.black, '#000000');
  assert.strictEqual(ThemeEgaDos.EGA_PALETTE.blue, '#0000aa');
  assert.strictEqual(ThemeEgaDos.EGA_PALETTE.cyan, '#00aaaa');
  assert.strictEqual(ThemeEgaDos.EGA_PALETTE.yellow, '#ffff55');
  assert.strictEqual(ThemeEgaDos.EGA_PALETTE.white, '#ffffff');
  assert.strictEqual(ThemeEgaDos.EGA_PALETTE.brightCyan, '#55ffff');
});

test('ThemeEgaDosController manages cursor blink toggle and persistence', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  const controller = new ThemeEgaDos.ThemeEgaDosController({ storage: mockStorage });
  assert.strictEqual(controller.blinkEnabled, true);

  controller.setBlink(false);
  assert.strictEqual(controller.blinkEnabled, false);
  assert.strictEqual(store[ThemeEgaDos.STORAGE_KEY_BLINK], 'false');

  controller.toggleBlink();
  assert.strictEqual(controller.blinkEnabled, true);
  assert.strictEqual(store[ThemeEgaDos.STORAGE_KEY_BLINK], 'true');
});

test('ThemeEgaDosController activates and deactivates safely in mock DOM', () => {
  const controller = new ThemeEgaDos.ThemeEgaDosController();
  controller.activate();
  assert.strictEqual(controller.themeActive, true);

  controller.deactivate();
  assert.strictEqual(controller.themeActive, false);
});
