(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeModalSlimHudToggle = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse_modal_slim_hud';

  function isEditableTarget(target) {
    if (!target) return false;
    var tag = (target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
  }

  function readSlimState(storage) {
    try {
      return storage && storage.getItem(STORAGE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function writeSlimState(storage, enabled) {
    try {
      if (storage) storage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    } catch (_) {
      // ignore storage errors
    }
  }

  function shouldHandleHotkey(event) {
    if (!event || isEditableTarget(event.target)) return false;
    return Boolean(event.altKey) && String(event.key || '').toLowerCase() === 'h';
  }

  function createSlimHudController(modalEl, options) {
    if (!modalEl || typeof document === 'undefined') return null;
    var opts = options || {};
    var storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var slim = readSlimState(storage);

    var toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'av-slim-hud-btn';
    toggleBtn.setAttribute('aria-pressed', slim ? 'true' : 'false');
    toggleBtn.textContent = slim ? 'Expand HUD' : 'Slim HUD';

    var header = modalEl.querySelector(opts.headerSelector || '.modal-header, header');
    if (header) header.appendChild(toggleBtn);
    else modalEl.appendChild(toggleBtn);

    function notifyIframeResize() {
      var iframe = modalEl.querySelector('iframe');
      if (iframe && iframe.contentWindow) {
        try {
          iframe.contentWindow.postMessage({ type: 'arcadeverse:hud-resize', slim: slim }, '*');
        } catch (_) {
          // ignore cross-origin postMessage errors
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('arcadeverse:slim-hud-change', { detail: { slim: slim } }));
      }
    }

    function applyState() {
      modalEl.classList.toggle('av-slim-hud-active', slim);
      toggleBtn.setAttribute('aria-pressed', slim ? 'true' : 'false');
      toggleBtn.textContent = slim ? 'Expand HUD' : 'Slim HUD';
      writeSlimState(storage, slim);
      notifyIframeResize();
    }

    function toggle() {
      slim = !slim;
      applyState();
      return slim;
    }

    toggleBtn.addEventListener('click', toggle);
    document.addEventListener('keydown', function (e) {
      if (shouldHandleHotkey(e)) {
        e.preventDefault();
        toggle();
      }
    });

    applyState();
    return { toggle: toggle, isSlim: function () { return slim; } };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    isEditableTarget: isEditableTarget,
    readSlimState: readSlimState,
    writeSlimState: writeSlimState,
    shouldHandleHotkey: shouldHandleHotkey,
    createSlimHudController: createSlimHudController
  };
}));
