(function (global) {
  'use strict';
  var FEATURE_ID = 'hero-morph-preview-animator';
  function createState(initial) {
    var s = Object.assign({ open: true, count: 0 }, initial || {});
    return {
      get: function () { return Object.assign({}, s); },
      toggle: function () { s.open = !s.open; return s.open; },
      increment: function () { s.count += 1; return s.count; },
      reset: function () { s.open = true; s.count = 0; return Object.assign({}, s); }
    };
  }
  function init() {
    if (typeof document === 'undefined') return null;
    var root = document.querySelector('[data-feature="' + FEATURE_ID + '"]');
    if (!root) return null;
    var store = createState();
    function destroy() {
      if (global.removeEventListener) global.removeEventListener('ARCADEVERSE_TEARDOWN', destroy);
    }
    if (global.addEventListener) global.addEventListener('ARCADEVERSE_TEARDOWN', destroy);
    return { destroy: destroy, state: store };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { FEATURE_ID: FEATURE_ID, createState: createState, init: init };
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
