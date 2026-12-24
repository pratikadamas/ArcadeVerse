(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeSearchTypoSuggest = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function damerauLevenshtein(a, b, maxDist) {
    var s1 = String(a || '').toLowerCase();
    var s2 = String(b || '').toLowerCase();
    var m = s1.length;
    var n = s2.length;
    var limit = maxDist !== undefined ? maxDist : 2;

    if (Math.abs(m - n) > limit) return Infinity;
    if (m === 0) return n <= limit ? n : Infinity;
    if (n === 0) return m <= limit ? m : Infinity;

    var dp = Array.from({ length: m + 1 }, function () {
      return new Int32Array(n + 1);
    });

    for (var i = 0; i <= m; i++) dp[i][0] = i;
    for (var j = 0; j <= n; j++) dp[0][j] = j;

    for (var i2 = 1; i2 <= m; i2++) {
      var rowMin = Infinity;
      for (var j2 = 1; j2 <= n; j2++) {
        var cost = s1[i2 - 1] === s2[j2 - 1] ? 0 : 1;
        var val = Math.min(
          dp[i2 - 1][j2] + 1,
          dp[i2][j2 - 1] + 1,
          dp[i2 - 1][j2 - 1] + cost
        );
        if (i2 > 1 && j2 > 1 && s1[i2 - 1] === s2[j2 - 2] && s1[i2 - 2] === s2[j2 - 1]) {
          val = Math.min(val, dp[i2 - 2][j2 - 2] + 1);
        }
        dp[i2][j2] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > limit) return Infinity;
    }

    return dp[m][n] <= limit ? dp[m][n] : Infinity;
  }

  function suggestMatches(query, registry, opts) {
    var options = opts || {};
    var maxDist = options.maxDist !== undefined ? options.maxDist : 2;
    var maxResults = options.maxResults || 3;
    var q = typeof query === 'string' ? query.trim().toLowerCase() : '';
    if (!q || !Array.isArray(registry)) return [];

    var seen = new Set();
    var scored = [];

    for (var i = 0; i < registry.length; i++) {
      var item = registry[i];
      if (!item) continue;
      var fields = [];
      if (typeof item === 'string') {
        fields.push(item);
      } else {
        if (item.title) fields.push(item.title);
        if (item.author) fields.push(item.author);
      }

      for (var f = 0; f < fields.length; f++) {
        var label = String(fields[f]).trim();
        var key = label.toLowerCase();
        if (!label || seen.has(key)) continue;
        var dist = damerauLevenshtein(q, key, maxDist);
        if (dist <= maxDist) {
          seen.add(key);
          scored.push({
            label: label,
            distance: dist,
            lenDiff: Math.abs(label.length - q.length)
          });
        }
      }
    }

    scored.sort(function (a, b) {
      if (a.distance !== b.distance) return a.distance - b.distance;
      if (a.lenDiff !== b.lenDiff) return a.lenDiff - b.lenDiff;
      return a.label.localeCompare(b.label);
    });

    return scored.slice(0, maxResults);
  }

  function renderSuggestions(container, query, registry, onSelect) {
    if (!container) return [];
    var matches = suggestMatches(query, registry);
    container.innerHTML = '';
    if (matches.length === 0) return matches;

    var wrap = document.createElement('div');
    wrap.className = 'sts-wrap';
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Search suggestions');

    var label = document.createElement('span');
    label.className = 'sts-label';
    label.textContent = 'Did you mean:';
    wrap.appendChild(label);

    matches.forEach(function (m) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sts-chip';
      btn.textContent = m.label;
      btn.addEventListener('click', function () {
        if (typeof onSelect === 'function') onSelect(m.label);
      });
      wrap.appendChild(btn);
    });

    container.appendChild(wrap);
    return matches;
  }

  return {
    damerauLevenshtein: damerauLevenshtein,
    suggestMatches: suggestMatches,
    renderSuggestions: renderSuggestions
  };
});
