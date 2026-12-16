/* ============================================================================
 * ArcadeVerse — Modal Pause Veil Overlay with Instant Resume & Control Hints
 * Pure Vanilla JS/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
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
    let previousFocus = null;
    const hints = formatHints(options.hints);
    const onResume = typeof options.onResume === 'function' ? options.onResume : () => {};
    const onPause = typeof options.onPause === 'function' ? options.onPause : () => {};

    let veil = null;
    let resumeBtn = null;

    if (typeof document !== 'undefined' && stageEl) {
      veil = document.createElement('div');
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
      stageEl.style.position = stageEl.style.position || 'relative';
      stageEl.appendChild(veil);
    }

    function pause() {
      if (paused) return false;
      paused = true;
      if (typeof document !== 'undefined') {
        previousFocus = document.activeElement || stageEl;
      }
      if (veil) veil.hidden = false;
      if (resumeBtn && typeof resumeBtn.focus === 'function') resumeBtn.focus();
      onPause();
      return true;
    }

    function resume() {
      if (!paused) return false;
      paused = false;
      if (veil) veil.hidden = true;
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      } else if (stageEl && typeof stageEl.focus === 'function') {
        stageEl.focus();
      }
      onResume();
      return true;
    }

    function toggle() {
      return paused ? resume() : pause();
    }

    function onKeyDown(e) {
      if (e.key === 'Escape' && paused) {
        e.preventDefault();
        resume();
      }
    }

    if (resumeBtn) resumeBtn.addEventListener('click', resume);
    if (typeof document !== 'undefined') document.addEventListener('keydown', onKeyDown);

    return {
      isPaused: () => paused,
      pause,
      resume,
      toggle,
      destroy() {
        if (resumeBtn) resumeBtn.removeEventListener('click', resume);
        if (typeof document !== 'undefined') document.removeEventListener('keydown', onKeyDown);
        if (veil) veil.remove();
      }
    };
  }

  return { formatHints, createPauseVeil };
});
