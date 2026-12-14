/* ============================================================================
 * ArcadeVerse — Elastic Jelly Area-Preserving Squash-and-Stretch Card Impulse
 * Pure Vanilla JS/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxElasticJelly = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class JellySpring {
    constructor(options = {}) {
      this.x = 1.0; // scaleX
      this.v = 0.0;
      this.stiffness = options.stiffness ?? 260;
      this.damping = options.damping ?? 14;
      this.restThreshold = options.restThreshold ?? 0.002;
    }

    impulse(dv) {
      this.v += dv;
    }

    step(dt = 0.016) {
      const force = -this.stiffness * (this.x - 1.0) - this.damping * this.v;
      this.v += force * dt;
      this.x += this.v * dt;
      this.x = Math.max(0.55, Math.min(1.65, this.x));

      if (Math.abs(this.x - 1.0) < this.restThreshold && Math.abs(this.v) < this.restThreshold) {
        this.x = 1.0;
        this.v = 0.0;
        return false;
      }
      return true;
    }

    getScale() {
      const sx = this.x;
      const sy = 1.0 / sx; // Area-preserving: sx * sy === 1
      return { sx, sy };
    }
  }

  function attach(element, options = {}) {
    const el = typeof element === 'string' ? document.querySelector(element) : element;
    if (!el) throw new Error('VfxElasticJelly: element not found');

    el.classList.add('av-jelly-target');
    const spring = new JellySpring(options);
    let rafId = 0;

    function isReduced() {
      return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function tick() {
      if (isReduced()) {
        el.style.transform = 'none';
        return;
      }
      const active = spring.step(0.016);
      const { sx, sy } = spring.getScale();
      el.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      if (active) rafId = requestAnimationFrame(tick);
    }

    function trigger(dv = -1.8) {
      cancelAnimationFrame(rafId);
      if (isReduced()) return;
      spring.impulse(dv);
      tick();
    }

    const onDown = () => trigger(-1.6);
    const onUp = () => trigger(2.1);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);

    return {
      spring,
      trigger,
      destroy() {
        cancelAnimationFrame(rafId);
        el.removeEventListener('pointerdown', onDown);
        el.removeEventListener('pointerup', onUp);
        el.style.transform = '';
        el.classList.remove('av-jelly-target');
      }
    };
  }

  return { JellySpring, attach };
});
