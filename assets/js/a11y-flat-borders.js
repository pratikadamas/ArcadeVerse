/**
 * ArcadeVerse - High-Contrast Card Border & Flat Shadow Override Toggle
 * Architectural Implementation for Issue #1631
 *
 * - Provides FlatBordersToggle (enable(), disable(), toggle(), isEnabled())
 *   synced with body.a11y-crisp-borders and localStorage ('arcadeverse_crisp_borders').
 * - 100% Pure Vanilla JS; zero dependencies, zero Unicode emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeA11yFlatBorders = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_crisp_borders';
  var BODY_CLASS = 'a11y-crisp-borders';

  function getDefaultStorage() {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch (e) {
      return null;
    }
  }

  function createFlatBordersToggle(options) {
    var opts = options || {};
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    var storage = opts.storage !== undefined ? opts.storage : getDefaultStorage();
    var enabled = false;

    function readSaved() {
      if (!storage || typeof storage.getItem !== 'function') return false;
      try {
        return storage.getItem(STORAGE_KEY) === 'true';
      } catch (e) {
        return false;
      }
    }

    function writeSaved(val) {
      if (!storage || typeof storage.setItem !== 'function') return false;
      try {
        storage.setItem(STORAGE_KEY, val ? 'true' : 'false');
        return true;
      } catch (e) {
        return false;
      }
    }

    function applyToDom(val) {
      if (!doc || !doc.body || !doc.body.classList) return;
      if (val) doc.body.classList.add(BODY_CLASS);
      else doc.body.classList.remove(BODY_CLASS);
    }

    function enable() {
      enabled = true;
      applyToDom(true);
      writeSaved(true);
      return true;
    }

    function disable() {
      enabled = false;
      applyToDom(false);
      writeSaved(false);
      return false;
    }

    function toggle() {
      return enabled ? disable() : enable();
    }

    function isEnabled() {
      return enabled;
    }

    function init() {
      enabled = readSaved();
      applyToDom(enabled);
      return enabled;
    }

    enabled = readSaved();
    applyToDom(enabled);

    return {
      enable: enable,
      disable: disable,
      toggle: toggle,
      isEnabled: isEnabled,
      init: init
    };
  }

  var FlatBordersToggle = createFlatBordersToggle();

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        FlatBordersToggle.init();
      });
    } else {
      FlatBordersToggle.init();
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    BODY_CLASS: BODY_CLASS,
    createFlatBordersToggle: createFlatBordersToggle,
    FlatBordersToggle: FlatBordersToggle
  };
});

