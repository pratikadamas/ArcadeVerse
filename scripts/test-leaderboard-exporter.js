const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const exp = require('../assets/js/leaderboard-exporter.js');

test('exportRosterCsv neutralizes CSV formula injection and quotes commas properly', () => {
  const csv = exp.exportRosterCsv([
    { rank: 1, name: '=CMD()', github: 'alice,dev', role: 'Architect', games: 5, commits: 12, score: 560 }
  ]);
  const lines = csv.split('\n');
  assert.equal(lines[0], 'Rank,Name,GitHub,Role,Games,Commits,Score');
  assert.equal(lines[1], "1,'=CMD(),\"alice,dev\",Architect,5,12,560");
});

test('exportRosterJson includes metadata snapshot and contributor count', () => {
  const parsed = JSON.parse(exp.exportRosterJson([{ github: 'bob', score: 120 }], {
    exportedAt: '2026-12-14T00:00:00Z',
    filter: 'tier:elite'
  }));
  assert.equal(parsed.count, 1);
  assert.equal(parsed.filter, 'tier:elite');
  assert.equal(parsed.contributors[0].github, 'bob');
});

test('zero Unicode emojis across leaderboard-exporter files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/leaderboard-exporter.js', '../assets/css/leaderboard-exporter.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
