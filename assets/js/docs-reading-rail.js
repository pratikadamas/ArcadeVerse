/* ============================================================================
 * ArcadeVerse — Interactive Section Progress Mini-Rail Indicator
 * Pure Vanilla JS/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeDocsReadingRail = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function computeScrollProgress(scrollTop, scrollHeight, clientHeight) {
    const maxScroll = Math.max(0, (Number(scrollHeight) || 0) - (Number(clientHeight) || 0));
    if (maxScroll <= 0) return 0;
    const raw = (Number(scrollTop) || 0) / maxScroll;
    return Math.max(0, Math.min(1, raw));
  }

  function findActiveHeadingIndex(headings, scrollTop, offset = 80) {
    if (!Array.isArray(headings) || headings.length === 0) return -1;
    const target = (Number(scrollTop) || 0) + offset;
    let active = 0;
    for (let i = 0; i < headings.length; i++) {
      if ((Number(headings[i].top) || 0) <= target) active = i;
      else break;
    }
    return active;
  }

  function mount(containerEl, docEl) {
    if (!containerEl || !docEl) throw new Error('ArcadeDocsReadingRail: container and doc required');
    const headings = Array.from(docEl.querySelectorAll('h2, h3'));
    if (headings.length === 0) return { destroy() {} };

    containerEl.classList.add('av-docs-rail');
    const list = document.createElement('ul');
    list.className = 'av-docs-rail-list';
    const items = headings.map((h, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'av-docs-rail-btn';
      btn.textContent = h.textContent.trim();
      btn.addEventListener('click', () => {
        if (typeof h.scrollIntoView === 'function') h.scrollIntoView({ behavior: 'smooth' });
      });
      li.appendChild(btn);
      list.appendChild(li);
      return { el: h, btn, idx };
    });
    containerEl.appendChild(list);

    function onScroll() {
      const top = typeof window !== 'undefined' ? window.scrollY : 0;
      const mapped = items.map((it) => ({ top: it.el.offsetTop || 0 }));
      const activeIdx = findActiveHeadingIndex(mapped, top, 80);
      items.forEach((it, i) => it.btn.classList.toggle('is-active', i === activeIdx));
    }

    if (typeof window !== 'undefined') window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return {
      destroy() {
        if (typeof window !== 'undefined') window.removeEventListener('scroll', onScroll);
        containerEl.innerHTML = '';
        containerEl.classList.remove('av-docs-rail');
      }
    };
  }

  return { computeScrollProgress, findActiveHeadingIndex, mount };
});
