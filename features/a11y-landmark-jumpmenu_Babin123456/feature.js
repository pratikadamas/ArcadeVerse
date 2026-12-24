(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.A11yLandmarkJumpMenu = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function extractLandmarks(elements) {
    return (elements || [])
      .filter((el) => el && (el.id || el.tagName))
      .map((el) => ({
        id: el.id || el.tagName.toLowerCase(),
        label: el.ariaLabel || el.label || el.id || el.tagName || 'Section'
      }));
  }

  function focusLandmark(el) {
    if (!el || typeof el.focus !== 'function') return false;
    if (typeof el.setAttribute === 'function') el.setAttribute('tabindex', '-1');
    el.focus();
    return true;
  }

  return { extractLandmarks, focusLandmark };
}));
