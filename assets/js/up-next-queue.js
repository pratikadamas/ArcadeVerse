/**
 * Persistent 'Play Queue / Up Next' 5-Game Session Playlist Strip (#2627)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.UpNextQueue = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const STORAGE_KEY = 'arcadeverse_up_next_queue';
  const MAX_SLOTS = 5;

  function createUpNextQueue(opts = {}) {
    const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    let items = [];

    function load() {
      if (!storage) return items;
      try {
        const raw = storage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) items = parsed.slice(0, MAX_SLOTS);
      } catch (_) {}
      return items;
    }

    function save() {
      if (!storage) return;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(items));
      } catch (_) {}
    }

    function add(game) {
      if (!game || !game.id) return false;
      if (items.some((x) => x.id === game.id)) return false;
      if (items.length >= MAX_SLOTS) return false;
      items.push({ id: game.id, title: game.title || game.id });
      save();
      return true;
    }

    function remove(id) {
      items = items.filter((x) => x.id !== id);
      save();
    }

    function popNext() {
      if (items.length === 0) return null;
      const next = items.shift();
      save();
      return next;
    }

    function list() {
      return items.slice();
    }

    load();
    return { add, remove, popNext, list, MAX_SLOTS };
  }

  function mountUpNextStrip(container, opts = {}) {
    if (typeof document === 'undefined' || !container) return null;
    const queue = createUpNextQueue(opts);
    const onPlay = typeof opts.onPlay === 'function' ? opts.onPlay : () => {};

    function render() {
      const items = queue.list();
      container.innerHTML = `
        <div class="unq-strip">
          <span class="unq-label">Up Next (${items.length}/5)</span>
          <div class="unq-slots">${items.length === 0 ? '<span class="unq-empty">Queue is empty</span>' : ''}</div>
          <button type="button" class="unq-play" ${items.length === 0 ? 'disabled' : ''}>Play Next</button>
        </div>
      `;
      const slotsEl = container.querySelector('.unq-slots');
      items.forEach((it) => {
        const chip = document.createElement('span');
        chip.className = 'unq-chip';
        chip.innerHTML = `${it.title} <button type="button" aria-label="Remove">x</button>`;
        chip.querySelector('button').addEventListener('click', () => {
          queue.remove(it.id);
          render();
        });
        slotsEl.appendChild(chip);
      });
      container.querySelector('.unq-play').addEventListener('click', () => {
        const next = queue.popNext();
        if (next) {
          render();
          onPlay(next);
        }
      });
    }

    render();
    return { queue, render };
  }

  return { createUpNextQueue, mountUpNextStrip };
}));
