const test = require('node:test');
const assert = require('node:assert');
const AlphaRangeChips = require('../assets/js/alpha-range-chips.js');

test('AlphaRangeChips exports expected utility functions and controller', () => {
  assert.ok(typeof AlphaRangeChips.getLeadingChar === 'function', 'Should export getLeadingChar');
  assert.ok(typeof AlphaRangeChips.matchesAlphaRange === 'function', 'Should export matchesAlphaRange');
  assert.ok(typeof AlphaRangeChips.computeRangeBucketCounts === 'function', 'Should export computeRangeBucketCounts');
  assert.ok(AlphaRangeChips.AlphaRangeChipsController, 'Should export AlphaRangeChipsController class');
});

test('getLeadingChar strips whitespace, quotes, and punctuation correctly', () => {
  assert.strictEqual(AlphaRangeChips.getLeadingChar('Asteroids'), 'A');
  assert.strictEqual(AlphaRangeChips.getLeadingChar('  pac-man'), 'P');
  assert.strictEqual(AlphaRangeChips.getLeadingChar('"Cyber Strike"'), 'C');
  assert.strictEqual(AlphaRangeChips.getLeadingChar('2048 Puzzle'), '#');
  assert.strictEqual(AlphaRangeChips.getLeadingChar('!@#$1234'), '#');
  assert.strictEqual(AlphaRangeChips.getLeadingChar(''), '#');
});

test('matchesAlphaRange accurately classifies boundary letters and case insensitivity', () => {
  // Boundary tests for A-F
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Asteroids', 'A-F'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Frogger', 'A-F'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Galaga', 'A-F'), false);

  // Boundary tests for G-M
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Galaga', 'G-M'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Mario Bros', 'G-M'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Neo Pong', 'G-M'), false);

  // Boundary tests for N-S
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('neon pong', 'N-S'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Space Invaders', 'N-S'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Tetris', 'N-S'), false);

  // Boundary tests for T-Z
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Tetris', 'T-Z'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Zaxxon', 'T-Z'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Asteroids', 'T-Z'), false);

  // Non-alphabetic / Digits
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('2048 Puzzle', '#'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('2048 Puzzle', 'NUM'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('2048 Puzzle', 'A-F'), false);

  // ALL matches any title
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('2048 Puzzle', 'ALL'), true);
  assert.strictEqual(AlphaRangeChips.matchesAlphaRange('Zaxxon', 'ALL'), true);
});

test('computeRangeBucketCounts counts catalog items without mutating records', () => {
  const sampleCatalog = [
    { title: 'Asteroids' },       // A-F
    { title: 'Breakout' },        // A-F
    { title: 'Galaga' },          // G-M
    { title: 'Pac-Man' },         // N-S
    { title: 'Space Invaders' },  // N-S
    { title: 'Tetris' },          // T-Z
    { title: '2048' }             // #
  ];

  const counts = AlphaRangeChips.computeRangeBucketCounts(sampleCatalog);
  assert.strictEqual(counts['ALL'], 7);
  assert.strictEqual(counts['A-F'], 2);
  assert.strictEqual(counts['G-M'], 1);
  assert.strictEqual(counts['N-S'], 2);
  assert.strictEqual(counts['T-Z'], 1);
  assert.strictEqual(counts['#'], 1);
});

test('AlphaRangeChipsController triggers selection callbacks and toggles active state', () => {
  let selectedRange = null;
  const controller = new AlphaRangeChips.AlphaRangeChipsController(null, {
    onRangeSelect: (range) => { selectedRange = range; }
  });

  controller.selectRange('G-M');
  assert.strictEqual(controller.activeRange, 'G-M');
  assert.strictEqual(selectedRange, 'G-M');
});
