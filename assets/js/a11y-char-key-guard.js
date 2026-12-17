(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yCharKeyGuard = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'a11y-char-key-guard';

  function isTextInput(target) {
    if (!target) return false;
    var tag = (target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
  }

  function isSingleCharKey(key) {
    return typeof key === 'string' && key.length === 1 && /\S/.test(key);
  }

  function shouldAllowShortcut(event, guardEnabled) {
    if (!event || isTextInput(event.target)) return false;
    if (!guardEnabled) return true;
    if (!isSingleCharKey(event.key)) return true;
    return Boolean(event.altKey || event.ctrlKey || event.metaKey);
  }

  function readGuardPreference(storage) {
    try {
      return storage && storage.getItem(STORAGE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function writeGuardPreference(storage, enabled) {
    try {
      if (storage) storage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    } catch (_) {
      // ignore
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    isTextInput: isTextInput,
    isSingleCharKey: isSingleCharKey,
    shouldAllowShortcut: shouldAllowShortcut,
    readGuardPreference: readGuardPreference,
    writeGuardPreference: writeGuardPreference
  };
}));
