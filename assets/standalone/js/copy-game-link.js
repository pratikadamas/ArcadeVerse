(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCopyGameLink = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SVG_LINK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>';
  var toastEl = null;
  var toastTimer = null;

  function sanitizeGameId(rawId) {
    if (typeof rawId !== 'string') return '';
    return rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  }

  function buildShareUrl(baseUrl, gameId) {
    var cleanId = sanitizeGameId(gameId);
    if (!cleanId) return null;
    var base = baseUrl || (typeof window !== 'undefined' && window.location ? window.location.href : 'https://arcadeverse.local/');
    var parsed = new URL(base);
    parsed.search = '';
    parsed.hash = '';
    parsed.searchParams.set('game', cleanId);
    return parsed.toString();
  }

  function showToast(message) {
    if (typeof document === 'undefined') return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'cgl-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (toastEl) toastEl.classList.remove('is-visible');
    }, 2400);
  }

  function fallbackCopy(text) {
    if (typeof document === 'undefined') return false;
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyShareLink(gameId, opts) {
    var options = opts || {};
    var url = buildShareUrl(options.baseUrl, gameId);
    if (!url) return Promise.resolve({ ok: false, url: null });

    var nav = options.navigator || (typeof navigator !== 'undefined' ? navigator : null);
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      return nav.clipboard.writeText(url).then(function () {
        showToast('Game link copied to clipboard.');
        return { ok: true, url: url };
      }).catch(function () {
        var ok = fallbackCopy(url);
        if (ok) showToast('Game link copied to clipboard.');
        return { ok: ok, url: url };
      });
    }

    var ok = fallbackCopy(url);
    if (ok) showToast('Game link copied to clipboard.');
    return Promise.resolve({ ok: ok, url: url });
  }

  function createCopyButton(gameId) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cgl-btn';
    btn.setAttribute('aria-label', 'Copy share link for ' + sanitizeGameId(gameId));
    btn.innerHTML = SVG_LINK + '<span>Share</span>';
    btn.addEventListener('click', function (evt) {
      evt.stopPropagation();
      copyShareLink(gameId);
    });
    return btn;
  }

  return {
    sanitizeGameId: sanitizeGameId,
    buildShareUrl: buildShareUrl,
    copyShareLink: copyShareLink,
    createCopyButton: createCopyButton
  };
});

/* Issue #4375: Async Clipboard API Copy Utility */
(function initClipboardHelper_4375() {
  async function copyTextSafe(text) {
    const str = String(text == null ? "" : text);
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(str);
      return { ok: true, method: "clipboard-api" };
    }
    return { ok: false, method: "unavailable" };
  }
  if (typeof globalThis !== "undefined") globalThis.__avCopyTextSafe_4375 = copyTextSafe;
})();
