/* ============================================================================
 * ArcadeVerse — Flashlight Mode Interactive Spotlight Cone & Penumbra Veil
 * Pure Vanilla JS/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxFlashlightMode = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function clampRadius(r) {
    return Math.max(60, Math.min(480, Number(r) || 180));
  }

  function buildSpotlightGradient(x, y, radius, darkness = 0.88) {
    const r = clampRadius(radius);
    const inner = Math.round(r * 0.45);
    return `radial-gradient(circle ${r}px at ${Math.round(x)}px ${Math.round(y)}px, rgba(0,0,0,0) 0px, rgba(0,0,0,0.35) ${inner}px, rgba(2,6,23,${darkness}) ${r}px)`;
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxFlashlightMode: container not found');

    const veil = document.createElement('div');
    veil.className = 'av-flashlight-veil';
    el.style.position = el.style.position || 'relative';
    el.appendChild(veil);

    let radius = clampRadius(options.radius || 180);
    let enabled = options.enabled !== false;
    let pos = { x: 200, y: 160 };

    function update() {
      if (!enabled) {
        veil.style.display = 'none';
        return;
      }
      veil.style.display = 'block';
      veil.style.background = buildSpotlightGradient(pos.x, pos.y, radius, options.darkness ?? 0.88);
    }

    function onMove(e) {
      const rect = el.getBoundingClientRect();
      pos.x = e.clientX - rect.left;
      pos.y = e.clientY - rect.top;
      update();
    }

    function onWheel(e) {
      if (!enabled) return;
      radius = clampRadius(radius + (e.deltaY < 0 ? 18 : -18));
      update();
    }

    el.addEventListener('pointermove', onMove);
    el.addEventListener('wheel', onWheel, { passive: true });
    update();

    return {
      setEnabled(v) { enabled = Boolean(v); update(); },
      setRadius(r) { radius = clampRadius(r); update(); },
      destroy() {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('wheel', onWheel);
        veil.remove();
      }
    };
  }

  return { clampRadius, buildSpotlightGradient, attach };
});
