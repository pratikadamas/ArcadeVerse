/**
 * Arcade Game Card Random 'Surprise Me' Dice-Roll Filter Widget (#2623)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SurpriseMePicker = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function shuffleFisherYates(arr, rng = Math.random) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function createSurpriseQueue(games, rng = Math.random) {
    let source = Array.isArray(games) ? games.slice() : [];
    let queue = shuffleFisherYates(source, rng);
    let lastId = null;

    function next() {
      if (source.length === 0) return null;
      if (queue.length === 0) {
        queue = shuffleFisherYates(source, rng);
        if (queue.length > 1 && queue[0] && queue[0].id === lastId) {
          const swap = queue[0];
          queue[0] = queue[queue.length - 1];
          queue[queue.length - 1] = swap;
        }
      }
      const picked = queue.shift();
      lastId = picked && picked.id ? picked.id : null;
      return picked;
    }

    function setPool(newGames) {
      source = Array.isArray(newGames) ? newGames.slice() : [];
      queue = shuffleFisherYates(source, rng);
    }

    return { next, setPool };
  }

  function mountSurpriseMePicker(container, opts = {}) {
    if (typeof document === 'undefined' || !container) return null;
    const getFiltered = typeof opts.getFilteredGames === 'function'
      ? opts.getFilteredGames
      : () => (typeof window !== 'undefined' ? window.GAMES_REGISTRY : []) || [];
    const onLaunch = typeof opts.onLaunch === 'function' ? opts.onLaunch : () => {};

    const picker = createSurpriseQueue(getFiltered());
    container.innerHTML = `
      <div class="smp-widget">
        <button type="button" class="smp-btn" data-action="pick">Surprise Me</button>
        <div class="smp-preview smp-hidden" data-el="preview">
          <strong data-el="title"></strong>
          <span data-el="cat"></span>
          <button type="button" class="smp-launch" data-action="launch">Launch</button>
        </div>
      </div>
    `;

    let current = null;
    const previewEl = container.querySelector('[data-el="preview"]');
    container.querySelector('[data-action="pick"]').addEventListener('click', () => {
      picker.setPool(getFiltered());
      current = picker.next();
      if (!current) return;
      container.querySelector('[data-el="title"]').textContent = current.title || current.id;
      container.querySelector('[data-el="cat"]').textContent = current.category || 'Arcade';
      previewEl.classList.remove('smp-hidden');
    });
    container.querySelector('[data-action="launch"]').addEventListener('click', () => {
      if (current) onLaunch(current);
    });
    return { picker };
  }

  return { shuffleFisherYates, createSurpriseQueue, mountSurpriseMePicker };
}));
