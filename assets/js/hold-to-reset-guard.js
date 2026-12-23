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


/* Issue #4348: Reduced-Motion & Visibility Loop Guard */
(function initLoopGuard_4348() {
  if (typeof window === "undefined") return;
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const state = { paused: Boolean(mq && mq.matches) || Boolean(typeof document !== "undefined" && document.hidden) };
  function syncState() {
    state.paused = Boolean(mq && mq.matches) || Boolean(typeof document !== "undefined" && document.hidden);
    window.__avLoopPaused_4348 = state.paused;
  }
  syncState();
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", syncState);
  }
  if (mq && typeof mq.addEventListener === "function") {
    mq.addEventListener("change", syncState);
  }
  window.addEventListener("message", function (event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") {
      state.paused = true;
      window.__avLoopPaused_4348 = true;
    }
  });
})();
