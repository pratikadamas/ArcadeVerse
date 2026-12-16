(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeOfflineStatusBanner = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SVG_OFFLINE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"></line><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path><path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg>';
  var SVG_ONLINE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"></path><path d="M1.42 9a16 16 0 0 1 21.16 0"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg>';

  function createBannerController(opts) {
    var options = opts || {};
    var win = options.window || (typeof window !== 'undefined' ? window : null);
    var doc = options.document || (typeof document !== 'undefined' ? document : null);
    var setTimer = options.setTimeout || setTimeout;
    var clearTimer = options.clearTimeout || clearTimeout;
    var autoDismissMs = options.autoDismissMs !== undefined ? options.autoDismissMs : 3500;

    var timerId = null;
    var state = 'idle';
    var visible = false;
    var bannerEl = null;

    function clearPendingTimer() {
      if (timerId !== null) {
        clearTimer(timerId);
        timerId = null;
      }
    }

    function ensureElement() {
      if (!doc || bannerEl) return bannerEl;
      bannerEl = doc.createElement('div');
      bannerEl.className = 'osb-pill';
      bannerEl.setAttribute('role', 'status');
      bannerEl.setAttribute('aria-live', 'polite');
      bannerEl.innerHTML =
        '<span class="osb-icon"></span>' +
        '<span class="osb-text"></span>' +
        '<button type="button" class="osb-dismiss" aria-label="Dismiss network status">Dismiss</button>';
      var btn = bannerEl.querySelector('.osb-dismiss');
      if (btn && btn.addEventListener) {
        btn.addEventListener('click', dismiss);
      }
      if (doc.body && doc.body.appendChild) {
        doc.body.appendChild(bannerEl);
      }
      return bannerEl;
    }

    function render() {
      var el = ensureElement();
      if (!el) return;
      el.classList.toggle('is-visible', visible);
      el.classList.toggle('is-offline', state === 'offline');
      el.classList.toggle('is-online', state === 'online');
      var iconEl = el.querySelector('.osb-icon');
      var textEl = el.querySelector('.osb-text');
      if (iconEl) iconEl.innerHTML = state === 'offline' ? SVG_OFFLINE : SVG_ONLINE;
      if (textEl) {
        textEl.textContent = state === 'offline'
          ? 'Offline mode active. Cached games remain playable.'
          : 'Back online. Connection restored.';
      }
    }

    function setOffline() {
      clearPendingTimer();
      state = 'offline';
      visible = true;
      render();
    }

    function setOnline() {
      clearPendingTimer();
      state = 'online';
      visible = true;
      render();
      timerId = setTimer(function () {
        timerId = null;
        dismiss();
      }, autoDismissMs);
    }

    function dismiss() {
      clearPendingTimer();
      visible = false;
      render();
    }

    function destroy() {
      clearPendingTimer();
      if (win && win.removeEventListener) {
        win.removeEventListener('offline', setOffline);
        win.removeEventListener('online', setOnline);
      }
      if (bannerEl && bannerEl.parentNode) {
        bannerEl.parentNode.removeChild(bannerEl);
      }
      bannerEl = null;
    }

    if (win && win.addEventListener) {
      win.addEventListener('offline', setOffline);
      win.addEventListener('online', setOnline);
    }

    return {
      getState: function () { return { state: state, visible: visible, hasTimer: timerId !== null }; },
      setOffline: setOffline,
      setOnline: setOnline,
      dismiss: dismiss,
      destroy: destroy
    };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    createBannerController();
  }

  return {
    createBannerController: createBannerController
  };
});
