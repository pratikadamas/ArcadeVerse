const test = require('node:test');
const assert = require('node:assert');
const ThemeSnesPurple = require('../assets/js/theme-snes-purple.js');

test('ThemeSnesPurple exports valid theme ID and 1991 SNES palette tokens', () => {
  assert.strictEqual(ThemeSnesPurple.THEME_ID, 'snes-lavender-1991');
  assert.strictEqual(ThemeSnesPurple.PALETTE.shellLight, '#d4d3d8');
  assert.strictEqual(ThemeSnesPurple.PALETTE.shellDark, '#8e8d94');
  assert.strictEqual(ThemeSnesPurple.PALETTE.lavender, '#a69cd6');
  assert.strictEqual(ThemeSnesPurple.PALETTE.violet, '#523091');
  assert.strictEqual(ThemeSnesPurple.PALETTE.ink, '#1e1c26');
});

test('ThemeSnesPurpleController handles Mode-7 toggle and persistence', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  const controller = new ThemeSnesPurple.ThemeSnesPurpleController({ storage: mockStorage });
  assert.strictEqual(controller.mode7Enabled, false);

  controller.setMode7(true);
  assert.strictEqual(controller.mode7Enabled, true);
  assert.strictEqual(store[ThemeSnesPurple.STORAGE_KEY_MODE7], 'true');

  controller.toggleMode7();
  assert.strictEqual(controller.mode7Enabled, false);
  assert.strictEqual(store[ThemeSnesPurple.STORAGE_KEY_MODE7], 'false');
});

test('ThemeSnesPurpleController activates and deactivates safely in mock DOM', () => {
  const controller = new ThemeSnesPurple.ThemeSnesPurpleController();
  controller.activate();
  assert.strictEqual(controller.themeActive, true);

  controller.deactivate();
  assert.strictEqual(controller.themeActive, false);
});
