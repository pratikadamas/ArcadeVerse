(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeVerseFeature_3027 = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

var FEATURE_ID = 'leaderboard-exporter';

  function sanitizeCsvCell(value) {
    var s = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@]/.test(s)) {
      s = "'" + s;
    }
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportRosterCsv(rows) {
    var list = Array.isArray(rows) ? rows : [];
    var headers = ['Rank', 'Name', 'GitHub', 'Role', 'Games', 'Commits', 'Score'];
    var lines = [headers.join(',')];
    for (var i = 0; i < list.length; i++) {
      var r = list[i] || {};
      var row = [
        r.rank !== undefined ? r.rank : i + 1,
        r.name || '',
        r.github || '',
        r.role || '',
        Number(r.gamesCount !== undefined ? r.gamesCount : r.games) || 0,
        Number(r.commits) || 0,
        Number(r.score !== undefined ? r.score : r.points) || 0
      ];
      lines.push(row.map(sanitizeCsvCell).join(','));
    }
    return lines.join('\n');
  }

  function exportRosterJson(rows, meta) {
    var list = Array.isArray(rows) ? rows : [];
    return JSON.stringify({
      exportedAt: (meta && meta.exportedAt) || new Date().toISOString(),
      filter: (meta && meta.filter) || 'all',
      count: list.length,
      contributors: list
    }, null, 2);
  }

  return {
    FEATURE_ID: FEATURE_ID,
    sanitizeCsvCell: sanitizeCsvCell,
    exportRosterCsv: exportRosterCsv,
    exportRosterJson: exportRosterJson
  };
}));
