'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var scs = require('../../features/sticky-catalog-subbar_pratikadamas/feature.js');

test('formatMatchSummary handles 0, 1, and N pluralization accurately', function () {
  var zeroRes = scs.formatMatchSummary(0, 24, 'Puzzle');
  assert.equal(zeroRes.isEmpty, true);
  assert.equal(zeroRes.text, 'No matching games (0 of 24 Games)');
  assert.equal(zeroRes.categoryLabel, 'Puzzle');

  var singleTotal = scs.formatMatchSummary(1, 1, 'all');
  assert.equal(singleTotal.isEmpty, false);
  assert.equal(singleTotal.text, 'Showing 1 of 1 Game');
  assert.equal(singleTotal.categoryLabel, 'All Categories');

  var multiRes = scs.formatMatchSummary(8, 42, 'Arcade');
  assert.equal(multiRes.text, 'Showing 8 of 42 Games');
  assert.equal(multiRes.categoryLabel, 'Arcade');
});

test('StickyCatalogSubbar toggles visibility on scroll threshold without layout shift', function () {
  var scrollCb = null;
  var mockWin = {
    scrollY: 0,
    addEventListener: function (ev, fn) { if (ev === 'scroll') scrollCb = fn; },
    removeEventListener: function () { scrollCb = null; }
  };

  var bar = new scs.StickyCatalogSubbar({ window: mockWin, thresholdPx: 200 });
  bar.observe(null);
  assert.equal(bar.isVisible(), false);

  mockWin.scrollY = 250;
  scrollCb();
  assert.equal(bar.isVisible(), true);

  mockWin.scrollY = 50;
  scrollCb();
  assert.equal(bar.isVisible(), false);

  bar.destroy();
  assert.equal(scrollCb, null);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'sticky-catalog-subbar_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'sticky-catalog-subbar_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-sticky-catalog-subbar.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});

