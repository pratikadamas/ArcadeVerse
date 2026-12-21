(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxCautionChevronTicker = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function clamp(val, min, max) {
    if (typeof val !== "number" || Number.isNaN(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  function createRng(seed) {
    let s = (Number(seed) || 1337) >>> 0;
    return function next() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function envelope(t, attack, decay) {
    const u = clamp(t, 0, 1);
    const a = clamp(attack, 0.01, 0.99);
    const d = clamp(decay, 0.01, 1);
    if (u < a) return u / a;
    return Math.max(0, 1 - ((u - a) / d));
  }

  function computeFrame(t, options) {
    const opts = options || {};
    const amp = clamp(opts.amplitude != null ? opts.amplitude : 1, 0, 4);
    const env = envelope(t, opts.attack || 0.15, opts.decay || 0.85);
    const offset = Math.sin(clamp(t, 0, 1) * Math.PI * 2) * env * amp;
    return { t: clamp(t, 0, 1), envelope: env, offset: offset, opacity: clamp(env, 0, 1) };
  }

  function sampleSequence(count, seed, options) {
    const n = Math.max(1, Math.min(256, Math.floor(count || 12)));
    const rng = createRng(seed);
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1);
      const frame = computeFrame(t, options);
      out.push({
        index: i,
        t: frame.t,
        envelope: frame.envelope,
        offset: frame.offset,
        jitter: (rng() - 0.5) * 2
      });
    }
    return out;
  }

  function prefersReducedMotion() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function createController(options) {
    const opts = Object.assign({ durationMs: 420, amplitude: 1, seed: 2026 }, options || {});
    let rafId = 0;
    let active = false;
    let startTime = 0;

    function stop() {
      active = false;
      if (rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
      }
      rafId = 0;
    }

    function trigger(onFrame, onDone) {
      stop();
      if (opts.reducedMotion || prefersReducedMotion()) {
        if (typeof onFrame === "function") onFrame(computeFrame(1, opts));
        if (typeof onDone === "function") onDone();
        return;
      }
      active = true;
      startTime = typeof performance !== "undefined" ? performance.now() : Date.now();
      function step(now) {
        if (!active) return;
        const ts = now != null ? now : Date.now();
        const elapsed = ts - startTime;
        const t = clamp(elapsed / Math.max(16, opts.durationMs), 0, 1);
        if (typeof onFrame === "function") onFrame(computeFrame(t, opts));
        if (t < 1 && typeof requestAnimationFrame === "function") {
          rafId = requestAnimationFrame(step);
        } else {
          stop();
          if (typeof onDone === "function") onDone();
        }
      }
      if (typeof requestAnimationFrame === "function") rafId = requestAnimationFrame(step);
      else step(startTime + opts.durationMs);
    }

    return {
      trigger: trigger,
      stop: stop,
      destroy: stop,
      isActive: function () { return active; }
    };
  }

  return {
    clamp: clamp,
    createRng: createRng,
    envelope: envelope,
    computeFrame: computeFrame,
    sampleSequence: sampleSequence,
    prefersReducedMotion: prefersReducedMotion,
    createController: createController
  };
});
