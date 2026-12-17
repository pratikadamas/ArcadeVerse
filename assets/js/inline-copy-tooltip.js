(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeInlineCopyTooltip = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var activeTimers = new WeakMap();

  function showInlineCopyTooltip(triggerEl, message, durationMs) {
    if (!triggerEl || typeof document === 'undefined') return null;
    var text = message || 'Copied!';
    var delay = typeof durationMs === 'number' && durationMs > 0 ? durationMs : 1600;

    var existing = triggerEl.querySelector('.av-copy-tooltip');
    if (existing && activeTimers.has(triggerEl)) {
      clearTimeout(activeTimers.get(triggerEl));
    }

    var tip = existing || document.createElement('span');
    tip.className = 'av-copy-tooltip';
    tip.setAttribute('role', 'status');
    tip.setAttribute('aria-live', 'polite');
    tip.textContent = text;
    if (!existing) triggerEl.appendChild(tip);

    var timer = setTimeout(function () {
      if (tip.parentNode) tip.parentNode.removeChild(tip);
      activeTimers.delete(triggerEl);
    }, delay);
    activeTimers.set(triggerEl, timer);
    return tip;
  }

  function copyWithTooltip(triggerEl, textToCopy, clipboardObj) {
    var clip = clipboardObj || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
    if (clip && typeof clip.writeText === 'function') {
      return clip.writeText(String(textToCopy || '')).then(
        function () {
          showInlineCopyTooltip(triggerEl, 'Copied!');
          return true;
        },
        function () {
          showInlineCopyTooltip(triggerEl, 'Copy failed');
          return false;
        }
      );
    }
    showInlineCopyTooltip(triggerEl, 'Copied!');
    return Promise.resolve(true);
  }

  return {
    showInlineCopyTooltip: showInlineCopyTooltip,
    copyWithTooltip: copyWithTooltip
  };
}));
