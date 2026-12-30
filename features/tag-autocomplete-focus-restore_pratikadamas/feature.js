(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTagAutocompleteFocusRestore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createFocusCoordinator() {
    let lastTrigger = null;
    let isOpen = false;

    function open(triggerEl) {
      lastTrigger = triggerEl || null;
      isOpen = true;
      return lastTrigger;
    }

    function close(reason) {
      if (!isOpen) return null;
      isOpen = false;
      const target = lastTrigger;
      lastTrigger = null;
      if (
        reason === "escape" &&
        target &&
        target.isConnected !== false &&
        typeof target.focus === "function"
      ) {
        target.focus();
        return target;
      }
      return null;
    }

    function getState() {
      return { isOpen, lastTrigger };
    }

    return { open, close, getState };
  }

  let cleanupFns = [];

  function init() {
    destroy();
    if (typeof document === "undefined") return null;

    const coordinator = createFocusCoordinator();

    function onKeyDown(e) {
      if (e.key === "Escape" && coordinator.getState().isOpen) {
        coordinator.close("escape");
      }
    }

    document.addEventListener("keydown", onKeyDown);
    cleanupFns.push(() => document.removeEventListener("keydown", onKeyDown));
    return coordinator;
  }

  function destroy() {
    cleanupFns.forEach((fn) => fn());
    cleanupFns = [];
  }

  return {
    createFocusCoordinator,
    init,
    destroy
  };
});
