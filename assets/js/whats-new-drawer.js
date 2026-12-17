(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWhatsNewDrawer = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_whats_new_seen_version';

  function hasUnreadMilestone(currentVersion, storage) {
    try {
      var seen = storage ? storage.getItem(STORAGE_KEY) : null;
      return String(seen || '') !== String(currentVersion || '');
    } catch (_) {
      return true;
    }
  }

  function markMilestoneSeen(currentVersion, storage) {
    try {
      if (storage) storage.setItem(STORAGE_KEY, String(currentVersion || ''));
    } catch (_) {
      // ignore
    }
  }

  function mountWhatsNewTrigger(triggerEl, currentVersion, highlights, options) {
    if (!triggerEl || typeof document === 'undefined') return null;
    var opts = options || {};
    var storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);

    var dot = document.createElement('span');
    dot.className = 'av-whats-new-dot';
    dot.hidden = !hasUnreadMilestone(currentVersion, storage);
    triggerEl.appendChild(dot);

    var drawer = document.createElement('div');
    drawer.className = 'av-whats-new-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.hidden = true;
    var listHtml = (highlights || []).map(function (h) { return '<li>' + h + '</li>'; }).join('');
    drawer.innerHTML = '<div class="av-whats-new-card"><h3>What is New (' + currentVersion + ')</h3><ul>' + listHtml + '</ul><button type="button" class="av-whats-new-close">Close</button></div>';
    document.body.appendChild(drawer);

    function close() {
      drawer.hidden = true;
    }

    triggerEl.addEventListener('click', function () {
      drawer.hidden = false;
      dot.hidden = true;
      markMilestoneSeen(currentVersion, storage);
    });
    drawer.querySelector('.av-whats-new-close').addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

    return { close: close };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    hasUnreadMilestone: hasUnreadMilestone,
    markMilestoneSeen: markMilestoneSeen,
    mountWhatsNewTrigger: mountWhatsNewTrigger
  };
}));
