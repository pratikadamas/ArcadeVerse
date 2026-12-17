(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSelectiveDataClearWizard = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function classifyStorageKey(key) {
    var k = String(key || '');
    if (k.indexOf('arcadeverse_') !== 0 && k.indexOf('a11y-') !== 0) return 'external';
    if (k.indexOf('search') !== -1 || k.indexOf('filter') !== -1) return 'Search & Filters';
    if (k.indexOf('score') !== -1 || k.indexOf('highscore') !== -1) return 'High Scores';
    if (k.indexOf('a11y-') === 0 || k.indexOf('pref') !== -1 || k.indexOf('hud') !== -1) return 'UI & A11y Preferences';
    return 'Play History & Notes';
  }

  function summarizeStorageBuckets(storage) {
    var buckets = {
      'Search & Filters': { keys: [], bytes: 0 },
      'Play History & Notes': { keys: [], bytes: 0 },
      'UI & A11y Preferences': { keys: [], bytes: 0 },
      'High Scores': { keys: [], bytes: 0 }
    };
    if (!storage || typeof storage.length !== 'number') return buckets;
    for (var i = 0; i < storage.length; i += 1) {
      var key = storage.key(i);
      var cat = classifyStorageKey(key);
      if (cat === 'external') continue;
      var val = storage.getItem(key) || '';
      buckets[cat].keys.push(key);
      buckets[cat].bytes += (key.length + val.length) * 2;
    }
    return buckets;
  }

  function clearBucket(storage, bucketName) {
    var buckets = summarizeStorageBuckets(storage);
    var target = buckets[bucketName];
    if (!target || !storage) return 0;
    target.keys.forEach(function (k) {
      storage.removeItem(k);
    });
    return target.keys.length;
  }

  function renderClearWizard(container, options) {
    if (!container || typeof document === 'undefined') return null;
    var opts = options || {};
    var storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);

    function draw() {
      container.innerHTML = '';
      var wrap = document.createElement('div');
      wrap.className = 'av-clear-wizard';
      var buckets = summarizeStorageBuckets(storage);
      Object.keys(buckets).forEach(function (name) {
        var row = document.createElement('div');
        row.className = 'av-clear-row';
        var label = document.createElement('span');
        label.textContent = name + ' (' + buckets[name].keys.length + ' keys, ' + buckets[name].bytes + ' B)';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'av-clear-btn';
        btn.textContent = 'Clear';
        btn.disabled = buckets[name].keys.length === 0;
        btn.addEventListener('click', function () {
          clearBucket(storage, name);
          draw();
        });
        row.appendChild(label);
        row.appendChild(btn);
        wrap.appendChild(row);
      });
      container.appendChild(wrap);
    }

    draw();
    return { refresh: draw };
  }

  return {
    classifyStorageKey: classifyStorageKey,
    summarizeStorageBuckets: summarizeStorageBuckets,
    clearBucket: clearBucket,
    renderClearWizard: renderClearWizard
  };
}));
