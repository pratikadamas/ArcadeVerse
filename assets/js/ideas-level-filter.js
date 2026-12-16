/* ============================================================================
 * ArcadeVerse — Interactive Ideas Page Level & Difficulty Filter Strip
 * Pure Vanilla JS/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeIdeasLevelFilter = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function filterIdeas(ideas, criteria = {}) {
    if (!Array.isArray(ideas)) return [];
    const cat = String(criteria.category || 'all').trim().toLowerCase();
    const level = String(criteria.level || 'all').trim().toLowerCase();
    const query = String(criteria.query || '').trim().toLowerCase();

    return ideas.filter((item) => {
      const itemCat = String(item.category || '').trim().toLowerCase();
      const itemLevel = String(item.level || '').trim().toLowerCase();
      const text = `${item.title || ''} ${item.description || ''}`.toLowerCase();

      if (cat !== 'all' && itemCat !== cat) return false;
      if (level !== 'all' && itemLevel !== level) return false;
      if (query && !text.includes(query)) return false;
      return true;
    });
  }

  function mount(toolbarEl, cardsContainer) {
    if (!toolbarEl || !cardsContainer) throw new Error('ArcadeIdeasLevelFilter: elements required');
    toolbarEl.classList.add('av-ideas-filter-strip');
    toolbarEl.innerHTML = `
      <select class="av-ideas-select" data-filter="level" aria-label="Filter by NSoC Level">
        <option value="all">All Levels</option>
        <option value="level 1">Level 1</option>
        <option value="level 2">Level 2</option>
        <option value="level 3">Level 3</option>
      </select>
      <input type="search" class="av-ideas-search" placeholder="Search ideas..." aria-label="Search ideas" />
      <span class="av-ideas-count"></span>
    `;

    const levelSel = toolbarEl.querySelector('[data-filter="level"]');
    const searchInput = toolbarEl.querySelector('.av-ideas-search');
    const countEl = toolbarEl.querySelector('.av-ideas-count');
    const cards = Array.from(cardsContainer.querySelectorAll('[data-idea-card]'));

    function apply() {
      const items = cards.map((el, idx) => ({
        idx,
        category: el.dataset.category || '',
        level: el.dataset.level || '',
        title: el.dataset.title || el.textContent || '',
        description: el.dataset.description || ''
      }));
      const matched = new Set(filterIdeas(items, {
        level: levelSel.value,
        query: searchInput.value
      }).map((m) => m.idx));

      cards.forEach((el, idx) => {
        el.hidden = !matched.has(idx);
      });
      countEl.textContent = `${matched.size} / ${cards.length} ideas`;
    }

    levelSel.addEventListener('change', apply);
    searchInput.addEventListener('input', apply);
    apply();

    return {
      apply,
      destroy() {
        levelSel.removeEventListener('change', apply);
        searchInput.removeEventListener('input', apply);
        toolbarEl.innerHTML = '';
      }
    };
  }

  return { filterIdeas, mount };
});
