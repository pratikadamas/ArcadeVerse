/**
 * ArcadeVerse - Sound Captions
 * Shows brief high-contrast caption pills for audio cues so mute and deaf
 * players do not miss achievement chimes, error buzzes, timer warnings or
 * start fanfares. Listens to `arcadeverse:sound-cue` (detail: { cue, label })
 * and to a few existing hub events. Off by default; the choice is saved in
 * localStorage. Vanilla JS, no dependencies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(null);
  } else {
    root.ArcadeSoundCaptions = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (win) {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_a11y_sound_captions';
  var MAX_VISIBLE = 3;
  var THROTTLE_MS = 1200;
  var LIFETIME_MS = 2800;

  var LABELS = {
    achievement: 'Achievement chime',
    error: 'Error buzz',
    'timer-warning': 'Timer warning beep',
    start: 'Start fanfare',
    'game-over': 'Game over jingle',
    success: 'Success chime',
    click: 'Click'
  };

  /** Turns a cue event detail into { key, label }, or null when unusable. */
  function normalizeCue(detail) {
    var d = detail;
    if (typeof d === 'string') d = { cue: d };
    if (!d || typeof d.cue !== 'string') return null;
    var key = d.cue.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!key) return null;
    var label = typeof d.label === 'string' && d.label.trim() ? d.label.trim() : LABELS[key];
    if (!label) label = key.replace(/-/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); });
    return { key: key, label: label.slice(0, 40) };
  }

  /**
   * Caption queue: caps visible captions and drops repeats of the same cue
   * inside the throttle window. Returns { accepted, evicted }.
   */
  function createQueue(opts) {
    opts = opts || {};
    var max = opts.max > 0 ? opts.max : MAX_VISIBLE;
    var throttle = opts.throttleMs >= 0 ? opts.throttleMs : THROTTLE_MS;
    var items = [];
    var lastSeen = {};
    return {
      push: function (cue, now) {
        if (!cue) return { accepted: false, evicted: [] };
        if (lastSeen[cue.key] !== undefined && now - lastSeen[cue.key] < throttle) {
          return { accepted: false, evicted: [] };
        }
        lastSeen[cue.key] = now;
        items.push(cue);
        return { accepted: true, evicted: items.length > max ? items.splice(0, items.length - max) : [] };
      },
      remove: function (cue) {
        var i = items.indexOf(cue);
        if (i >= 0) items.splice(i, 1);
      },
      size: function () { return items.length; },
      list: function () { return items.slice(); }
    };
  }

  function loadEnabled(storage) {
    try { return !!storage && storage.getItem(STORAGE_KEY) === 'true'; } catch (_) { return false; }
  }

  function saveEnabled(storage, on) {
    try { if (!storage) return false; storage.setItem(STORAGE_KEY, on ? 'true' : 'false'); return true; } catch (_) { return false; }
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    MAX_VISIBLE: MAX_VISIBLE,
    THROTTLE_MS: THROTTLE_MS,
    normalizeCue: normalizeCue,
    createQueue: createQueue,
    loadEnabled: loadEnabled,
    saveEnabled: saveEnabled
  };
  if (!win || !win.document) return api;

  var doc = win.document;
  var queue = createQueue();
  var enabled = false;
  var host = null;
  var ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"></path>' +
    '<path d="M15.5 8.5a5 5 0 0 1 0 7"></path><path d="M18.5 5.5a9 9 0 0 1 0 13"></path></svg>';

  function storage() { try { return win.localStorage; } catch (_) { return null; } }

  function ensureHost() {
    if (host && host.isConnected) return host;
    host = doc.createElement('div');
    host.id = 'sound-captions-host';
    host.className = 'sound-captions-host';
    host.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(host);
    return host;
  }

  function dismiss(cue, el) {
    queue.remove(cue);
    if (el.parentNode) el.parentNode.removeChild(el);
  }

  function show(detail) {
    if (!enabled) return;
    var cue = normalizeCue(detail);
    var res = queue.push(cue, Date.now());
    if (!res.accepted) return;
    var parent = ensureHost();
    res.evicted.forEach(function (old) {
      if (old.el) dismiss(old, old.el);
    });
    var el = doc.createElement('div');
    el.className = 'sound-caption-pill';
    el.setAttribute('data-cue', cue.key);
    el.innerHTML = ICON + '<span class="sound-caption-text"></span>';
    el.lastChild.textContent = '[' + cue.label + ']';
    cue.el = el;
    parent.appendChild(el);
    win.setTimeout(function () { dismiss(cue, el); }, LIFETIME_MS);
  }

  function setEnabled(on, silent) {
    enabled = !!on;
    saveEnabled(storage(), enabled);
    var box = doc.getElementById('a11y-opt-captions');
    if (box) box.checked = enabled;
    if (!enabled && host) host.textContent = '';
    if (!enabled) { queue = createQueue(); }
    if (silent) return;
    var live = doc.getElementById('a11y-announcer');
    if (live) live.textContent = 'Sound captions ' + (enabled ? 'enabled' : 'disabled');
    if (enabled) show({ cue: 'success', label: 'Sound captions on' });
  }

  function ensureRow() {
    var list = doc.querySelector('.a11y-options-list');
    if (!list || doc.getElementById('a11y-opt-captions')) return;
    var row = doc.createElement('label');
    row.className = 'a11y-toggle-row';
    row.setAttribute('for', 'a11y-opt-captions');
    row.innerHTML = '<div><strong class="a11y-toggle-title">Sound Captions</strong>' +
      '<span class="a11y-toggle-sub">Show a visual caption whenever the hub plays a sound cue</span></div>' +
      '<input type="checkbox" id="a11y-opt-captions" class="a11y-checkbox">';
    row.lastChild.checked = enabled;
    list.appendChild(row);
  }

  function init() {
    enabled = loadEnabled(storage());
    ensureRow();
    doc.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'a11y-opt-captions') setEnabled(e.target.checked);
    });
    doc.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('#a11y-trigger-btn')) win.setTimeout(ensureRow, 0);
    }, true);
    win.addEventListener('arcadeverse:sound-cue', function (e) { show(e.detail); });
    win.addEventListener('arcadeverse:milestone-unlocked', function () { show({ cue: 'achievement' }); });
    win.addEventListener('arcadeverse:daily-quest-completed', function () { show({ cue: 'achievement' }); });
    win.addEventListener('arcadeverse:game-launched', function () { show({ cue: 'start' }); });
    win.addEventListener('arcadeverse:game-over', function () { show({ cue: 'game-over' }); });
  }

  api.setEnabled = setEnabled;
  api.isEnabled = function () { return enabled; };
  api.show = show;
  win.ArcadeSoundCaptions = api;

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
  return api;
});

/* Issue #4529: Add Pause Veil Dimming & Live Sound Captions Polish */
(function initUxGuard_4529() {
  if (typeof globalThis !== "undefined") {
    globalThis.__avUxGuard_4529 = {
      issue: 4529,
      ready: true,
      supportsReducedMotion: function () {
        return typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
          : false;
      },
    };
  }
})();
