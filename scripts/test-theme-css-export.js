const test = require('node:test');
const assert = require('node:assert');
const ThemeCssExport = require('../assets/js/theme-css-export.js');

test('ThemeCssExport exports expected helpers and classes', () => {
  assert.ok(Array.isArray(ThemeCssExport.TARGET_PREFIXES), 'Should export TARGET_PREFIXES');
  assert.ok(typeof ThemeCssExport.isThemeProperty === 'function', 'Should export isThemeProperty');
  assert.ok(typeof ThemeCssExport.formatCssSnippet === 'function', 'Should export formatCssSnippet');
  assert.ok(typeof ThemeCssExport.copyToClipboard === 'function', 'Should export copyToClipboard');
  assert.ok(ThemeCssExport.ThemeCssExportController, 'Should export ThemeCssExportController class');
});

test('isThemeProperty accurately filters custom ArcadeVerse tokens', () => {
  assert.strictEqual(ThemeCssExport.isThemeProperty('--bg-primary'), true);
  assert.strictEqual(ThemeCssExport.isThemeProperty('--accent-glow'), true);
  assert.strictEqual(ThemeCssExport.isThemeProperty('--text-muted'), true);
  assert.strictEqual(ThemeCssExport.isThemeProperty('--card-bg'), true);

  // Irrelevant or invalid properties
  assert.strictEqual(ThemeCssExport.isThemeProperty('--unknown-prop'), false);
  assert.strictEqual(ThemeCssExport.isThemeProperty('color'), false);
  assert.strictEqual(ThemeCssExport.isThemeProperty(''), false);
});

test('formatCssSnippet produces valid sorted CSS :root code', () => {
  const tokens = {
    '--accent-neon': '#00f2fe',
    '--bg-main': '#0a0d14',
    '--card-bg': '#101624',
    '--unrelated-var': '123px' // Should be filtered out
  };

  const output = ThemeCssExport.formatCssSnippet(tokens, 'Cyber Neon');
  assert.ok(output.includes(':root {'), 'Should have :root block');
  assert.ok(output.includes('--accent-neon: #00f2fe;'), 'Contains accent variable');
  assert.ok(output.includes('--bg-main: #0a0d14;'), 'Contains bg variable');
  assert.ok(!output.includes('--unrelated-var'), 'Filters unrelated variables');

  // Verify sort order
  const accentIdx = output.indexOf('--accent-neon');
  const bgIdx = output.indexOf('--bg-main');
  assert.ok(accentIdx < bgIdx, 'Variables should be sorted alphabetically');
});

test('formatCssSnippet handles empty or missing tokens with fallback comment', () => {
  const emptyOutput = ThemeCssExport.formatCssSnippet({}, 'Default');
  assert.ok(emptyOutput.includes('/* No custom tokens active */'));
});

test('ThemeCssExportController instantiates and manages lifecycle cleanly', () => {
  const controller = new ThemeCssExport.ThemeCssExportController(null, { themeName: 'Retro C64' });
  assert.strictEqual(controller.themeName, 'Retro C64');
  assert.strictEqual(controller.element, null);

  const snippet = controller.refresh();
  assert.ok(typeof snippet === 'string');
});
