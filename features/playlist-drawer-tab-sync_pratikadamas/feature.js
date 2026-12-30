(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePlaylistDrawerTabSync = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_KEY = "arcade.playlist.active";

  function createTabSync(storageKey, onSync) {
    const key = storageKey || DEFAULT_KEY;
    let activeValue = null;

    function handleStorageEvent(evt) {
      if (!evt || evt.key !== key) return false;
      activeValue = evt.newValue;
      if (typeof onSync === "function") {
        onSync(activeValue);
      }
      return true;
    }

    return {
      key,
      handleStorageEvent,
      getActiveValue: () => activeValue
    };
  }

  let cleanupFns = [];

  function init(win, storageKey, onSync) {
    destroy();
    const target = win || (typeof window !== "undefined" ? window : null);
    const sync = createTabSync(storageKey, onSync);
    if (target && typeof target.addEventListener === "function") {
      target.addEventListener("storage", sync.handleStorageEvent);
      cleanupFns.push(() => target.removeEventListener("storage", sync.handleStorageEvent));
    }
    return sync;
  }

  function destroy() {
    cleanupFns.forEach((fn) => fn());
    cleanupFns = [];
  }

  return {
    DEFAULT_KEY,
    createTabSync,
    init,
    destroy
  };
});
