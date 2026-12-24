(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeActiveFilterTrail = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function buildFilterPills(state) {
    if (!state || typeof state !== 'object') {
      throw new Error('Filter state must be an object.');
    }

    var pills = [];
    if (state.category && String(state.category).trim() && String(state.category).toLowerCase() !== 'all') {
      var cat = String(state.category).trim();
      pills.push({ key: 'category', value: cat, label: 'Category: ' + cat, ariaLabel: 'Remove category ' + cat });
    }
    if (state.search && String(state.search).trim()) {
      var q = String(state.search).trim();
      pills.push({ key: 'search', value: q, label: 'Search: ' + q, ariaLabel: 'Remove search ' + q });
    }
    if (state.difficulty && String(state.difficulty).trim()) {
      var diff = String(state.difficulty).trim();
      pills.push({ key: 'difficulty', value: diff, label: 'Difficulty: ' + diff, ariaLabel: 'Remove difficulty ' + diff });
    }
    if (state.unplayed === true) {
      pills.push({ key: 'unplayed', value: 'true', label: 'Unplayed Only', ariaLabel: 'Remove unplayed filter' });
    }
    if (Array.isArray(state.tags)) {
      var seen = new Set();
      for (var i = 0; i < state.tags.length; i++) {
        var t = String(state.tags[i]).trim();
        var lower = t.toLowerCase();
        if (t && !seen.has(lower)) {
          seen.add(lower);
          pills.push({ key: 'tag', value: t, label: 'Tag: ' + t, ariaLabel: 'Remove tag ' + t });
        }
      }
    }
    return pills;
  }

  function dismissPill(state, key, value) {
    var next = {
      category: state.category || '',
      search: state.search || '',
      difficulty: state.difficulty || '',
      unplayed: Boolean(state.unplayed),
      tags: Array.isArray(state.tags) ? state.tags.slice() : []
    };

    if (key === 'category') next.category = '';
    else if (key === 'search') next.search = '';
    else if (key === 'difficulty') next.difficulty = '';
    else if (key === 'unplayed') next.unplayed = false;
    else if (key === 'tag') {
      var target = String(value).toLowerCase();
      next.tags = next.tags.filter(function (t) { return String(t).trim().toLowerCase() !== target; });
    }
    return next;
  }

  function clearAllFilters() {
    return {
      category: '',
      search: '',
      difficulty: '',
      unplayed: false,
      tags: []
    };
  }

  function computeNextFocusIndex(currentIndex, key, totalItems) {
    if (totalItems <= 0) return -1;
    if (key === 'ArrowRight') return (currentIndex + 1) % totalItems;
    if (key === 'ArrowLeft') return (currentIndex - 1 + totalItems) % totalItems;
    if (key === 'Home') return 0;
    if (key === 'End') return totalItems - 1;
    return Math.max(0, Math.min(totalItems - 1, currentIndex));
  }

  function recoverFocusIndex(removedIndex, newTotal) {
    if (newTotal <= 0) return -1;
    return Math.min(removedIndex, newTotal - 1);
  }

  function mount(container, options) {
    if (typeof document === 'undefined' || !container) {
      return null;
    }

    var opts = options || {};
    var state = opts.state ? Object.assign({}, opts.state) : clearAllFilters();
    var onChange = typeof opts.onChange === 'function' ? opts.onChange : function () {};
    var activeFocusIdx = 0;

    container.innerHTML = '';
    var nav = document.createElement('nav');
    nav.className = 'aft-bar';
    nav.setAttribute('aria-label', 'Active filters');
    container.appendChild(nav);

    function render(shouldFocus) {
      var pills = buildFilterPills(state);
      if (pills.length === 0) {
        nav.innerHTML = '<span class="aft-empty">All Games</span>';
        return;
      }

      if (activeFocusIdx >= pills.length) {
        activeFocusIdx = pills.length - 1;
      }

      nav.innerHTML =
        pills.map(function (p, idx) {
          var tabIdx = idx === activeFocusIdx ? '0' : '-1';
          return '<button type="button" class="aft-pill" data-idx="' + idx + '" data-key="' + p.key +
            '" data-val="' + p.value + '" tabindex="' + tabIdx + '" aria-label="' + p.ariaLabel + '">' +
            '<span>' + p.label + '</span><span class="aft-x" aria-hidden="true">x</span></button>';
        }).join('') +
        '<button type="button" class="aft-clear" data-role="clear">Clear All</button>';

      if (shouldFocus) {
        var target = nav.querySelector('.aft-pill[data-idx="' + activeFocusIdx + '"]');
        if (target) target.focus();
      }
    }

    nav.addEventListener('click', function (evt) {
      var btn = evt.target.closest('button');
      if (!btn) return;
      if (btn.getAttribute('data-role') === 'clear') {
        state = clearAllFilters();
        activeFocusIdx = 0;
        onChange(state);
        render(false);
        return;
      }
      var idx = parseInt(btn.getAttribute('data-idx'), 10);
      var key = btn.getAttribute('data-key');
      var val = btn.getAttribute('data-val');
      state = dismissPill(state, key, val);
      var nextPills = buildFilterPills(state);
      activeFocusIdx = recoverFocusIndex(idx, nextPills.length);
      onChange(state);
      render(nextPills.length > 0);
    });

    nav.addEventListener('keydown', function (evt) {
      var btn = evt.target.closest('.aft-pill');
      if (!btn) return;
      var pills = nav.querySelectorAll('.aft-pill');
      if (evt.key === 'ArrowRight' || evt.key === 'ArrowLeft' || evt.key === 'Home' || evt.key === 'End') {
        evt.preventDefault();
        var curr = parseInt(btn.getAttribute('data-idx'), 10);
        activeFocusIdx = computeNextFocusIndex(curr, evt.key, pills.length);
        render(true);
      }
    });

    render(false);

    return {
      setState: function (nextState) {
        state = Object.assign({}, nextState);
        render(false);
      },
      destroy: function () {
        container.innerHTML = '';
      }
    };
  }

  return {
    buildFilterPills: buildFilterPills,
    dismissPill: dismissPill,
    clearAllFilters: clearAllFilters,
    computeNextFocusIndex: computeNextFocusIndex,
    recoverFocusIndex: recoverFocusIndex,
    mount: mount
  };
}));
