(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTagAutocompleteListenerTeardown = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createListenerRegistry() {
    let activeController = null;
    let tracked = [];

    function bind(target, eventName, handler) {
      if (!target || typeof target.addEventListener !== "function") return;
      if (!activeController && typeof AbortController !== "undefined") {
        activeController = new AbortController();
      }
      if (activeController && activeController.signal) {
        target.addEventListener(eventName, handler, { signal: activeController.signal });
      } else {
        target.addEventListener(eventName, handler);
      }
      tracked.push({ target, eventName, handler });
    }

    function teardown() {
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      tracked.forEach((entry) => {
        if (entry.target && typeof entry.target.removeEventListener === "function") {
          entry.target.removeEventListener(entry.eventName, entry.handler);
        }
      });
      tracked = [];
    }

    return { bind, teardown, getCount: () => tracked.length };
  }

  const registry = createListenerRegistry();
  let lastHandler = null;

  function init(target, onAction) {
    destroy();
    const host = target || (typeof document !== "undefined" ? document : null);
    if (!host) return null;
    lastHandler = onAction || function () {};
    registry.bind(host, "keydown", lastHandler);
    return registry;
  }

  function destroy() {
    registry.teardown();
    lastHandler = null;
  }

  return {
    createListenerRegistry,
    init,
    destroy
  };
});
