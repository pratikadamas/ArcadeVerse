(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeInputModeFacet = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VALID_MODES = ['keyboard', 'mouse', 'touch'];

  function extractControlModes(game) {
    if (!game) return [];
    var modes = new Set();
    var sources = [];
    if (Array.isArray(game.controls)) sources = sources.concat(game.controls);
    if (Array.isArray(game.tags)) sources = sources.concat(game.tags);
    if (typeof game.controls === 'string') sources.push(game.controls);

    for (var i = 0; i < sources.length; i++) {
      var norm = String(sources[i]).trim().toLowerCase();
      if (VALID_MODES.indexOf(norm) !== -1) {
        modes.add(norm);
      }
    }

    if (modes.size === 0) {
      var text = ((game.description || '') + ' ' + (game.category || '')).toLowerCase();
      if (text.indexOf('mouse') !== -1 || text.indexOf('click') !== -1 || text.indexOf('drag') !== -1) {
        modes.add('mouse');
      }
      if (text.indexOf('touch') !== -1 || text.indexOf('tap') !== -1 || text.indexOf('swipe') !== -1) {
        modes.add('touch');
      }
      if (modes.size === 0 || text.indexOf('keyboard') !== -1 || text.indexOf('arrow') !== -1) {
        modes.add('keyboard');
      }
    }

    return Array.from(modes);
  }

  function filterByFacets(games, opts) {
    if (!Array.isArray(games)) return [];
    var options = opts || {};
    var reqModes = Array.isArray(options.modes)
      ? options.modes.map(function (m) { return String(m).trim().toLowerCase(); }).filter(function (m) { return VALID_MODES.indexOf(m) !== -1; })
      : [];
    var q = typeof options.query === 'string' ? options.query.trim().toLowerCase() : '';

    return games.filter(function (game) {
      if (!game) return false;
      var gameModes = extractControlModes(game);
      for (var i = 0; i < reqModes.length; i++) {
        if (gameModes.indexOf(reqModes[i]) === -1) return false;
      }
      if (q) {
        var hay = ((game.title || '') + ' ' + (game.author || '') + ' ' + (game.category || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderFacetBar(container, games, onFilter) {
    if (!container) return null;
    var selected = new Set();

    var bar = document.createElement('div');
    bar.className = 'imf-bar';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Filter by control scheme');

    function emit() {
      var list = filterByFacets(games, { modes: Array.from(selected) });
      if (typeof onFilter === 'function') onFilter(list, Array.from(selected));
    }

    VALID_MODES.forEach(function (mode) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'imf-chip';
      btn.textContent = mode.charAt(0).toUpperCase() + mode.slice(1);
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', function () {
        if (selected.has(mode)) selected.delete(mode);
        else selected.add(mode);
        var active = selected.has(mode);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        emit();
      });
      bar.appendChild(btn);
    });

    container.innerHTML = '';
    container.appendChild(bar);
    return { getSelected: function () { return Array.from(selected); } };
  }

  return {
    VALID_MODES: VALID_MODES,
    extractControlModes: extractControlModes,
    filterByFacets: filterByFacets,
    renderFacetBar: renderFacetBar
  };
});
