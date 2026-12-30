(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTagAutocompleteTouchTargets = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MIN_TOUCH_SIZE = 44;

  function enforceTouchTarget(box) {
    const w = Math.max(MIN_TOUCH_SIZE, Number(box && box.width) || 0);
    const h = Math.max(MIN_TOUCH_SIZE, Number(box && box.height) || 0);
    return { width: w, height: h, meetsGuidance: w >= MIN_TOUCH_SIZE && h >= MIN_TOUCH_SIZE };
  }

  function boxesOverlap(a, b) {
    return !(
      a.x + a.width <= b.x ||
      b.x + b.width <= a.x ||
      a.y + a.height <= b.y ||
      b.y + b.height <= a.y
    );
  }

  function init() {
    return { MIN_TOUCH_SIZE, enforceTouchTarget, boxesOverlap };
  }

  function destroy() {}

  return {
    MIN_TOUCH_SIZE,
    enforceTouchTarget,
    boxesOverlap,
    init,
    destroy
  };
});
