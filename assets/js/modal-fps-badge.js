/**
 * Game Modal Live Frame-Rate (FPS) & Frame-Time Jitter Micro-Badge (#2625)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ModalFpsBadge = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function createFpsCalculator(windowSize = 60) {
    const deltas = [];
    let lastTs = null;

    function pushTimestamp(ts) {
      if (lastTs !== null) {
        const dt = Math.max(0.1, ts - lastTs);
        deltas.push(dt);
        if (deltas.length > windowSize) deltas.shift();
      }
      lastTs = ts;
      return getMetrics();
    }

    function getMetrics() {
      if (deltas.length === 0) return { fps: 0, p95Ms: 0 };
      const sum = deltas.reduce((a, b) => a + b, 0);
      const avgDt = sum / deltas.length;
      const fps = 1000 / avgDt;
      const sorted = deltas.slice().sort((a, b) => a - b);
      const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
      return { fps, p95Ms: sorted[p95Idx] };
    }

    function reset() {
      deltas.length = 0;
      lastTs = null;
    }

    return { pushTimestamp, getMetrics, reset };
  }

  function mountModalFpsBadge(container) {
    if (typeof document === 'undefined' || !container) return null;
    const calc = createFpsCalculator(60);
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'mfb-pill';
    pill.textContent = 'FPS: --';

    let rafId = null;
    let active = false;

    function loop(ts) {
      if (!active) return;
      const { fps, p95Ms } = calc.pushTimestamp(ts);
      pill.textContent = `FPS: ${Math.round(fps)} | p95: ${p95Ms.toFixed(1)}ms`;
      rafId = requestAnimationFrame(loop);
    }

    function start() {
      if (active) return;
      active = true;
      calc.reset();
      rafId = requestAnimationFrame(loop);
    }

    function stop() {
      active = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      pill.textContent = 'FPS: OFF';
    }

    pill.addEventListener('click', () => (active ? stop() : start()));
    container.appendChild(pill);
    return { start, stop, pill };
  }

  return { createFpsCalculator, mountModalFpsBadge };
}));


/* Issue #4347: Reduced-Motion & Visibility Loop Guard */
(function initLoopGuard_4347() {
  if (typeof window === "undefined") return;
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const state = { paused: Boolean(mq && mq.matches) || Boolean(typeof document !== "undefined" && document.hidden) };
  function syncState() {
    state.paused = Boolean(mq && mq.matches) || Boolean(typeof document !== "undefined" && document.hidden);
    window.__avLoopPaused_4347 = state.paused;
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
      window.__avLoopPaused_4347 = true;
    }
  });
})();
