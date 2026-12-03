const test = require('node:test');
const assert = require('node:assert');
const MobileFilterCollapse = require('../assets/js/mobile-filter-collapse.js');

test('MobileFilterCollapse exports expected API', () => {
  assert.ok(typeof MobileFilterCollapse.evaluateScrollState === 'function', 'Should export evaluateScrollState');
  assert.ok(MobileFilterCollapse.FilterCollapseController, 'Should export FilterCollapseController class');
});

test('evaluateScrollState ignores collapse on desktop viewports', () => {
  const result = MobileFilterCollapse.evaluateScrollState(200, 0, false, false, 48, false);
  assert.strictEqual(result.shouldCollapse, false, 'Desktop width should never collapse filter bar');
});

test('evaluateScrollState triggers collapse on downward mobile scroll past threshold', () => {
  // Scrolled down 60px (> threshold 48px)
  const result = MobileFilterCollapse.evaluateScrollState(100, 40, false, false, 48, true);
  assert.strictEqual(result.shouldCollapse, true, 'Downward mobile scroll > 48px must collapse');
  assert.strictEqual(result.newLastY, 100);
});

test('evaluateScrollState restores bar on upward mobile scroll past threshold', () => {
  // Scrolled up 60px (> threshold 48px)
  const result = MobileFilterCollapse.evaluateScrollState(140, 200, true, false, 48, true);
  assert.strictEqual(result.shouldCollapse, false, 'Upward mobile scroll must restore filter bar');
});

test('evaluateScrollState honors manual override pin lock', () => {
  // Even during strong downward scroll, isManuallyPinned prevents collapse
  const result = MobileFilterCollapse.evaluateScrollState(500, 0, false, true, 48, true);
  assert.strictEqual(result.shouldCollapse, false, 'Manually pinned bar must remain uncollapsed');
});

test('evaluateScrollState retains current state within hysteresis deadband', () => {
  // Small 10px scroll delta within threshold of 48px
  const resStayCollapsed = MobileFilterCollapse.evaluateScrollState(110, 100, true, false, 48, true);
  assert.strictEqual(resStayCollapsed.shouldCollapse, true, 'Small delta should retain collapsed state');

  const resStayExpanded = MobileFilterCollapse.evaluateScrollState(110, 100, false, false, 48, true);
  assert.strictEqual(resStayExpanded.shouldCollapse, false, 'Small delta should retain expanded state');
});

test('FilterCollapseController manages class names and manual pin lifecycle', () => {
  const mockWrapper = {
    classes: new Set(),
    classList: {
      add: function(c) { mockWrapper.classes.add(c); },
      remove: function(c) { mockWrapper.classes.delete(c); },
      toggle: function(c, v) { if (v) mockWrapper.classes.add(c); else mockWrapper.classes.delete(c); },
      contains: function(c) { return mockWrapper.classes.has(c); }
    },
    querySelector: () => null,
    appendChild: () => {}
  };

  const controller = new MobileFilterCollapse.FilterCollapseController(mockWrapper);
  controller.setCollapsed(true);
  assert.ok(mockWrapper.classes.has('is-auto-collapsed'), 'Should add is-auto-collapsed class');

  controller.setCollapsed(false);
  assert.ok(!mockWrapper.classes.has('is-auto-collapsed'), 'Should remove is-auto-collapsed class');

  controller.toggleManualPin();
  assert.strictEqual(controller.isPinned, true);
  assert.strictEqual(controller.isCollapsed, false);
});
