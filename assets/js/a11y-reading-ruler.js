/**
 * ArcadeVerse - Translucent Reading Ruler & Focus Line Guide
 * Issue #2863
 *
 * A horizontal tinted bar that follows the pointer and keyboard focus so
 * readers can keep their place on dense cards and leaderboard tables.
 * Toggle, height and opacity live in the Accessibility Hub drawer.
 * Pure vanilla JS, no dependencies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeReadingRuler = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_reading_ruler';
  var ROOT_CLASS = 'a11y-reading-ruler-on';
  var MIN_HEIGHT = 16;
  var MAX_HEIGHT = 120;
  var MIN_OPACITY = 0.05;
  var MAX_OPACITY = 0.6;
  var DEFAULTS = { enabled: false, height: 40, opacity: 0.2 };

  function toNumber(value, fallback) {
    var n = typeof value === 'number' ? value : parseFloat(value);
    return isFinite(n) ? n : fallback;
  }

  function clampHeight(value) {
    var n = Math.round(toNumber(value, DEFAULTS.height));
    return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, n));
  }

  function clampOpacity(value) {
    var n = toNumber(value, DEFAULTS.opacity);
    return Math.round(Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, n)) * 100) / 100;
  }

  /** Top edge of the bar so it is centred on centerY and stays inside the viewport. */
  function clampY(centerY, barHeight, viewportHeight) {
    var h = clampHeight(barHeight);
    var maxTop = Math.max(0, toNumber(viewportHeight, 0) - h);
    var top = toNumber(centerY, 0) - h / 2;
    return Math.min(maxTop, Math.max(0, top));
  }

  function sanitize(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled: src.enabled === true,
      height: clampHeight(src.height),
      opacity: clampOpacity(src.opacity)
    };
  }

  function defaultStorage() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function createReadingRuler(options) {
    var opts = options || {};
    var storage = opts.storage !== undefined ? opts.storage : defaultStorage();
    var state = sanitize(null);
    var listeners = [];

    function load() {
      try {
        var raw = storage && storage.getItem(STORAGE_KEY);
        state = sanitize(raw ? JSON.parse(raw) : null);
      } catch (e) {
        state = sanitize(null);
      }
      return state;
    }

    function save() {
      try { if (storage) storage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
    }

    function emit() {
      var snap = get();
      for (var i = 0; i < listeners.length; i++) listeners[i](snap);
    }

    function get() { return { enabled: state.enabled, height: state.height, opacity: state.opacity }; }

    function set(patch) {
      var next = patch || {};
      if ('enabled' in next) state.enabled = next.enabled === true;
      if ('height' in next) state.height = clampHeight(next.height);
      if ('opacity' in next) state.opacity = clampOpacity(next.opacity);
      save();
      emit();
      return get();
    }

    load();
    return {
      get: get,
      set: set,
      load: load,
      toggle: function () { return set({ enabled: !state.enabled }).enabled; },
      reset: function () { return set(DEFAULTS); },
      onChange: function (fn) { listeners.push(fn); }
    };
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    ROOT_CLASS: ROOT_CLASS,
    MIN_HEIGHT: MIN_HEIGHT,
    MAX_HEIGHT: MAX_HEIGHT,
    MIN_OPACITY: MIN_OPACITY,
    MAX_OPACITY: MAX_OPACITY,
    DEFAULTS: DEFAULTS,
    clampHeight: clampHeight,
    clampOpacity: clampOpacity,
    clampY: clampY,
    sanitize: sanitize,
    createReadingRuler: createReadingRuler
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') return api;

  var ruler = createReadingRuler();
  var bar = null;
  var lastY = null;
  var frame = 0;

  function paint() {
    frame = 0;
    if (!bar) return;
    var s = ruler.get();
    var y = lastY === null ? window.innerHeight / 3 : lastY;
    bar.style.height = s.height + 'px';
    bar.style.opacity = String(s.opacity);
    bar.style.transform = 'translate3d(0,' + clampY(y, s.height, window.innerHeight) + 'px,0)';
  }

  function schedule(y) {
    if (typeof y === 'number') lastY = y;
    if (!frame) frame = window.requestAnimationFrame(paint);
  }

  function onPointer(e) { if (e.pointerType !== 'touch') schedule(e.clientY); }

  function onFocus(e) {
    var el = e.target;
    if (!el || typeof el.getBoundingClientRect !== 'function' || el === document.body) return;
    var r = el.getBoundingClientRect();
    schedule(r.top + r.height / 2);
  }

  function apply(s) {
    document.documentElement.classList.toggle(ROOT_CLASS, s.enabled);
    if (s.enabled && !bar) {
      bar = document.createElement('div');
      bar.id = 'a11y-reading-ruler';
      bar.className = 'a11y-reading-ruler';
      bar.setAttribute('aria-hidden', 'true');
      document.body.appendChild(bar);
    }
    if (bar) bar.hidden = !s.enabled;
    if (s.enabled) {
      if (lastY === null && document.activeElement && document.activeElement !== document.body) {
        onFocus({ target: document.activeElement });
      }
      schedule();
    }
  }

  function syncDrawer(s) {
    var cb = document.getElementById('a11y-opt-ruler');
    var h = document.getElementById('a11y-opt-ruler-height');
    var o = document.getElementById('a11y-opt-ruler-opacity');
    if (cb) cb.checked = s.enabled;
    if (h) { h.value = s.height; h.setAttribute('aria-valuetext', s.height + ' pixels'); }
    if (o) { o.value = Math.round(s.opacity * 100); o.setAttribute('aria-valuetext', Math.round(s.opacity * 100) + ' percent'); }
  }

  function buildDrawerRow() {
    var list = document.querySelector('.a11y-options-list');
    if (!list || document.getElementById('a11y-ruler-row')) return;
    var s = ruler.get();
    var row = document.createElement('div');
    row.id = 'a11y-ruler-row';
    row.className = 'a11y-toggle-row a11y-ruler-row';
    row.innerHTML =
      '<label class="a11y-ruler-main" for="a11y-opt-ruler"><div>' +
      '<strong class="a11y-toggle-title">Reading Ruler</strong>' +
      '<span class="a11y-toggle-sub">Tinted line guide that follows your pointer and keyboard focus</span></div>' +
      '<input type="checkbox" id="a11y-opt-ruler" class="a11y-ruler-checkbox"' + (s.enabled ? ' checked' : '') + '></label>' +
      '<div class="a11y-ruler-controls">' +
      '<label for="a11y-opt-ruler-height">Height</label>' +
      '<input type="range" id="a11y-opt-ruler-height" min="' + MIN_HEIGHT + '" max="' + MAX_HEIGHT + '" step="4" value="' + s.height + '">' +
      '<label for="a11y-opt-ruler-opacity">Opacity</label>' +
      '<input type="range" id="a11y-opt-ruler-opacity" min="' + Math.round(MIN_OPACITY * 100) + '" max="' + Math.round(MAX_OPACITY * 100) + '" step="5" value="' + Math.round(s.opacity * 100) + '">' +
      '</div>';
    list.appendChild(row);
    syncDrawer(s);
  }

  function init() {
    ruler.onChange(function (s) { apply(s); syncDrawer(s); });
    document.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('focusin', onFocus);
    window.addEventListener('resize', function () { schedule(); });
    document.addEventListener('change', function (e) {
      var id = e.target && e.target.id;
      if (id === 'a11y-opt-ruler') ruler.set({ enabled: e.target.checked });
    });
    document.addEventListener('input', function (e) {
      var id = e.target && e.target.id;
      if (id === 'a11y-opt-ruler-height') ruler.set({ height: e.target.value });
      else if (id === 'a11y-opt-ruler-opacity') ruler.set({ opacity: toNumber(e.target.value, 20) / 100 });
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('#a11y-reset-btn')) ruler.reset();
    });
    buildDrawerRow();
    apply(ruler.get());
  }

  api.ruler = ruler;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return api;
});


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

/* Issue #4390: Passive Scroll & RAF-Coalesced Resize Helper */
(function initRafGuard_4390() {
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
  if (typeof globalThis !== "undefined") globalThis.__avRafGuard_4390 = { schedule, cancel };
})();
