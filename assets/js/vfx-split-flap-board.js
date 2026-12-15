/* ============================================================================
 * ArcadeVerse — Mechanical Split-Flap Solari Scoreboard Flip Counter Animator
 * Pure Vanilla JS/CSS3, zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VfxSplitFlapBoard = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const DEFAULT_DRUM = ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function stepDrumIndex(currentIdx, targetIdx, drumLen = DEFAULT_DRUM.length) {
    if (currentIdx === targetIdx) return currentIdx;
    return (currentIdx + 1) % drumLen;
  }

  function computeFlipSteps(fromChar, toChar, drum = DEFAULT_DRUM) {
    const start = Math.max(0, drum.indexOf(String(fromChar).toUpperCase()));
    const end = Math.max(0, drum.indexOf(String(toChar).toUpperCase()));
    return (end - start + drum.length) % drum.length;
  }

  function prefersReducedMotion() {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function attach(container, options = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('VfxSplitFlapBoard: container not found');

    const digits = options.digits || 6;
    const drum = options.drum || DEFAULT_DRUM;
    el.classList.add('av-splitflap-board');
    el.innerHTML = '';

    const cells = [];
    for (let i = 0; i < digits; i++) {
      const cell = document.createElement('span');
      cell.className = 'av-splitflap-cell';
      cell.textContent = '0';
      el.appendChild(cell);
      cells.push({ el: cell, idx: drum.indexOf('0'), targetIdx: drum.indexOf('0') });
    }

    let timerId = 0;

    function setValue(value) {
      clearInterval(timerId);
      const str = String(value).toUpperCase().padStart(digits, '0').slice(-digits);

      if (prefersReducedMotion()) {
        for (let i = 0; i < digits; i++) {
          const ch = str[i];
          cells[i].idx = Math.max(0, drum.indexOf(ch));
          cells[i].targetIdx = cells[i].idx;
          cells[i].el.textContent = ch;
        }
        return;
      }

      for (let i = 0; i < digits; i++) {
        const tIdx = drum.indexOf(str[i]);
        cells[i].targetIdx = tIdx >= 0 ? tIdx : 0;
      }

      timerId = setInterval(() => {
        let moving = false;
        for (const c of cells) {
          if (c.idx !== c.targetIdx) {
            moving = true;
            c.idx = stepDrumIndex(c.idx, c.targetIdx, drum.length);
            c.el.textContent = drum[c.idx];
            c.el.classList.add('is-flipping');
          } else {
            c.el.classList.remove('is-flipping');
          }
        }
        if (!moving) clearInterval(timerId);
      }, options.stepMs || 38);
    }

    return {
      setValue,
      destroy() {
        clearInterval(timerId);
        el.classList.remove('av-splitflap-board');
        el.innerHTML = '';
      }
    };
  }

  return { DEFAULT_DRUM, stepDrumIndex, computeFlipSteps, attach };
});
