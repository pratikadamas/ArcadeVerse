(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CardBadgeOverflow = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function formatTagOverflow(tags, maxVisible) {
    const list = Array.isArray(tags) ? tags.filter(Boolean) : [];
    const cap = Math.max(1, Number(maxVisible) || 3);
    const visible = list.slice(0, cap);
    const hidden = list.slice(cap);
    return {
      visible,
      hidden,
      overflowCount: hidden.length,
      overflowLabel: hidden.length > 0 ? `+${hidden.length}` : ''
    };
  }

  function renderTagRow(container, tags, maxVisible) {
    if (!container) return;
    const res = formatTagOverflow(tags, maxVisible);
    container.innerHTML = '';
    res.visible.forEach((t) => {
      const span = document.createElement('span');
      span.className = 'av-tag-pill';
      span.textContent = t;
      container.appendChild(span);
    });
    if (res.overflowCount > 0) {
      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'av-tag-overflow';
      badge.textContent = res.overflowLabel;
      badge.title = res.hidden.join(', ');
      badge.setAttribute('aria-label', `More tags: ${res.hidden.join(', ')}`);
      container.appendChild(badge);
    }
  }

  return { formatTagOverflow, renderTagRow };
}));
