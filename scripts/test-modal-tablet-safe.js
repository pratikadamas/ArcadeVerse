const test = require('node:test');
const assert = require('node:assert');
const ModalTabletSafe = require('../assets/js/modal-tablet-safe.js');

test('ModalTabletSafe exports computeSafeModalBounds and ModalSafeObserver', () => {
  assert.ok(typeof ModalTabletSafe.computeSafeModalBounds === 'function');
  assert.ok(ModalTabletSafe.ModalSafeObserver);
});

test('computeSafeModalBounds detects tablet landscape correctly', () => {
  // Tablet landscape: 1024x768 (w: 1024, h: 768)
  const bounds = ModalTabletSafe.computeSafeModalBounds(1024, 768, { left: 10, right: 10 });
  assert.strictEqual(bounds.isTabletLandscape, true);
  assert.strictEqual(bounds.isMobilePortrait, false);
  assert.strictEqual(bounds.isDesktop, false);
  assert.strictEqual(bounds.touchTargetMin, 44);
  assert.ok(bounds.maxHeight > 700);
  assert.ok(bounds.maxWidth <= 980);
});

test('computeSafeModalBounds detects mobile portrait correctly', () => {
  // Mobile portrait: 390x844
  const bounds = ModalTabletSafe.computeSafeModalBounds(390, 844);
  assert.strictEqual(bounds.isMobilePortrait, true);
  assert.strictEqual(bounds.isTabletLandscape, false);
  assert.strictEqual(bounds.touchTargetMin, 36);
  assert.ok(bounds.maxWidth < 390);
});

test('computeSafeModalBounds handles zero and extreme viewports without negative values', () => {
  const zeroBounds = ModalTabletSafe.computeSafeModalBounds(0, 0);
  assert.strictEqual(zeroBounds.maxWidth, 0);
  assert.strictEqual(zeroBounds.maxHeight, 0);

  const tinyBounds = ModalTabletSafe.computeSafeModalBounds(10, 10);
  assert.ok(tinyBounds.maxWidth >= 0);
  assert.ok(tinyBounds.maxHeight >= 0);
});

test('ModalSafeObserver applies styles without throwing in mock environment', () => {
  const mockModal = {
    style: {},
    classList: {
      add: () => {},
      remove: () => {}
    }
  };

  const observer = new ModalTabletSafe.ModalSafeObserver(mockModal);
  observer.applySafeStyles();
  assert.ok(observer.modal);
  observer.destroy();
  assert.strictEqual(observer.modal, null);
});
