(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePauseBannerVeil = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function formatHints(hints) {
    if (!Array.isArray(hints) || hints.length === 0) {
      return [
        { key: 'P / Esc', action: 'Pause or Resume' },
        { key: 'Arrows / WASD', action: 'Move' },
        { key: 'Space', action: 'Action' }
      ];
    }
    return hints.map((h) => ({
      key: String(h.key || '').trim() || 'Key',
      action: String(h.action || '').trim() || 'Action'
    }));
  }

  function createPauseVeil(stageEl, options = {}) {
    let paused = false;
    let destroyed = false;
    let previousFocus = null;
    const doc = typeof document !== 'undefined' ? document : null;
    const hints = formatHints(options.hints);
    const shouldResumeOnEscape = typeof options.shouldResumeOnEscape === 'function'
      ? options.shouldResumeOnEscape : () => true;
    const onResume = typeof options.onResume === 'function' ? options.onResume : () => {};
    const onPause = typeof options.onPause === 'function' ? options.onPause : () => {};

    let veil = null;
    let resumeBtn = null;
    let addedTabIndex = false;
    let originalPosition = '';

    if (doc && stageEl) {
      veil = doc.createElement('div');
      veil.className = 'av-pause-veil';
      veil.setAttribute('role', 'dialog');
      veil.setAttribute('aria-modal', 'true');
      veil.setAttribute('aria-label', 'Game Paused');
      veil.hidden = true;

      const card = document.createElement('div');
      card.className = 'av-pause-card';

      const title = document.createElement('h2');
      title.className = 'av-pause-title';
      title.textContent = options.title || 'Game Paused';
      card.appendChild(title);

      const list = document.createElement('ul');
      list.className = 'av-pause-hints';
      for (const h of hints) {
        const li = document.createElement('li');
        const kbd = document.createElement('kbd');
        kbd.className = 'av-pause-kbd';
        kbd.textContent = h.key;
        const span = document.createElement('span');
        span.textContent = h.action;
        li.appendChild(kbd);
        li.appendChild(span);
        list.appendChild(li);
      }
      card.appendChild(list);

      resumeBtn = document.createElement('button');
      resumeBtn.type = 'button';
      resumeBtn.className = 'av-pause-resume-btn';
      resumeBtn.textContent = 'Resume Game';
      card.appendChild(resumeBtn);

      veil.appendChild(card);
      originalPosition = stageEl.style.position;
      if (!stageEl.style.position) stageEl.style.position = 'relative';
      if (stageEl.tabIndex < 0 && !stageEl.hasAttribute('tabindex')) {
        stageEl.setAttribute('tabindex', '-1');
        addedTabIndex = true;
      }
      stageEl.appendChild(veil);
    }

    function pause() {
      if (paused || destroyed) return false;
      paused = true;
      if (doc) {
        previousFocus = doc.activeElement || stageEl;
        doc.addEventListener('keydown', onKeyDown);
      }
      if (veil) veil.hidden = false;
      if (resumeBtn && typeof resumeBtn.focus === 'function') resumeBtn.focus();
      onPause();
      return true;
    }

    function resume() {
      if (!paused || destroyed) return false;
      paused = false;
      if (veil) veil.hidden = true;
      if (doc) doc.removeEventListener('keydown', onKeyDown);
      if (stageEl && typeof stageEl.focus === 'function') stageEl.focus();
      else if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
      onResume();
      return true;
    }

    function toggle() {
      return paused ? resume() : pause();
    }

    function onKeyDown(e) {
      if (!paused || destroyed) return;
      if (e.key === 'Escape') {
        if (e.shiftKey || !shouldResumeOnEscape(e)) return;
        e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        resume();
      } else if (e.key === 'Tab' && resumeBtn) {
        e.preventDefault();
        resumeBtn.focus();
      }
    }

    if (resumeBtn) resumeBtn.addEventListener('click', resume);

    return {
      isPaused: () => paused,
      pause,
      resume,
      toggle,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        paused = false;
        if (resumeBtn) resumeBtn.removeEventListener('click', resume);
        if (doc) doc.removeEventListener('keydown', onKeyDown);
        if (veil) veil.remove();
        if (stageEl) {
          if (addedTabIndex) stageEl.removeAttribute('tabindex');
          if (!originalPosition && stageEl.style.position === 'relative') stageEl.style.position = '';
        }
      }
    };
  }

  return { formatHints, createPauseVeil };
});

/* Issue #4529: Add Pause Veil Dimming & Live Sound Captions Polish */
(function initUxGuard_4529() {
  if (typeof globalThis !== "undefined") {
    globalThis.__avUxGuard_4529 = {
      issue: 4529,
      ready: true,
      supportsReducedMotion: function () {
        return typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
          : false;
      },
    };
  }
})();
