(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3031 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'structured-search-hints';

  function parseStructuredQuery(rawQuery) {
    var tags = [];
    var authors = [];
    var phrases = [];
    var text = String(rawQuery || '');

    text = text.replace(/"([^"]+)"/g, function (_, ph) {
      var clean = ph.trim().toLowerCase();
      if (clean) phrases.push(clean);
      return ' ';
    });

    text = text.replace(/\b(tag|author):([^\s]+)/gi, function (_, key, val) {
      var v = val.trim().toLowerCase();
      if (!v) return ' ';
      if (key.toLowerCase() === 'tag') tags.push(v);
      else authors.push(v);
      return ' ';
    });

    var terms = text.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return { tags: tags, authors: authors, phrases: phrases, terms: terms };
  }

  function matchesStructuredQuery(game, parsed) {
    if (!game || !parsed) return false;
    var gameTags = Array.isArray(game.tags) ? game.tags.map(function (t) { return String(t).toLowerCase(); }) : [];
    var authorStr = (String(game.author || '') + ' ' + String(game.github || '')).toLowerCase();
    var hay = (String(game.title || '') + ' ' + String(game.description || '') + ' ' + String(game.category || '')).toLowerCase();

    for (var i = 0; i < parsed.tags.length; i++) {
      if (gameTags.indexOf(parsed.tags[i]) === -1) return false;
    }
    for (var j = 0; j < parsed.authors.length; j++) {
      if (authorStr.indexOf(parsed.authors[j]) === -1) return false;
    }
    for (var k = 0; k < parsed.phrases.length; k++) {
      if (hay.indexOf(parsed.phrases[k]) === -1) return false;
    }
    for (var m = 0; m < parsed.terms.length; m++) {
      if (hay.indexOf(parsed.terms[m]) === -1 && authorStr.indexOf(parsed.terms[m]) === -1) return false;
    }
    return true;
  }

  return {
    FEATURE_ID: FEATURE_ID,
    parseStructuredQuery: parseStructuredQuery,
    matchesStructuredQuery: matchesStructuredQuery
  };
}));
