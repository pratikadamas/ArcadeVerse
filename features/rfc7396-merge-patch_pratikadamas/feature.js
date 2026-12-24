(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeRfc7396MergePatch = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  function isPlainObject(val) {
    return val !== null && typeof val === 'object' && !Array.isArray(val);
  }

  function deepClone(val) {
    if (Array.isArray(val)) return val.map(deepClone);
    if (!isPlainObject(val)) return val;
    var out = {};
    Object.keys(val).forEach(function (k) {
      if (!UNSAFE_KEYS.has(k)) out[k] = deepClone(val[k]);
    });
    return out;
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (!deepEqual(a[i], b[i])) return false;
      }
      return true;
    }
    if (isPlainObject(a) && isPlainObject(b)) {
      var ka = Object.keys(a);
      var kb = Object.keys(b);
      if (ka.length !== kb.length) return false;
      for (var j = 0; j < ka.length; j++) {
        var k = ka[j];
        if (!Object.prototype.hasOwnProperty.call(b, k) || !deepEqual(a[k], b[k])) return false;
      }
      return true;
    }
    return false;
  }

  function mergePatch(target, patch) {
    if (!isPlainObject(patch)) {
      return deepClone(patch);
    }
    var result = isPlainObject(target) ? deepClone(target) : {};
    var keys = Object.keys(patch);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (UNSAFE_KEYS.has(k)) continue;
      var val = patch[k];
      if (val === null) {
        delete result[k];
      } else {
        result[k] = mergePatch(result[k], val);
      }
    }
    return result;
  }

  function createDiff(source, target) {
    if (!isPlainObject(source) || !isPlainObject(target)) {
      return deepClone(target);
    }
    var diff = {};
    var srcKeys = Object.keys(source);
    for (var i = 0; i < srcKeys.length; i++) {
      var k = srcKeys[i];
      if (UNSAFE_KEYS.has(k)) continue;
      if (!Object.prototype.hasOwnProperty.call(target, k)) {
        diff[k] = null;
      }
    }

    var tgtKeys = Object.keys(target);
    for (var j = 0; j < tgtKeys.length; j++) {
      var tk = tgtKeys[j];
      if (UNSAFE_KEYS.has(tk)) continue;
      if (!Object.prototype.hasOwnProperty.call(source, tk)) {
        diff[tk] = deepClone(target[tk]);
      } else if (!deepEqual(source[tk], target[tk])) {
        diff[tk] = createDiff(source[tk], target[tk]);
      }
    }
    return diff;
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    var a = { title: 'Snake', config: { speed: 1, sound: true }, tags: ['retro'] };
    var b = { title: 'Snake DX', config: { speed: 2 }, tags: ['retro', 'arcade'] };
    var diff = createDiff(a, b);
    var applied = mergePatch(a, diff);

    container.innerHTML =
      '<div class="rmp-panel" role="region" aria-label="RFC 7396 JSON Merge Patch">' +
      '  <h3>RFC 7396 JSON Merge Patch &amp; Diff</h3>' +
      '  <pre class="rmp-out">' + JSON.stringify({ diff: diff, applied: applied }, null, 2) + '</pre>' +
      '</div>';
    return { diff: diff, applied: applied };
  }

  return {
    mergePatch: mergePatch,
    createDiff: createDiff,
    deepEqual: deepEqual,
    mount: mount
  };
});
