(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMiniResumeDock = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_mini_resume_session';

  function shouldShowDock(scrollY, heroHeight, hasSession) {
    if (!Number.isFinite(scrollY) || scrollY < 0) {
      throw new Error('scrollY must be a non-negative finite number.');
    }
    if (!Number.isFinite(heroHeight) || heroHeight < 0) {
      throw new Error('heroHeight must be a non-negative finite number.');
    }
    return Boolean(hasSession) && scrollY >= heroHeight;
  }

  function computeSafeBottomOffset(options) {
    var opts = options || {};
    var base = typeof opts.baseOffset === 'number' && opts.baseOffset >= 0 ? opts.baseOffset : 16;
    var mobileDockHeight = opts.mobileDockVisible ? (opts.mobileDockHeight || 64) : 0;
    var backToTopHeight = opts.backToTopVisible ? (opts.backToTopHeight || 48) : 0;
    return base + mobileDockHeight + backToTopHeight;
  }

  function getSafeStorage(customStorage) {
    if (customStorage) return customStorage;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function saveSession(session, customStorage) {
    if (!session || typeof session !== 'object' || !session.id) {
      throw new Error('Session must be an object with a non-empty id.');
    }
    var payload = {
      id: String(session.id),
      title: String(session.title || session.id),
      status: session.status === 'paused' ? 'paused' : 'active',
      updatedAt: typeof session.updatedAt === 'number' ? session.updatedAt : Date.now()
    };
    var store = getSafeStorage(customStorage);
    if (store) {
      try {
        store.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (_) {}
    }
    return payload;
  }

  function loadSession(customStorage) {
    var store = getSafeStorage(customStorage);
    if (!store) return null;
    try {
      var raw = store.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && parsed.id ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function clearSession(customStorage) {
    var store = getSafeStorage(customStorage);
    if (store) {
      try {
        store.removeItem(STORAGE_KEY);
      } catch (_) {}
    }
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var heroHeight = typeof opts.heroHeight === 'number' ? opts.heroHeight : 320;
    var onResume = typeof opts.onResume === 'function' ? opts.onResume : function () {};
    var session = opts.session || loadSession();

    container.innerHTML = '';
    var dock = document.createElement('aside');
    dock.className = 'mrd-pill';
    dock.setAttribute('role', 'region');
    dock.setAttribute('aria-label', 'Resume recent game');
    dock.innerHTML =
      '<div class="mrd-info">' +
      '  <span class="mrd-status"></span>' +
      '  <span class="mrd-title"></span>' +
      '</div>' +
      '<div class="mrd-actions">' +
      '  <button type="button" class="mrd-btn mrd-resume" data-role="resume">Resume</button>' +
      '  <button type="button" class="mrd-btn mrd-dismiss" data-role="dismiss" aria-label="Dismiss resume dock">Dismiss</button>' +
      '</div>';

    container.appendChild(dock);

    var statusEl = dock.querySelector('.mrd-status');
    var titleEl = dock.querySelector('.mrd-title');

    function update() {
      var scrollY = typeof window !== 'undefined' ? (window.scrollY || 0) : 0;
      var visible = shouldShowDock(scrollY, heroHeight, Boolean(session));
      dock.hidden = !visible;
      if (!visible || !session) return;

      statusEl.textContent = session.status === 'paused' ? 'PAUSED' : 'NOW PLAYING';
      titleEl.textContent = session.title;

      var mobileDock = document.getElementById('mobile-dock');
      var backToTop = document.getElementById('back-to-top-btn');
      var offset = computeSafeBottomOffset({
        mobileDockVisible: Boolean(mobileDock && mobileDock.offsetHeight > 0),
        backToTopVisible: Boolean(backToTop && backToTop.offsetHeight > 0)
      });
      dock.style.bottom = offset + 'px';
    }

    dock.addEventListener('click', function (evt) {
      var role = evt.target.getAttribute('data-role');
      if (role === 'resume' && session) {
        onResume(session);
      } else if (role === 'dismiss') {
        session = null;
        clearSession();
        update();
      }
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('scroll', update, { passive: true });
    }

    update();

    return {
      update: update,
      setSession: function (nextSession) {
        session = nextSession ? saveSession(nextSession) : null;
        update();
      },
      destroy: function () {
        if (typeof window !== 'undefined') {
          window.removeEventListener('scroll', update);
        }
        container.innerHTML = '';
      }
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    shouldShowDock: shouldShowDock,
    computeSafeBottomOffset: computeSafeBottomOffset,
    saveSession: saveSession,
    loadSession: loadSession,
    clearSession: clearSession,
    mount: mount
  };
}));
