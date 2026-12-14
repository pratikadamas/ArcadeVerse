(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3026 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'toast-stacker';

  function createToastStacker(options) {
    var opts = options || {};
    var maxVisible = Math.max(1, Number(opts.maxVisible) || 3);
    var defaultDurationMs = Math.max(500, Number(opts.durationMs) || 3500);
    var nowFn = opts.now || function () { return Date.now(); };
    var setTimer = opts.setTimeout || setTimeout;
    var clearTimer = opts.clearTimeout || clearTimeout;
    var items = [];
    var seq = 1;
    var listeners = [];

    function emit() {
      var snap = items.map(function (t) {
        return { id: t.id, message: t.message, variant: t.variant, paused: t.paused };
      });
      for (var i = 0; i < listeners.length; i++) listeners[i](snap);
    }

    function dismiss(id) {
      var idx = -1;
      for (var i = 0; i < items.length; i++) {
        if (items[i].id === id) { idx = i; break; }
      }
      if (idx === -1) return false;
      var entry = items[idx];
      if (entry.timerId !== null) clearTimer(entry.timerId);
      items.splice(idx, 1);
      emit();
      return true;
    }

    function scheduleAutoDismiss(entry) {
      if (entry.timerId !== null) clearTimer(entry.timerId);
      entry.startedAt = nowFn();
      entry.timerId = setTimer(function () { dismiss(entry.id); }, entry.remainingMs);
    }

    function push(message, variant, durationMs) {
      var cleanMsg = String(message || '').trim();
      if (!cleanMsg) return null;
      while (items.length >= maxVisible) {
        dismiss(items[0].id);
      }
      var entry = {
        id: 'toast-' + (seq++),
        message: cleanMsg,
        variant: variant || 'info',
        remainingMs: Math.max(500, Number(durationMs) || defaultDurationMs),
        startedAt: nowFn(),
        paused: false,
        timerId: null
      };
      items.push(entry);
      scheduleAutoDismiss(entry);
      emit();
      return entry.id;
    }

    function pause(id) {
      for (var i = 0; i < items.length; i++) {
        var entry = items[i];
        if (entry.id === id && !entry.paused) {
          var elapsed = Math.max(0, nowFn() - entry.startedAt);
          entry.remainingMs = Math.max(200, entry.remainingMs - elapsed);
          if (entry.timerId !== null) clearTimer(entry.timerId);
          entry.timerId = null;
          entry.paused = true;
          emit();
          return true;
        }
      }
      return false;
    }

    function resume(id) {
      for (var i = 0; i < items.length; i++) {
        var entry = items[i];
        if (entry.id === id && entry.paused) {
          entry.paused = false;
          scheduleAutoDismiss(entry);
          emit();
          return true;
        }
      }
      return false;
    }

    return {
      FEATURE_ID: FEATURE_ID,
      push: push,
      dismiss: dismiss,
      pause: pause,
      resume: resume,
      getItems: function () { return items.slice(); },
      subscribe: function (fn) { listeners.push(fn); }
    };
  }

  return { FEATURE_ID: FEATURE_ID, createToastStacker: createToastStacker };
}));
