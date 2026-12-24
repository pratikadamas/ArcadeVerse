(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTagBooleanPills = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizeTag(tag) {
    return typeof tag === 'string' ? tag.trim().toLowerCase() : '';
  }

  function cycleTagState(stateMap, tag) {
    var key = normalizeTag(tag);
    if (!key) throw new Error('Tag must be a non-empty string.');
    var next = Object.assign({}, stateMap || {});
    var curr = next[key] || 'neutral';
    if (curr === 'neutral') next[key] = 'include';
    else if (curr === 'include') next[key] = 'exclude';
    else delete next[key];
    return next;
  }

  function filterGamesByBooleanTags(games, options) {
    if (!Array.isArray(games)) {
      throw new Error('games must be an array.');
    }
    var opts = options || {};
    var include = (Array.isArray(opts.include) ? opts.include : []).map(normalizeTag).filter(Boolean);
    var exclude = (Array.isArray(opts.exclude) ? opts.exclude : []).map(normalizeTag).filter(Boolean);
    var mode = opts.mode === 'AND' ? 'AND' : 'OR';

    return games.filter(function (g) {
      if (!g || typeof g !== 'object') return false;
      var gameTags = new Set(
        (Array.isArray(g.tags) ? g.tags : []).map(normalizeTag).filter(Boolean)
      );

      for (var e = 0; e < exclude.length; e++) {
        if (gameTags.has(exclude[e])) return false;
      }

      if (include.length === 0) return true;
      if (mode === 'AND') {
        for (var i = 0; i < include.length; i++) {
          if (!gameTags.has(include[i])) return false;
        }
        return true;
      }
      for (var j = 0; j < include.length; j++) {
        if (gameTags.has(include[j])) return true;
      }
      return false;
    });
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var games = Array.isArray(opts.games) ? opts.games : [];
    var tags = Array.isArray(opts.tags) ? opts.tags : ['arcade', 'puzzle', 'physics', 'retro', 'space'];
    var onChange = typeof opts.onChange === 'function' ? opts.onChange : function () {};
    var mode = 'AND';
    var stateMap = {};

    container.innerHTML = '';
    var rootEl = document.createElement('div');
    rootEl.className = 'tbp-root';
    rootEl.innerHTML =
      '<div class="tbp-header">' +
      '  <div class="tbp-title">Tag Boolean Filter</div>' +
      '  <div class="tbp-controls">' +
      '    <button type="button" class="tbp-mode" data-role="mode" aria-pressed="true">Mode: ALL (AND)</button>' +
      '    <button type="button" class="tbp-reset" data-role="reset">Reset</button>' +
      '  </div>' +
      '</div>' +
      '<div class="tbp-pills" role="group" aria-label="Tag include and exclude toggles"></div>';

    container.appendChild(rootEl);

    var modeBtn = rootEl.querySelector('[data-role="mode"]');
    var pillsEl = rootEl.querySelector('.tbp-pills');

    function emit() {
      var include = [];
      var exclude = [];
      Object.keys(stateMap).forEach(function (k) {
        if (stateMap[k] === 'include') include.push(k);
        else if (stateMap[k] === 'exclude') exclude.push(k);
      });
      var filtered = filterGamesByBooleanTags(games, { include: include, exclude: exclude, mode: mode });
      onChange({ include: include, exclude: exclude, mode: mode }, filtered);
    }

    function render() {
      modeBtn.textContent = mode === 'AND' ? 'Mode: ALL (AND)' : 'Mode: ANY (OR)';
      modeBtn.setAttribute('aria-pressed', String(mode === 'AND'));

      pillsEl.innerHTML = tags.map(function (t) {
        var key = normalizeTag(t);
        var st = stateMap[key] || 'neutral';
        var prefix = st === 'include' ? '+' : st === 'exclude' ? '-' : '';
        var pressed = st !== 'neutral';
        return '<button type="button" class="tbp-pill tbp-' + st + '" data-tag="' + key +
          '" aria-pressed="' + String(pressed) + '">' + prefix + t + '</button>';
      }).join('');
    }

    rootEl.addEventListener('click', function (evt) {
      var role = evt.target.getAttribute('data-role');
      if (role === 'mode') {
        mode = mode === 'AND' ? 'OR' : 'AND';
        render();
        emit();
        return;
      }
      if (role === 'reset') {
        stateMap = {};
        render();
        emit();
        return;
      }
      var tag = evt.target.getAttribute('data-tag');
      if (tag) {
        stateMap = cycleTagState(stateMap, tag);
        render();
        emit();
      }
    });

    render();

    return {
      render: render,
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    cycleTagState: cycleTagState,
    filterGamesByBooleanTags: filterGamesByBooleanTags,
    mount: mount
  };
}));
