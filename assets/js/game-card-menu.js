/* ============================================================================
 * ArcadeVerse — Compact Game Card Overflow Action Menu
 * Pure Vanilla JS/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGameCardMenu = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function sanitizeId(raw) {
    return String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  }

  function createMenuController() {
    let openId = null;

    return {
      getOpenId: () => openId,
      open(id) {
        const clean = sanitizeId(id);
        openId = clean || null;
        return openId;
      },
      close() {
        openId = null;
      },
      toggle(id) {
        const clean = sanitizeId(id);
        if (!clean) return null;
        openId = openId === clean ? null : clean;
        return openId;
      }
    };
  }

  function attach(rootEl, options = {}) {
    if (!rootEl) throw new Error('ArcadeGameCardMenu: root element required');
    const ctrl = createMenuController();
    const onCopy = typeof options.onCopy === 'function' ? options.onCopy : () => {};
    const onFullscreen = typeof options.onFullscreen === 'function' ? options.onFullscreen : () => {};

    function syncDom() {
      const active = ctrl.getOpenId();
      rootEl.querySelectorAll('[data-card-menu-id]').forEach((wrap) => {
        const id = sanitizeId(wrap.dataset.cardMenuId);
        const btn = wrap.querySelector('.av-card-menu-trigger');
        const pop = wrap.querySelector('.av-card-menu-popover');
        const isOpen = active === id;
        if (btn) btn.setAttribute('aria-expanded', String(isOpen));
        if (pop) pop.hidden = !isOpen;
      });
    }

    function onClick(e) {
      const trigger = e.target.closest('.av-card-menu-trigger');
      if (trigger) {
        const wrap = trigger.closest('[data-card-menu-id]');
        if (wrap) ctrl.toggle(wrap.dataset.cardMenuId);
        syncDom();
        return;
      }
      const actionBtn = e.target.closest('[data-card-action]');
      if (actionBtn) {
        const wrap = actionBtn.closest('[data-card-menu-id]');
        const id = wrap ? sanitizeId(wrap.dataset.cardMenuId) : '';
        if (actionBtn.dataset.cardAction === 'copy') onCopy(id);
        else if (actionBtn.dataset.cardAction === 'fullscreen') onFullscreen(id);
        ctrl.close();
        syncDom();
        return;
      }
      if (ctrl.getOpenId()) {
        ctrl.close();
        syncDom();
      }
    }

    function onKeyDown(e) {
      if (e.key === 'Escape' && ctrl.getOpenId()) {
        ctrl.close();
        syncDom();
      }
    }

    rootEl.addEventListener('click', onClick);
    if (typeof document !== 'undefined') document.addEventListener('keydown', onKeyDown);

    return {
      ctrl,
      destroy() {
        rootEl.removeEventListener('click', onClick);
        if (typeof document !== 'undefined') document.removeEventListener('keydown', onKeyDown);
      }
    };
  }

  return { sanitizeId, createMenuController, attach };
});
