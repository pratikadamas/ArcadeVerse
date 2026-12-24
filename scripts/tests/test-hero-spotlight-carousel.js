'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var hsc = require('../../features/hero-spotlight-carousel_pratikadamas/feature.js');

var SAMPLE_GAMES = [
  { id: 'g1', title: 'Alpha', category: 'Puzzle', featured: true },
  { id: 'g2', title: 'Beta', category: 'Arcade', featured: false },
  { id: 'g3', title: 'Gamma', category: 'Action', featured: true },
  { id: 'g4', title: 'Delta', category: 'Strategy', featured: true }
];

test('selectFeaturedGames selects featured items without mutating source registry', function () {
  var copy = SAMPLE_GAMES.slice();
  var picked = hsc.selectFeaturedGames(copy, 5);
  assert.equal(picked.length, 3);
  assert.deepEqual(picked.map(function (g) { return g.id; }), ['g1', 'g3', 'g4']);
  assert.equal(copy.length, 4);
});

test('Slide index wrap-around and keyboard navigation', function () {
  var carousel = new hsc.HeroSpotlightCarousel({
    items: hsc.selectFeaturedGames(SAMPLE_GAMES, 5),
    reducedMotion: true
  });

  assert.equal(carousel.getIndex(), 0);
  // Prev from 0 wraps to last (2)
  assert.equal(carousel.prev(), 2);
  assert.equal(carousel.getCurrentGame().id, 'g4');
  // Next from 2 wraps back to 0
  assert.equal(carousel.next(), 0);
  assert.equal(carousel.getCurrentGame().id, 'g1');

  assert.equal(carousel.handleKeydown({ key: 'ArrowRight' }), true);
  assert.equal(carousel.getIndex(), 1);
  assert.equal(carousel.handleKeydown({ key: 'ArrowLeft' }), true);
  assert.equal(carousel.getIndex(), 0);
});

test('Pause-on-hover state and reduced-motion auto-advance guard', function () {
  var carousel = new hsc.HeroSpotlightCarousel({
    items: SAMPLE_GAMES,
    reducedMotion: false,
    intervalMs: 10000
  });

  assert.equal(carousel.startAutoAdvance(), true);
  assert.equal(carousel.isPaused(), false);

  carousel.pause();
  assert.equal(carousel.isPaused(), true);
  carousel.resume();
  assert.equal(carousel.isPaused(), false);
  carousel.stopAutoAdvance();

  var reducedCarousel = new hsc.HeroSpotlightCarousel({
    items: SAMPLE_GAMES,
    reducedMotion: true
  });
  assert.equal(reducedCarousel.startAutoAdvance(), false);
});

test('Single-item fallback stays safely at index 0 and launches current game', function () {
  var launched = null;
  var single = new hsc.HeroSpotlightCarousel({
    items: [{ id: 'solo', title: 'Solo Game' }],
    reducedMotion: false,
    onPlay: function (g) { launched = g.id; }
  });

  assert.equal(single.next(), 0);
  assert.equal(single.prev(), 0);
  assert.equal(single.startAutoAdvance(), false);
  assert.equal(single.playFeatured(), true);
  assert.equal(launched, 'solo');
});

test('Zero Unicode emojis in feature files', function () {
  var files = [
    path.join(__dirname, '../..', 'features', 'hero-spotlight-carousel_pratikadamas', 'feature.js'),
    path.join(__dirname, '../..', 'features', 'hero-spotlight-carousel_pratikadamas', 'feature.css'),
    path.join(__dirname, 'test-hero-spotlight-carousel.js')
  ];
  var emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (var i = 0; i < files.length; i++) {
    var content = fs.readFileSync(files[i], 'utf8');
    assert.equal(emojiRegex.test(content), false, 'Unexpected emoji in ' + files[i]);
  }
});
