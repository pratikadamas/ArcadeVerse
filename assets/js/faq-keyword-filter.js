(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3033 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'faq-keyword-filter';

  function filterFaqEntries(entries, query) {
    var list = Array.isArray(entries) ? entries : [];
    var q = String(query || '').trim().toLowerCase();
    if (!q) return list.slice();
    return list.filter(function (item) {
      var qText = String((item && item.question) || '').toLowerCase();
      var aText = String((item && item.answer) || '').toLowerCase();
      return qText.indexOf(q) !== -1 || aText.indexOf(q) !== -1;
    });
  }

  function setAllExpanded(detailElements, expanded) {
    if (!detailElements) return 0;
    var count = 0;
    for (var i = 0; i < detailElements.length; i++) {
      var el = detailElements[i];
      if ('open' in el) el.open = Boolean(expanded);
      else if (el.setAttribute) el.setAttribute('aria-expanded', String(Boolean(expanded)));
      count++;
    }
    return count;
  }

  return {
    FEATURE_ID: FEATURE_ID,
    filterFaqEntries: filterFaqEntries,
    setAllExpanded: setAllExpanded
  };
}));
