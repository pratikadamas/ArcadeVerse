(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePlaylistDrawerStorageFallback = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createSafeStorage(storageImpl) {
    const memory = new Map();

    function getStorage() {
      if (storageImpl !== undefined) return storageImpl;
      try {
        return typeof localStorage !== "undefined" ? localStorage : null;
      } catch (_err) {
        return null;
      }
    }

    function getItem(key, fallbackValue) {
      const store = getStorage();
      if (store && typeof store.getItem === "function") {
        try {
          const val = store.getItem(key);
          if (val !== null && val !== undefined) return val;
        } catch (_err) {
          // Fall through to in-memory store
        }
      }
      return memory.has(key) ? memory.get(key) : fallbackValue;
    }

    function setItem(key, value) {
      const str = String(value);
      memory.set(key, str);
      const store = getStorage();
      if (store && typeof store.setItem === "function") {
        try {
          store.setItem(key, str);
          return { persisted: true, value: str };
        } catch (_err) {
          return { persisted: false, value: str };
        }
      }
      return { persisted: false, value: str };
    }

    return { getItem, setItem };
  }

  function init() {
    return createSafeStorage();
  }

  function destroy() {}

  return {
    createSafeStorage,
    init,
    destroy
  };
});
