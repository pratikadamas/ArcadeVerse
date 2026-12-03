const test = require('node:test');
const assert = require('node:assert');
const { AhoCorasick, StreamMatcher, naiveSearch, parsePatterns } = require('../assets/js/aho-corasick-lab.js');

function order(matches) {
  return matches
    .map((m) => [m.end, m.start, m.pattern])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

test('finds the classic overlapping matches at exact positions', () => {
  const automaton = new AhoCorasick(['he', 'she', 'his', 'hers']);
  assert.deepStrictEqual(order(automaton.search('ushers')), [
    [3, 1, 'she'],
    [3, 2, 'he'],
    [5, 2, 'hers']
  ]);
});

test('matches naive substring search on random overlapping input', () => {
  let state = 7;
  const random = (limit) => {
    state = (state * 48271) % 2147483647;
    return state % limit;
  };
  const word = (length) => Array.from({ length }, () => 'ab c'[random(3)]).join('');
  for (let round = 0; round < 400; round += 1) {
    const patterns = Array.from({ length: 1 + random(8) }, () => word(1 + random(5)));
    const text = word(random(60));
    const found = new AhoCorasick(patterns).search(text);
    assert.deepStrictEqual(order(found), order(naiveSearch(patterns, text)),
      JSON.stringify({ patterns, text }));
  }
});

test('failure links point to the longest proper suffix in the trie', () => {
  const automaton = new AhoCorasick(['abcab', 'bca', 'cabd']);
  const prefixes = automaton.states.map((_, id) => automaton.prefix(id));
  automaton.states.forEach((state, id) => {
    if (id === 0) return;
    const own = prefixes[id];
    const expected = prefixes
      .filter((candidate) => candidate.length < own.length && own.endsWith(candidate))
      .sort((a, b) => b.length - a.length)[0];
    assert.strictEqual(prefixes[state.fail], expected, 'state for ' + own);
  });
});

test('dictionary links skip states that do not end a pattern', () => {
  const automaton = new AhoCorasick(['a', 'xab', 'abc']);
  const id = automaton.states.findIndex((_, i) => automaton.prefix(i) === 'xa');
  assert.strictEqual(automaton.prefix(automaton.states[id].dictionary), 'a');
});

test('the stream matcher agrees with a full search and stops at the end', () => {
  const automaton = new AhoCorasick(['aa', 'a']);
  const matcher = new StreamMatcher(automaton, 'aaaa');
  while (!matcher.done) matcher.advance();
  assert.deepStrictEqual(matcher.matches, automaton.search('aaaa'));
  assert.strictEqual(matcher.matches.length, 7);
  assert.strictEqual(matcher.advance(), null);
  assert.ok(matcher.comparisons <= 2 * matcher.chars.length);
});

test('empty input, duplicates and non-ascii characters are handled', () => {
  assert.deepStrictEqual(new AhoCorasick([]).search('abc'), []);
  assert.deepStrictEqual(new AhoCorasick(['', 'ab', 'ab']).patterns, ['ab']);
  assert.deepStrictEqual(order(new AhoCorasick(['né']).search('un né')), [[4, 3, 'né']]);
  assert.deepStrictEqual(parsePatterns(' he, she  he '), ['he', 'she']);
});
