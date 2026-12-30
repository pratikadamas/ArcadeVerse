(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TagAutocompleteStorageFallback = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_STORAGE_KEY = 'arcadeverse:tag-autocomplete:prefs';

  function resolveDefaultStorage() {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch (err) {
      return null;
    }
    return null;
  }

  /**
   * Wraps a Web Storage-compatible object with an in-memory Map fallback so
   * SecurityError, QuotaExceededError, or private-mode restrictions never throw.
   */
  function createSafeStorage(storageProvider) {
    var memoryStore = new Map();
    var lastError = null;
    var storageDegraded = false;

    function getProvider() {
      if (storageProvider !== undefined) {
        return storageProvider;
      }
      return resolveDefaultStorage();
    }

    function getItem(key) {
      var provider = getProvider();
      if (provider && typeof provider.getItem === 'function') {
        try {
          var value = provider.getItem(key);
          if (value !== null && value !== undefined) {
            memoryStore.set(key, String(value));
            return String(value);
          }
        } catch (err) {
          lastError = err;
          storageDegraded = true;
        }
      } else {
        storageDegraded = true;
      }
      return memoryStore.has(key) ? memoryStore.get(key) : null;
    }

    function setItem(key, value) {
      var serialized = String(value);
      memoryStore.set(key, serialized);
      var provider = getProvider();
      if (provider && typeof provider.setItem === 'function') {
        try {
          provider.setItem(key, serialized);
          return true;
        } catch (err) {
          lastError = err;
          storageDegraded = true;
          return false;
        }
      }
      storageDegraded = true;
      return false;
    }

    function removeItem(key) {
      memoryStore.delete(key);
      var provider = getProvider();
      if (provider && typeof provider.removeItem === 'function') {
        try {
          provider.removeItem(key);
          return true;
        } catch (err) {
          lastError = err;
          storageDegraded = true;
          return false;
        }
      }
      storageDegraded = true;
      return false;
    }

    function getDiagnostics() {
      return {
        degraded: storageDegraded,
        lastError: lastError ? lastError.name || String(lastError) : null,
        memoryKeys: memoryStore.size
      };
    }

    return {
      getItem: getItem,
      setItem: setItem,
      removeItem: removeItem,
      getDiagnostics: getDiagnostics
    };
  }

  function normalizeTag(tag) {
    return String(tag || '').trim().toLowerCase();
  }

  function uniqueTags(list) {
    var seen = new Set();
    var out = [];
    if (!Array.isArray(list)) {
      return out;
    }
    for (var i = 0; i < list.length; i++) {
      var normalized = normalizeTag(list[i]);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        out.push(normalized);
      }
    }
    return out;
  }

  /**
   * Creates a Tag Autocomplete controller with hardened preference persistence.
   */
  function createTagAutocomplete(options) {
    var opts = options || {};
    var storageKey = opts.storageKey || DEFAULT_STORAGE_KEY;
    var maxRecent = typeof opts.maxRecent === 'number' ? opts.maxRecent : 8;
    var availableTags = uniqueTags(opts.availableTags || []);
    var safeStorage = opts.safeStorage || createSafeStorage(opts.storage);

    var state = {
      selectedTags: [],
      recentTags: [],
      query: ''
    };

    function loadPreferences() {
      var raw = safeStorage.getItem(storageKey);
      if (!raw) {
        return;
      }
      try {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state.selectedTags = uniqueTags(parsed.selectedTags);
          state.recentTags = uniqueTags(parsed.recentTags).slice(0, maxRecent);
        }
      } catch (err) {
        state.selectedTags = [];
        state.recentTags = [];
      }
    }

    function savePreferences() {
      var payload = JSON.stringify({
        selectedTags: state.selectedTags,
        recentTags: state.recentTags
      });
      return safeStorage.setItem(storageKey, payload);
    }

    function filterTags(query) {
      state.query = normalizeTag(query);
      if (!state.query) {
        return availableTags.filter(function (tag) {
          return state.selectedTags.indexOf(tag) === -1;
        });
      }
      return availableTags.filter(function (tag) {
        return tag.indexOf(state.query) !== -1 && state.selectedTags.indexOf(tag) === -1;
      });
    }

    function selectTag(tag) {
      var normalized = normalizeTag(tag);
      if (!normalized) {
        return false;
      }
      if (state.selectedTags.indexOf(normalized) === -1) {
        state.selectedTags = state.selectedTags.concat([normalized]);
      }
      state.recentTags = [normalized]
        .concat(
          state.recentTags.filter(function (item) {
            return item !== normalized;
          })
        )
        .slice(0, maxRecent);
      savePreferences();
      return true;
    }

    function removeTag(tag) {
      var normalized = normalizeTag(tag);
      var next = state.selectedTags.filter(function (item) {
        return item !== normalized;
      });
      if (next.length === state.selectedTags.length) {
        return false;
      }
      state.selectedTags = next;
      savePreferences();
      return true;
    }

    function clearTags() {
      state.selectedTags = [];
      savePreferences();
    }

    function getState() {
      return {
        selectedTags: state.selectedTags.slice(),
        recentTags: state.recentTags.slice(),
        query: state.query,
        storage: safeStorage.getDiagnostics()
      };
    }

    loadPreferences();

    return {
      filterTags: filterTags,
      selectTag: selectTag,
      removeTag: removeTag,
      clearTags: clearTags,
      getState: getState,
      savePreferences: savePreferences,
      loadPreferences: loadPreferences
    };
  }

  return {
    DEFAULT_STORAGE_KEY: DEFAULT_STORAGE_KEY,
    createSafeStorage: createSafeStorage,
    createTagAutocomplete: createTagAutocomplete
  };
});
