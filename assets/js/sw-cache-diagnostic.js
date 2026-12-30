(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSwCacheDiagnostic = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function formatBytes(bytes) {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
      throw new Error('bytes must be a non-negative finite number.');
    }
    if (bytes === 0) return '0 B';
    var units = ['B', 'KB', 'MB', 'GB'];
    var idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    var val = bytes / Math.pow(1024, idx);
    return (idx === 0 ? val : val.toFixed(1)) + ' ' + units[idx];
  }

  function getCacheStorage(customCaches) {
    if (customCaches) return customCaches;
    try {
      if (typeof caches !== 'undefined') return caches;
    } catch (_) {
      return null;
    }
    return null;
  }

  async function inspectCacheBuckets(customCaches, activeVersion) {
    var store = getCacheStorage(customCaches);
    if (!store || typeof store.keys !== 'function') {
      return { supported: false, buckets: [], totalEntries: 0 };
    }

    var names = await store.keys();
    var buckets = [];
    var totalEntries = 0;

    for (var i = 0; i < names.length; i++) {
      var name = String(names[i]);
      var cache = await store.open(name);
      var reqs = cache && typeof cache.keys === 'function' ? await cache.keys() : [];
      var count = Array.isArray(reqs) ? reqs.length : 0;
      totalEntries += count;
      var stale = Boolean(activeVersion && name.indexOf(String(activeVersion)) === -1);
      buckets.push({
        name: name,
        entryCount: count,
        stale: stale
      });
    }

    return {
      supported: true,
      buckets: buckets,
      totalEntries: totalEntries
    };
  }

  async function deleteCacheBucket(customCaches, bucketName) {
    var store = getCacheStorage(customCaches);
    if (!store || typeof store.delete !== 'function' || !bucketName) {
      return false;
    }
    return Boolean(await store.delete(String(bucketName)));
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var activeVersion = opts.activeVersion || '';

    container.innerHTML = '';
    var rootEl = document.createElement('section');
    rootEl.className = 'scd-drawer';
    rootEl.setAttribute('role', 'region');
    rootEl.setAttribute('aria-label', 'Service worker cache diagnostics');
    rootEl.innerHTML =
      '<div class="scd-header">' +
      '  <div class="scd-title">Offline Cache Diagnostics</div>' +
      '  <button type="button" class="scd-btn" data-role="refresh">Refresh</button>' +
      '</div>' +
      '<div class="scd-status" aria-live="polite"></div>' +
      '<div class="scd-list"></div>';

    container.appendChild(rootEl);

    var statusEl = rootEl.querySelector('.scd-status');
    var listEl = rootEl.querySelector('.scd-list');

    async function render() {
      var report = await inspectCacheBuckets(opts.caches, activeVersion);
      if (!report.supported) {
        statusEl.textContent = 'Cache Storage API unavailable in this environment.';
        listEl.innerHTML = '';
        return;
      }
      statusEl.textContent = 'Buckets: ' + report.buckets.length + ' | Total Entries: ' + report.totalEntries;
      listEl.innerHTML = '';
      report.buckets.forEach(function (b) {
        var row = document.createElement('div');
        row.className = 'scd-row';

        var nameSpan = document.createElement('span');
        nameSpan.className = 'scd-name';
        nameSpan.textContent = String(b.name) + (b.stale ? ' (stale)' : '');

        var countSpan = document.createElement('span');
        countSpan.className = 'scd-count';
        countSpan.textContent = String(b.entryCount) + ' entries';

        var purgeBtn = document.createElement('button');
        purgeBtn.type = 'button';
        purgeBtn.className = 'scd-btn';
        purgeBtn.textContent = 'Purge';
        purgeBtn.setAttribute('data-purge', String(b.name));

        row.appendChild(nameSpan);
        row.appendChild(countSpan);
        row.appendChild(purgeBtn);
        listEl.appendChild(row);
      });
    }

    rootEl.addEventListener('click', async function (evt) {
      if (evt.target.getAttribute('data-role') === 'refresh') {
        await render();
      } else if (evt.target.hasAttribute('data-purge')) {
        var name = evt.target.getAttribute('data-purge');
        await deleteCacheBucket(opts.caches, name);
        await render();
      }
    });

    render();

    return {
      render: render,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    formatBytes: formatBytes,
    inspectCacheBuckets: inspectCacheBuckets,
    deleteCacheBucket: deleteCacheBucket,
    mount: mount
  };
}));
