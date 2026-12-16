const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rsp = require('../assets/js/recent-search-pills.js');

test('LRU deduplication and max-5 cap', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  };

  const hist = rsp.createHistoryStore({ storage: mockStorage });
  hist.add('snake');
  hist.add('pong');
  hist.add('tetris');
  hist.add('chess');
  hist.add('sudoku');
  assert.deepEqual(hist.getAll(), ['sudoku', 'chess', 'tetris', 'pong', 'snake']);

  // Adding 6th evicts oldest ('snake')
  hist.add('breakout');
  assert.deepEqual(hist.getAll(), ['breakout', 'sudoku', 'chess', 'tetris', 'pong']);

  // Re-adding 'tetris' moves it to front without duplicating
  hist.add('Tetris');
  assert.deepEqual(hist.getAll(), ['Tetris', 'breakout', 'sudoku', 'chess', 'pong']);

  hist.clear();
  assert.deepEqual(hist.getAll(), []);
});

test('XSS-safe string escaping', () => {
  const escaped = rsp.escapeHtml('<script>alert("xss")</script>');
  assert.equal(escaped, '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  assert.equal(escaped.includes('<script>'), false);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/recent-search-pills.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/recent-search-pills.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
