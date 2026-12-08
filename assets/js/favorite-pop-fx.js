/**
 * Game Card Favorite Heart Pop Micro-Animation (Reduced-Motion Safe) (#2725)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FavoritePopFx = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const STORAGE_KEY = 'arcadeverse_favorites';

  function shouldAnimate(matchMediaFn) {
    if (typeof matchMediaFn !== 'function') return true;
    try {
      return !matchMediaFn('(prefers-reduced-motion: reduce)').matches;
    } catch (_) {
      return true;
    }
  }

  function createFavoritesStore(opts = {}) {
    const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    let favs = new Set();

    function load() {
      if (!storage) return favs;
      try {
        const raw = storage.getItem(STORAGE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        if (Array.isArray(arr)) favs = new Set(arr);
      } catch (_) {}
      return favs;
    }

    function save() {
      if (!storage) return;
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(Array.from(favs)));
      } catch (_) {}
    }

    function toggle(id) {
      if (!id) return false;
      const added = !favs.has(id);
      if (added) favs.add(id);
      else favs.delete(id);
      save();
      return added;
    }

    function count() {
      return favs.size;
    }

    load();
    return { toggle, count, has: (id) => favs.has(id) };
  }

  function mountFavoriteButton(btn, gameId, opts = {}) {
    if (typeof document === 'undefined' || !btn) return null;
    const store = opts.store || createFavoritesStore(opts);
    btn.classList.toggle('is-favorited', store.has(gameId));

    btn.addEventListener('click', () => {
      const added = store.toggle(gameId);
      btn.classList.toggle('is-favorited', added);
      btn.setAttribute('aria-pressed', added ? 'true' : 'false');
      if (added && shouldAnimate(window.matchMedia)) {
        btn.classList.remove('fpf-pop');
        void btn.offsetWidth;
        btn.classList.add('fpf-pop');
      }
    });
    return { store };
  }

  return { shouldAnimate, createFavoritesStore, mountFavoriteButton };
}));
