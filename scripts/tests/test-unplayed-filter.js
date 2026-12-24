'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var uf = require('../../features/unplayed-filter_pratikadamas/feature.js');

var SAMPLE_GAMES = [
  { id: 'snake', title: 'Snake' },
  { id: 'tetris', title: 'Tetris' },
  { id: 'pong', title: 'Pong' },
  { id: 'pacman', title: 'Pac-Man' }
];

test('filterUnplayedGames excludes played IDs without mutating source array', function () {
  var played = new Set(['snake', 'pong']);
  var unplayed = uf.filterUnplayedGames(SAMPLE_GAMES, played);

  assert.equal(unplayed.length, 2);
  assert.deepEqual(unplayed.map(function (g) { return g.id; }), ['tetris', 'pacman']);
  assert.equal(SAMPLE_GAMES.length, 4);
  assert.equal(uf.countUnplayedGames(SAMPLE_GAMES, played), 2);
});

test('Empty play history returns full catalog', function () {
  var emptySet = new Set();
  var unplayed = uf.filterUnplayedGames(SAMPLE_GAMES, emptySet);
  assert.equal(unplayed.length, 4);
  assert.equal(uf.countUnplayedGames(SAMPLE_GAMES, emptySet), 4);
});

test('readPlayedGameIds reads arcadeverse_game_plays_* keys from storage', function () {
  var entries = {
    arcadeverse_game_plays_snake: '3',
    arcadeverse_game_plays_tetris: '0',
    arcadeverse_game_plays_pong: '1',
    unrelated_key: '99'
  };
  var keys = Object.keys(entries);
  var mockStorage = {
    length: keys.length,
    key: function (i) { return keys[i]; },
    getItem: function (k) { return entries[k]; }
  };

  var played = uf.readPlayedGameIds(mockStorage);
  assert.equal(played.has('snake'), true);
  assert.equal(played.has('pong'), true);
  assert.equal(played.has('tetris'), false);
  assert.equal(played.size, 2);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'unplayed-filter_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'unplayed-filter_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-unplayed-filter.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});

