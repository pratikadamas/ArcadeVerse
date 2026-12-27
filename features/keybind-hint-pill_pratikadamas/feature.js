(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKeybindHintPill = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CONTEXT_HINTS = {
    'game-modal': [
      { keys: ['Esc'], action: 'Close Modal', touchRelevant: true },
      { keys: ['ArrowLeft', 'ArrowRight'], action: 'Prev / Next Game', touchRelevant: false },
      { keys: ['M'], action: 'Mute Audio', touchRelevant: false },
      { keys: ['F'], action: 'Fullscreen', touchRelevant: false }
    ],
    'catalog': [
      { keys: ['Mod', 'K'], action: 'Focus Search', touchRelevant: false },
      { keys: ['ArrowLeft', 'ArrowRight'], action: 'Navigate Filters', touchRelevant: false },
      { keys: ['Enter'], action: 'Launch Game', touchRelevant: true }
    ],
    'settings-modal': [
      { keys: ['Esc'], action: 'Save & Close', touchRelevant: true },
      { keys: ['Tab'], action: 'Next Control', touchRelevant: false }
    ]
  };

  function detectPlatform(userAgent) {
    var ua = typeof userAgent === 'string'
      ? userAgent
      : (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '');
    return /Mac|iPhone|iPad|iPod/i.test(ua) ? 'mac' : 'standard';
  }

  function formatShortcutKeys(keys, platform) {
    if (!Array.isArray(keys)) {
      throw new Error('keys must be an array.');
    }
    var isMac = platform === 'mac';
    return keys.map(function (k) {
      var s = String(k);
      if (s === 'Mod') return isMac ? 'Cmd' : 'Ctrl';
      if (s === 'ArrowLeft') return 'Left';
      if (s === 'ArrowRight') return 'Right';
      return s;
    });
  }

  function getHintsForContext(context, options) {
    if (typeof context !== 'string' || !context.trim()) {
      throw new Error('context must be a non-empty string.');
    }
    var opts = options || {};
    var platform = opts.platform || detectPlatform();
    var isTouchNarrow = Boolean(opts.isTouchNarrow);
    var raw = CONTEXT_HINTS[context] || CONTEXT_HINTS['catalog'];

    return raw.filter(function (item) {
      return isTouchNarrow ? item.touchRelevant : true;
    }).map(function (item) {
      return {
        keys: formatShortcutKeys(item.keys, platform),
        action: item.action,
        touchRelevant: item.touchRelevant
      };
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderHintsHtml(hints) {
    if (!Array.isArray(hints) || hints.length === 0) {
      return '<span class="khp-empty">Touch controls active</span>';
    }
    return hints.map(function (h) {
      var kbdHtml = h.keys.map(function (k) {
        return '<kbd class="khp-kbd">' + escapeHtml(k) + '</kbd>';
      }).join('<span class="khp-sep" aria-hidden="true">+</span>');
      return '<span class="khp-item">' + kbdHtml +
        '<span class="khp-action">' + escapeHtml(h.action) + '</span></span>';
    }).join('');
  }

  var activeInstance = null;

  function init(containerOrOptions, maybeOptions) {
    if (typeof document === 'undefined') {
      return null;
    }

    var container = containerOrOptions && containerOrOptions.nodeType === 1
      ? containerOrOptions
      : document.body;
    var opts = containerOrOptions && containerOrOptions.nodeType === 1
      ? (maybeOptions || {})
      : (containerOrOptions || {});

    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var signal = controller ? controller.signal : undefined;
    var currentContext = opts.context || 'game-modal';

    var bar = document.createElement('div');
    bar.className = 'khp-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Keyboard shortcuts');
    container.appendChild(bar);

    function render() {
      var isNarrow = typeof window !== 'undefined' ? window.innerWidth < 640 : false;
      var hasTouch = typeof window !== 'undefined' && ('ontouchstart' in window);
      var hints = getHintsForContext(currentContext, {
        platform: detectPlatform(),
        isTouchNarrow: isNarrow && hasTouch
      });
      bar.innerHTML = renderHintsHtml(hints);
    }

    if (typeof window !== 'undefined') {
      var listenerOpts = signal ? { signal: signal } : false;
      window.addEventListener('resize', render, listenerOpts);
    }

    render();

    var instance = {
      setContext: function (nextCtx) {
        currentContext = nextCtx;
        render();
      },
      render: render,
      destroy: function () {
        if (controller) {
          controller.abort();
        }
        if (bar.parentNode) {
          bar.parentNode.removeChild(bar);
        }
        if (activeInstance === instance) {
          activeInstance = null;
        }
      }
    };

    activeInstance = instance;
    return instance;
  }

  function destroy() {
    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }
  }

  return {
    CONTEXT_HINTS: CONTEXT_HINTS,
    detectPlatform: detectPlatform,
    formatShortcutKeys: formatShortcutKeys,
    getHintsForContext: getHintsForContext,
    renderHintsHtml: renderHintsHtml,
    init: init,
    destroy: destroy
  };
}));
