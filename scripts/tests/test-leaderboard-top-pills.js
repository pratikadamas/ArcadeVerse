'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var ltp = require('../../features/leaderboard-top-pills_pratikadamas/feature.js');

function makeEntries(count) {
  var out = [];
  for (var i = 1; i <= count; i++) {
    out.push({ rank: i, handle: 'user' + i, score: 1000 - i });
  }
  return out;
}

test('sliceTopContributors enforces rank slicing bounds and preserves order', function () {
  var entries = makeEntries(60);

  var top10 = ltp.sliceTopContributors(entries, 10);
  assert.equal(top10.length, 10);
  assert.equal(top10[0].rank, 1);
  assert.equal(top10[9].rank, 10);

  var top25 = ltp.sliceTopContributors(entries, 25);
  assert.equal(top25.length, 25);

  var top50 = ltp.sliceTopContributors(entries, 50);
  assert.equal(top50.length, 50);

  var all = ltp.sliceTopContributors(entries, null);
  assert.equal(all.length, 60);
});

test('Small-dataset edge cases return all available contributors gracefully', function () {
  var small = makeEntries(7);
  assert.equal(ltp.sliceTopContributors(small, 25).length, 7);
  assert.equal(ltp.sliceTopContributors([], 10).length, 0);
  assert.deepEqual(ltp.sliceTopContributors(null, 10), []);
});

test('Persistence round-trip via localStorage interface', function () {
  var storeData = {};
  var mockStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(storeData, k) ? storeData[k] : null; },
    setItem: function (k, v) { storeData[k] = String(v); }
  };

  assert.equal(ltp.loadTopFilter(mockStorage), null);
  assert.equal(ltp.saveTopFilter(25, mockStorage), true);
  assert.equal(storeData[ltp.STORAGE_KEY], '25');
  assert.equal(ltp.loadTopFilter(mockStorage), 25);

  assert.equal(ltp.saveTopFilter(null, mockStorage), true);
  assert.equal(storeData[ltp.STORAGE_KEY], 'all');
  assert.equal(ltp.loadTopFilter(mockStorage), null);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'leaderboard-top-pills_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'leaderboard-top-pills_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-leaderboard-top-pills.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
