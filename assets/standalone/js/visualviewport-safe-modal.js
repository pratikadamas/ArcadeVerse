/* ============================================================================
 * ArcadeVerse — VisualViewport Safe-Area Inset & Virtual-Keyboard Resize Adapter
 * Pure Vanilla JS/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVisualViewportSafeModal = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function sanitizeNum(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function computeSafeStageBounds(viewport, options = {}) {
    const minHeight = sanitizeNum(options.minHeight, 220);
    const headerReserve = sanitizeNum(options.headerReserve, 64);
    const insetTop = Math.max(0, sanitizeNum(options.insetTop, 0));
    const insetBottom = Math.max(0, sanitizeNum(options.insetBottom, 0));

    const rawHeight = viewport && Number.isFinite(viewport.height)
      ? viewport.height
      : sanitizeNum(options.fallbackHeight, 600);
    const offsetTop = viewport && Number.isFinite(viewport.offsetTop)
      ? Math.max(0, viewport.offsetTop)
      : 0;

    const available = rawHeight - headerReserve - insetTop - insetBottom;
    const clampedHeight = Math.max(minHeight, Math.round(available));

    return {
      height: clampedHeight,
      offsetTop: Math.round(offsetTop),
      insetTop: Math.round(insetTop),
      insetBottom: Math.round(insetBottom)
    };
  }

  function attach(modalEl, options = {}) {
    if (!modalEl) throw new Error('ArcadeVisualViewportSafeModal: modal element required');
    modalEl.classList.add('av-vv-safe-modal');

    const vv = typeof window !== 'undefined' ? window.visualViewport : null;

    function update() {
      const fallbackH = typeof window !== 'undefined' ? window.innerHeight : 600;
      const bounds = computeSafeStageBounds(vv, {
        fallbackHeight: fallbackH,
        headerReserve: options.headerReserve ?? 64,
        minHeight: options.minHeight ?? 220
      });
      modalEl.style.setProperty('--av-vv-stage-height', `${bounds.height}px`);
      modalEl.style.setProperty('--av-vv-offset-top', `${bounds.offsetTop}px`);
      return bounds;
    }

    if (vv) {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', update);
    }
    update();

    return {
      update,
      destroy() {
        if (vv) {
          vv.removeEventListener('resize', update);
          vv.removeEventListener('scroll', update);
        }
        if (typeof window !== 'undefined') {
          window.removeEventListener('resize', update);
        }
        modalEl.classList.remove('av-vv-safe-modal');
      }
    };
  }

  return { computeSafeStageBounds, attach };
});

/* Issue #4392: Passive Scroll & RAF-Coalesced Resize Helper */
(function initRafGuard_4392() {
  let rafId = 0;
  function schedule(fn) {
    if (rafId) return rafId;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    rafId = raf(function () {
      rafId = 0;
      if (typeof fn === "function") fn();
    });
    return rafId;
  }
  function cancel() {
    if (!rafId) return;
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    else clearTimeout(rafId);
    rafId = 0;
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", function (event) {
      if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") cancel();
    });
  }
  if (typeof globalThis !== "undefined") globalThis.__avRafGuard_4392 = { schedule, cancel };
})();
