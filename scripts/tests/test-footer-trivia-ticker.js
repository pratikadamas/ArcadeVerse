'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var ftt = require('../../features/footer-trivia-ticker_pratikadamas/feature.js');

test('Non-empty trivia dataset contains at least 25 verified arcade facts', function () {
  assert.ok(Array.isArray(ftt.ARCADE_TRIVIA));
  assert.ok(ftt.ARCADE_TRIVIA.length >= 25);
  for (var i = 0; i < ftt.ARCADE_TRIVIA.length; i++) {
    assert.equal(typeof ftt.ARCADE_TRIVIA[i], 'string');
    assert.ok(ftt.ARCADE_TRIVIA[i].trim().length > 15);
  }
});

test('Sequential wrap-around indexing across dataset', function () {
  var ticker = new ftt.TriviaTicker({ items: ['Fact A', 'Fact B', 'Fact C'] });
  assert.equal(ticker.getIndex(), 0);
  assert.equal(ticker.nextSequential(), 'Fact B');
  assert.equal(ticker.nextSequential(), 'Fact C');
  assert.equal(ticker.nextSequential(), 'Fact A');
  assert.equal(ticker.getIndex(), 0);
});

test('Random selection never immediately repeats current fact', function () {
  var ticker = new ftt.TriviaTicker({ items: ['One', 'Two', 'Three', 'Four'] });
  var samples = [0, 0.25, 0.5, 0.75, 0.99];
  for (var i = 0; i < samples.length; i++) {
    var prevIdx = ticker.getIndex();
    ticker.nextRandom(function () { return samples[i]; });
    assert.notEqual(ticker.getIndex(), prevIdx);
  }
});

test('Auto-rotation respects reducedMotion and hidden visibilityState', function () {
  var reduced = new ftt.TriviaTicker({ reducedMotion: true });
  assert.equal(reduced.startAutoRotate(), false);

  var hidden = new ftt.TriviaTicker({
    reducedMotion: false,
    document: { visibilityState: 'hidden' }
  });
  assert.equal(hidden.startAutoRotate(), false);
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'footer-trivia-ticker_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'footer-trivia-ticker_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-footer-trivia-ticker.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
