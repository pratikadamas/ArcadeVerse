(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeHoldToResetGuard = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HOLD_MS = 800;

  function computeHoldProgress(elapsedMs, durationMs) {
    var dur = typeof durationMs === 'number' && durationMs > 0 ? durationMs : HOLD_MS;
    var val = Math.max(0, Number(elapsedMs) || 0) / dur;
    return Math.min(1, val);
  }

  function attachHoldToReset(buttonEl, onConfirm, durationMs) {
    if (!buttonEl || typeof document === 'undefined') return null;
    var dur = typeof durationMs === 'number' && durationMs > 0 ? durationMs : HOLD_MS;
    var rafId = null;
    var startTime = 0;

    buttonEl.classList.add('av-hold-reset-btn');
    var ring = document.createElement('span');
    ring.className = 'av-hold-ring';
    buttonEl.appendChild(ring);

    function cancel() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      ring.style.transform = 'scaleX(0)';
    }

    function tick(now) {
      var p = computeHoldProgress(now - startTime, dur);
      ring.style.transform = 'scaleX(' + p + ')';
      if (p >= 1) {
        cancel();
        if (typeof onConfirm === 'function') onConfirm();
        return;
      }
      rafId = requestAnimationFrame(tick);
    }

    function start() {
      cancel();
      startTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    buttonEl.addEventListener('pointerdown', start);
    buttonEl.addEventListener('pointerup', cancel);
    buttonEl.addEventListener('pointerleave', cancel);
    buttonEl.addEventListener('keydown', function (e) {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start();
    });
    buttonEl.addEventListener('keyup', function (e) {
      if (e.key === ' ' || e.key === 'Enter') cancel();
    });

    return { cancel: cancel };
  }

  return {
    HOLD_MS: HOLD_MS,
    computeHoldProgress: computeHoldProgress,
    attachHoldToReset: attachHoldToReset
  };
}));
