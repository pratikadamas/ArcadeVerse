(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeModalEscapeStack = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createEscapeStack() {
    var stack = [];

    function push(entry) {
      if (!entry || typeof entry !== 'object' || !entry.id) {
        throw new Error('Stack entry must be an object with a non-empty id.');
      }
      var id = String(entry.id);
      if (stack.some(function (item) { return item.id === id; })) {
        return stack.length;
      }
      var activeEl = typeof document !== 'undefined' ? document.activeElement : null;
      stack.push({
        id: id,
        dialogEl: entry.dialogEl || null,
        triggerEl: entry.triggerEl || activeEl || null,
        onClose: typeof entry.onClose === 'function' ? entry.onClose : function () {}
      });
      return stack.length;
    }

    function restoreFocus(triggerEl) {
      if (!triggerEl || typeof triggerEl.focus !== 'function') return false;
      if (typeof triggerEl.isConnected === 'boolean' && !triggerEl.isConnected) return false;
      try {
        triggerEl.focus();
        return true;
      } catch (_) {
        return false;
      }
    }

    function pop(targetId) {
      if (stack.length === 0) return null;
      var removed = null;
      if (typeof targetId === 'string' && targetId) {
        var idx = stack.findIndex(function (item) { return item.id === targetId; });
        if (idx === -1) return null;
        removed = stack.splice(idx, 1)[0];
      } else {
        removed = stack.pop();
      }
      try {
        removed.onClose(removed);
      } catch (_) {}
      restoreFocus(removed.triggerEl);
      return removed;
    }

    function handleEscape() {
      if (stack.length === 0) return null;
      return pop();
    }

    function peek() {
      return stack.length > 0 ? stack[stack.length - 1] : null;
    }

    function getStack() {
      return stack.slice();
    }

    function clear() {
      stack = [];
    }

    return {
      push: push,
      pop: pop,
      handleEscape: handleEscape,
      peek: peek,
      getStack: getStack,
      clear: clear
    };
  }

  function applyInertToBackground(roots, activeDialogEl, shouldInert) {
    if (!Array.isArray(roots)) return;
    for (var i = 0; i < roots.length; i++) {
      var el = roots[i];
      if (!el || el === activeDialogEl) continue;
      if (shouldInert) {
        el.setAttribute('aria-hidden', 'true');
        if ('inert' in el) el.inert = true;
      } else {
        el.removeAttribute('aria-hidden');
        if ('inert' in el) el.inert = false;
      }
    }
  }

  var activeInstance = null;

  function init(options) {
    if (typeof document === 'undefined') {
      return null;
    }

    if (activeInstance) {
      activeInstance.destroy();
      activeInstance = null;
    }

    var opts = options || {};
    var stack = createEscapeStack();
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var signal = controller ? controller.signal : undefined;
    var backgroundRoots = Array.isArray(opts.backgroundRoots) ? opts.backgroundRoots : [];

    function syncInert() {
      var top = stack.peek();
      applyInertToBackground(backgroundRoots, top ? top.dialogEl : null, Boolean(top));
    }

    function onKeyDown(evt) {
      if (evt.key === 'Escape' && stack.getStack().length > 0) {
        evt.preventDefault();
        stack.handleEscape();
        syncInert();
      }
    }

    if (typeof window !== 'undefined') {
      var listenerOpts = signal ? { signal: signal } : false;
      window.addEventListener('keydown', onKeyDown, listenerOpts);
    }

    var instance = {
      push: function (entry) {
        var len = stack.push(entry);
        syncInert();
        return len;
      },
      pop: function (id) {
        var res = stack.pop(id);
        syncInert();
        return res;
      },
      getStack: stack.getStack,
      destroy: function () {
        if (controller) {
          controller.abort();
        }
        stack.clear();
        applyInertToBackground(backgroundRoots, null, false);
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
    createEscapeStack: createEscapeStack,
    applyInertToBackground: applyInertToBackground,
    init: init,
    destroy: destroy
  };
}));
