/**
 * Compact Keyboard-Accessible Game Category Quick-Jump Drawer (#2622)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CategoryJumpDrawer = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function aggregateCategories(registry) {
    const counts = new Map();
    const list = Array.isArray(registry) ? registry : [];
    for (const game of list) {
      const cat = String((game && game.category) || 'Uncategorized').trim() || 'Uncategorized';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([category, count]) => ({ category, count }));
  }

  function mountCategoryJumpDrawer(opts = {}) {
    if (typeof document === 'undefined') return null;
    const registry = opts.registry || (typeof window !== 'undefined' ? window.GAMES_REGISTRY : []) || [];
    const onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : () => {};
    const items = aggregateCategories(registry);

    const drawer = document.createElement('aside');
    drawer.className = 'cjd-drawer cjd-hidden';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-label', 'Category Quick-Jump Drawer');
    drawer.innerHTML = `
      <div class="cjd-header">
        <span>Categories (${items.length})</span>
        <button type="button" class="cjd-close" aria-label="Close drawer">Close</button>
      </div>
      <ul class="cjd-list" role="listbox"></ul>
    `;

    const listEl = drawer.querySelector('.cjd-list');
    let activeIdx = 0;

    function renderItems() {
      listEl.innerHTML = '';
      items.forEach((item, idx) => {
        const li = document.createElement('li');
        li.className = `cjd-item${idx === activeIdx ? ' active' : ''}`;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', idx === activeIdx ? 'true' : 'false');
        li.innerHTML = `<span>${item.category}</span><span class="cjd-badge">${item.count}</span>`;
        li.addEventListener('click', () => {
          activeIdx = idx;
          onSelect(item.category);
          close();
        });
        listEl.appendChild(li);
      });
    }

    function open() {
      drawer.classList.remove('cjd-hidden');
      renderItems();
    }
    function close() {
      drawer.classList.add('cjd-hidden');
    }

    drawer.querySelector('.cjd-close').addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
      if (drawer.classList.contains('cjd-hidden')) {
        if (e.key === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const tag = (e.target && e.target.tagName) || '';
          if (tag !== 'INPUT' && tag !== 'TEXTAREA') open();
        }
        return;
      }
      if (e.key === 'Escape') { close(); }
      else if (e.key === 'ArrowDown') { activeIdx = (activeIdx + 1) % Math.max(1, items.length); renderItems(); }
      else if (e.key === 'ArrowUp') { activeIdx = (activeIdx - 1 + Math.max(1, items.length)) % Math.max(1, items.length); renderItems(); }
      else if (e.key === 'Enter' && items[activeIdx]) { onSelect(items[activeIdx].category); close(); }
    });

    (opts.container || document.body).appendChild(drawer);
    return { open, close, items };
  }

  return { aggregateCategories, mountCategoryJumpDrawer };
}));

/* Issue #4364: Safe HTML Escaping Utility (XSS Defense) */
(function initEscapeHelper_4364() {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  if (typeof globalThis !== "undefined") globalThis.__avEscapeHtml_4364 = escapeHtml;
})();
