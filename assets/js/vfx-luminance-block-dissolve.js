(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVfxLuminanceBlockDissolve = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DEFAULT_CONFIG = Object.freeze({
    seed: 2026,
    durationMs: 420,
    attack: 0.16,
    decay: 0.84,
    amplitude: 1.0,
    maxParticles: 64,
    maxEntries: 128,
    stiffness: 180,
    damping: 22,
    tolerance: 1e-4
  });

  function clamp(val, min, max) {
    if (typeof val !== "number" || !Number.isFinite(val)) return min;
    return Math.max(min, Math.min(max, val));
  }

  function lerp(a, b, t) {
    return a + (b - a) * clamp(t, 0, 1);
  }

  function smoothstep(edge0, edge1, x) {
    if (edge0 === edge1) return 0;
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function escapeHtml(input) {
    return String(input == null ? "" : input)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function createRng(seed) {
    let state = (Number(seed) || DEFAULT_CONFIG.seed) >>> 0;
    return function next() {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function envelope(t, attack, decay) {
    const u = clamp(t, 0, 1);
    const a = clamp(attack != null ? attack : DEFAULT_CONFIG.attack, 0.01, 0.99);
    const d = clamp(decay != null ? decay : DEFAULT_CONFIG.decay, 0.01, 1);
    if (u < a) return u / a;
    return Math.max(0, 1 - ((u - a) / d));
  }

  function springStep(value, target, velocity, dt, stiffness, damping) {
    const safeDt = clamp(dt, 0.001, 0.05);
    const k = clamp(stiffness != null ? stiffness : DEFAULT_CONFIG.stiffness, 10, 1200);
    const c = clamp(damping != null ? damping : DEFAULT_CONFIG.damping, 1, 200);
    const accel = (target - value) * k - velocity * c;
    const nextVel = velocity + accel * safeDt;
    const nextVal = value + nextVel * safeDt;
    return { value: nextVal, velocity: nextVel };
  }

  function computeMetrics(values) {
    const list = Array.isArray(values) ? values.filter(function (n) { return Number.isFinite(n); }) : [];
    if (list.length === 0) {
      return { count: 0, min: 0, max: 0, mean: 0, rms: 0, variance: 0 };
    }
    let min = list[0];
    let max = list[0];
    let sum = 0;
    let sqSum = 0;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
      sqSum += v * v;
    }
    const mean = sum / list.length;
    const rms = Math.sqrt(sqSum / list.length);
    let varSum = 0;
    for (let i = 0; i < list.length; i++) {
      const diff = list[i] - mean;
      varSum += diff * diff;
    }
    return {
      count: list.length,
      min: min,
      max: max,
      mean: mean,
      rms: rms,
      variance: varSum / list.length
    };
  }

  function normalizeOptions(options) {
    const raw = options && typeof options === "object" ? options : {};
    return {
      seed: (Number(raw.seed) || DEFAULT_CONFIG.seed) >>> 0,
      durationMs: clamp(raw.durationMs != null ? raw.durationMs : DEFAULT_CONFIG.durationMs, 16, 10000),
      attack: clamp(raw.attack != null ? raw.attack : DEFAULT_CONFIG.attack, 0.01, 0.99),
      decay: clamp(raw.decay != null ? raw.decay : DEFAULT_CONFIG.decay, 0.01, 1),
      amplitude: clamp(raw.amplitude != null ? raw.amplitude : DEFAULT_CONFIG.amplitude, 0, 10),
      maxParticles: Math.floor(clamp(raw.maxParticles != null ? raw.maxParticles : DEFAULT_CONFIG.maxParticles, 1, 512)),
      stiffness: clamp(raw.stiffness != null ? raw.stiffness : DEFAULT_CONFIG.stiffness, 10, 1200),
      damping: clamp(raw.damping != null ? raw.damping : DEFAULT_CONFIG.damping, 1, 200),
      reducedMotion: Boolean(raw.reducedMotion)
    };
  }

  function computeFrame(t, options) {
    const opts = normalizeOptions(options);
    const u = clamp(t, 0, 1);
    const env = envelope(u, opts.attack, opts.decay);
    const wave = Math.sin(u * Math.PI * 2);
    const offset = wave * env * opts.amplitude;
    const scale = 1 + (env * 0.08 * opts.amplitude);
    const opacity = clamp(env, 0, 1);
    return {
      t: u,
      envelope: env,
      wave: wave,
      offset: offset,
      scale: scale,
      opacity: opacity,
      reduced: opts.reducedMotion
    };
  }

  function sampleSequence(count, seed, options) {
    const n = Math.floor(clamp(count != null ? count : 16, 1, 256));
    const opts = normalizeOptions(options);
    const rng = createRng(seed != null ? seed : opts.seed);
    const frames = [];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1);
      const frame = computeFrame(t, opts);
      frames.push({
        index: i,
        t: frame.t,
        envelope: frame.envelope,
        offset: frame.offset,
        scale: frame.scale,
        opacity: frame.opacity,
        jitter: (rng() - 0.5) * 2
      });
    }
    return frames;
  }

  function simulateSpring(target, steps, dt, options) {
    const opts = normalizeOptions(options);
    const n = Math.floor(clamp(steps != null ? steps : 30, 1, 500));
    let state = { value: 0, velocity: 0 };
    const trace = [];
    for (let i = 0; i < n; i++) {
      state = springStep(state.value, target, state.velocity, dt || 0.016, opts.stiffness, opts.damping);
      trace.push({ step: i, value: state.value, velocity: state.velocity });
    }
    return trace;
  }

  function prefersReducedMotion() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function buildSummary(frames) {
    const offsets = (Array.isArray(frames) ? frames : []).map(function (f) { return f.offset; });
    const opacities = (Array.isArray(frames) ? frames : []).map(function (f) { return f.opacity; });
    return {
      offsetStats: computeMetrics(offsets),
      opacityStats: computeMetrics(opacities)
    };
  }

  function createController(options) {
    const opts = normalizeOptions(options);
    let rafId = 0;
    let active = false;
    let startTime = 0;
    let lastFrame = computeFrame(0, opts);
    let runCount = 0;

    function stop() {
      active = false;
      if (rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
      }
      rafId = 0;
    }

    function trigger(onFrame, onDone) {
      stop();
      runCount++;
      if (opts.reducedMotion || prefersReducedMotion()) {
        lastFrame = computeFrame(1, Object.assign({}, opts, { reducedMotion: true }));
        if (typeof onFrame === "function") onFrame(lastFrame);
        if (typeof onDone === "function") onDone(lastFrame);
        return lastFrame;
      }
      active = true;
      startTime = typeof performance !== "undefined" ? performance.now() : Date.now();
      function step(now) {
        if (!active) return;
        const ts = now != null ? now : Date.now();
        const t = clamp((ts - startTime) / opts.durationMs, 0, 1);
        lastFrame = computeFrame(t, opts);
        if (typeof onFrame === "function") onFrame(lastFrame);
        if (t < 1 && typeof requestAnimationFrame === "function") {
          rafId = requestAnimationFrame(step);
        } else {
          stop();
          if (typeof onDone === "function") onDone(lastFrame);
        }
      }
      if (typeof requestAnimationFrame === "function") {
        rafId = requestAnimationFrame(step);
      } else {
        step(startTime + opts.durationMs);
      }
      return lastFrame;
    }

    function getState() {
      return {
        active: active,
        runCount: runCount,
        lastFrame: lastFrame,
        options: opts
      };
    }

    return {
      trigger: trigger,
      stop: stop,
      destroy: stop,
      isActive: function () { return active; },
      getState: getState
    };
  }

  return {
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    escapeHtml: escapeHtml,
    createRng: createRng,
    envelope: envelope,
    springStep: springStep,
    computeMetrics: computeMetrics,
    normalizeOptions: normalizeOptions,
    computeFrame: computeFrame,
    sampleSequence: sampleSequence,
    simulateSpring: simulateSpring,
    buildSummary: buildSummary,
    prefersReducedMotion: prefersReducedMotion,
    createController: createController
  };
});
