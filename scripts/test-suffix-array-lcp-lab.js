const test = require('node:test');
const assert = require('node:assert');
const { buildSuffixArray, kasaiLCP, findPattern, mulberry32, randomText } = require('../assets/js/suffix-array-lcp-lab.js');

// ---- independent references (deliberately share no code with the engine)

function naiveSA(s) {
  const idx = [];
  for (let i = 0; i < s.length; i++) idx.push(i);
  return idx.sort((a, b) => {
    const x = s.slice(a);
    const y = s.slice(b);
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

function naiveLCP(s, a, b) {
  let h = 0;
  while (a + h < s.length && b + h < s.length && s[a + h] === s[b + h]) h++;
  return h;
}

function naiveFind(s, p) {
  const out = [];
  // the empty pattern matches every real suffix (the empty suffix is not stored)
  const last = p.length === 0 ? s.length - 1 : s.length - p.length;
  for (let i = 0; i <= last; i++) if (s.startsWith(p, i)) out.push(i);
  return out;
}

test('banana: exact suffix array, LCP values and round structure', () => {
  const { sa, rounds } = buildSuffixArray('banana');
  assert.deepStrictEqual(sa, [5, 3, 1, 0, 4, 2]);
  assert.deepStrictEqual(kasaiLCP('banana', sa).lcp, [0, 1, 3, 0, 0, 2]);
  assert.deepStrictEqual(rounds.map((r) => r.k), [1, 2, 4]);
  assert.deepStrictEqual(rounds.map((r) => r.buckets), [3, 4, 6]);
});

test('empty and single-character strings', () => {
  const e = buildSuffixArray('');
  assert.deepStrictEqual(e.sa, []);
  assert.deepStrictEqual(kasaiLCP('', e.sa).lcp, []);
  assert.strictEqual(e.rounds.length, 1);
  const one = buildSuffixArray('x');
  assert.deepStrictEqual(one.sa, [0]);
  assert.deepStrictEqual(kasaiLCP('x', one.sa).lcp, [0]);
  assert.deepStrictEqual(findPattern('x', one.sa, 'x').positions, [0]);
  assert.strictEqual(findPattern('', [], 'a').count, 0);
});

test('uniform string sorts shortest suffix first with LCP n-1-i', () => {
  const s = 'aaaaaaaa';
  const { sa } = buildSuffixArray(s);
  assert.deepStrictEqual(sa, [7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepStrictEqual(kasaiLCP(s, sa).lcp, [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('rounds double the prefix length, only split buckets, and converge', () => {
  const s = 'mississippi';
  const { rounds, sa, rank } = buildSuffixArray(s);
  for (let r = 0; r < rounds.length; r++) {
    assert.strictEqual(rounds[r].k, 2 ** r);
    if (r > 0) {
      assert.ok(rounds[r].buckets >= rounds[r - 1].buckets);
      const prev = rounds[r - 1];
      for (let a = 0; a < s.length; a++) {
        for (let b = 0; b < s.length; b++) {
          if (prev.rank[a] < prev.rank[b]) assert.ok(rounds[r].rank[a] < rounds[r].rank[b]);
        }
      }
    }
    // equal first-k characters <=> equal bucket, checked against the string itself
    const k = rounds[r].k;
    for (let a = 0; a < s.length; a++) {
      for (let b = 0; b < s.length; b++) {
        const same = s.slice(a, a + k) === s.slice(b, b + k);
        assert.strictEqual(rounds[r].rank[a] === rounds[r].rank[b], same, 'round ' + r);
      }
    }
  }
  const last = rounds[rounds.length - 1];
  assert.strictEqual(last.buckets, s.length);
  assert.deepStrictEqual(last.order, sa);
  sa.forEach((pos, i) => assert.strictEqual(rank[pos], i));
  assert.ok(rounds.length <= Math.ceil(Math.log2(s.length)) + 1);
});

test('property: suffix array equals a naive sort for random strings', () => {
  const rand = mulberry32(20260);
  const alphabets = ['a', 'ab', 'abc', 'abcdefgh', 'ab '];
  for (let t = 0; t < 400; t++) {
    const s = randomText(rand, Math.floor(rand() * 40), alphabets[t % alphabets.length]);
    const { sa } = buildSuffixArray(s);
    assert.deepStrictEqual(sa, naiveSA(s), JSON.stringify(s));
    assert.deepStrictEqual(sa.slice().sort((a, b) => a - b), Array.from({ length: s.length }, (_, i) => i));
  }
});

test('property: Kasai LCP equals naive pairwise LCP of adjacent suffixes', () => {
  const rand = mulberry32(31337);
  for (let t = 0; t < 400; t++) {
    const s = randomText(rand, Math.floor(rand() * 40), t % 3 === 0 ? 'a' : t % 3 === 1 ? 'ab' : 'abcd');
    const sa = naiveSA(s);
    const k = kasaiLCP(s, sa);
    assert.strictEqual(k.lcp.length, s.length);
    for (let i = 0; i < s.length; i++) {
      const expected = i === 0 ? 0 : naiveLCP(s, sa[i - 1], sa[i]);
      assert.strictEqual(k.lcp[i], expected, JSON.stringify(s) + ' at ' + i);
    }
    assert.ok(k.comparisons <= 2 * s.length, 'Kasai stays linear');
    k.inverse.forEach((r, pos) => assert.strictEqual(sa[r], pos));
  }
});

test('property: pattern search finds exactly the naive occurrences', () => {
  const rand = mulberry32(4242);
  for (let t = 0; t < 300; t++) {
    const s = randomText(rand, Math.floor(rand() * 36), 'ab');
    const { sa } = buildSuffixArray(s);
    const p = randomText(rand, Math.floor(rand() * 5), 'ab');
    const res = findPattern(s, sa, p);
    assert.deepStrictEqual(res.positions, naiveFind(s, p), JSON.stringify([s, p]));
    assert.strictEqual(res.count, res.hi - res.lo);
    assert.ok(res.probes.length <= 2 * (Math.ceil(Math.log2(s.length + 1)) + 1));
  }
});

test('absent and over-long patterns return nothing, empty pattern matches all', () => {
  const { sa } = buildSuffixArray('abc');
  assert.strictEqual(findPattern('abc', sa, 'abcd').count, 0);
  assert.strictEqual(findPattern('abc', sa, 'z').count, 0);
  assert.deepStrictEqual(findPattern('abc', sa, 'bc').positions, [1]);
  assert.strictEqual(findPattern('abc', sa, '').count, 3);
});

test('non-ASCII text sorts by UTF-16 code unit like the reference', () => {
  const s = 'caf' + String.fromCharCode(233) + ' cafe b' + String.fromCharCode(224);
  assert.deepStrictEqual(buildSuffixArray(s).sa, naiveSA(s));
});
