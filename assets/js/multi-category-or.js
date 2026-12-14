(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3038 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'multi-category-or';

  function filterCatalogByCategories(games, selectedCategories) {
    var list = Array.isArray(games) ? games : [];
    var sel = Array.isArray(selectedCategories)
      ? selectedCategories.map(function (c) { return String(c).trim().toLowerCase(); }).filter(Boolean)
      : [];
    if (sel.length === 0 || sel.indexOf('all') !== -1) return list.slice();
    return list.filter(function (g) {
      var cat = String((g && g.category) || '').trim().toLowerCase();
      return sel.indexOf(cat) !== -1;
    });
  }

  function createMultiCategoryState(initial) {
    var selected = new Set((initial || []).map(function (c) { return String(c).trim().toLowerCase(); }).filter(Boolean));
    return {
      toggle: function (category) {
        var norm = String(category || '').trim().toLowerCase();
        if (!norm || norm === 'all') {
          selected.clear();
          return [];
        }
        if (selected.has(norm)) selected.delete(norm);
        else selected.add(norm);
        return Array.from(selected);
      },
      clear: function () {
        selected.clear();
        return [];
      },
      getSelected: function () { return Array.from(selected); }
    };
  }

  return {
    FEATURE_ID: FEATURE_ID,
    filterCatalogByCategories: filterCatalogByCategories,
    createMultiCategoryState: createMultiCategoryState
  };
}));
