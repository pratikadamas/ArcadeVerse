'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('../assets/js/jsonpath-query-lab.js');
const {
  parsePointer, formatPointer, evaluatePointer, parseJsonPath, queryJsonPath, normalizedPath,
  sliceIndices, runQuery, PointerError, JsonPathError
} = lab;

const BOOKS = {
  store: {
    book: [
      { category: 'reference', author: 'Nigel Rees', title: 'Sayings of the Century', price: 8.95 },
      { category: 'fiction', author: 'Evelyn Waugh', title: 'Sword of Honour', price: 12.99 },
      { category: 'fiction', author: 'Herman Melville', title: 'Moby Dick', isbn: '0-553-21311-3', price: 8.99 },
      { category: 'fiction', author: 'J. R. R. Tolkien', title: 'The Lord of the Rings', isbn: '0-395-19395-8', price: 22.99 }
    ],
    bicycle: { color: 'red', price: 399 }
  }
};

const q = (doc, query) => queryJsonPath(doc, query).nodes;
const values = (doc, query) => q(doc, query).map(n => n.value);
const pointers = (doc, query) => q(doc, query).map(n => n.pointer);
const paths = (doc, query) => q(doc, query).map(n => n.normalizedPath);
const failsAt = (query, position, doc = {}) => {
  assert.throws(() => queryJsonPath(doc, query), e => {
    assert.ok(e instanceof JsonPathError, 'expected JsonPathError for ' + query);
    assert.equal(e.position, position, query + ' -> ' + e.message);
    return true;
  });
};

describe('RFC 6901 section 5 examples', () => {
  const doc = {
    foo: ['bar', 'baz'],
    '': 0,
    'a/b': 1,
    'c%d': 2,
    'e^f': 3,
    'g|h': 4,
    'i\\j': 5,
    'k"l': 6,
    ' ': 7,
    'm~n': 8
  };
  const cases = [
    ['', doc],
    ['/foo', ['bar', 'baz']],
    ['/foo/0', 'bar'],
    ['/', 0],
    ['/a~1b', 1],
    ['/c%d', 2],
    ['/e^f', 3],
    ['/g|h', 4],
    ['/i\\j', 5],
    ['/k"l', 6],
    ['/ ', 7],
    ['/m~0n', 8]
  ];
  cases.forEach(([ptr, expected]) => {
    it('evaluates ' + JSON.stringify(ptr), () => {
      assert.deepEqual(evaluatePointer(doc, ptr).value, expected);
    });
  });
  it('the empty pointer returns the very same document object', () => {
    assert.equal(evaluatePointer(doc, '').value, doc);
  });
});

describe('RFC 6901 escaping', () => {
  it('decodes ~1 to / and ~0 to ~', () => {
    assert.deepEqual(parsePointer('/a~1b/m~0n'), ['a/b', 'm~n']);
  });
  it('decodes ~01 as the two characters "~1", not "/"', () => {
    assert.deepEqual(parsePointer('/~01'), ['~1']);
    assert.deepEqual(parsePointer('/~001'), ['~01']);
    assert.deepEqual(parsePointer('/~10'), ['/0']);
  });
  it('encodes ~ before / so the output is unambiguous', () => {
    assert.equal(formatPointer(['~1']), '/~01');
    assert.equal(formatPointer(['a/b', 'm~n', '~/']), '/a~1b/m~0n/~0~1');
  });
  it('the empty pointer parses to no tokens and formats back to ""', () => {
    assert.deepEqual(parsePointer(''), []);
    assert.equal(formatPointer([]), '');
  });
  it('a single slash is one empty token', () => {
    assert.deepEqual(parsePointer('/'), ['']);
    assert.deepEqual(parsePointer('//'), ['', '']);
    assert.equal(formatPointer(['']), '/');
  });
  it('round trips tricky tokens through format then parse', () => {
    const samples = [[], [''], ['', ''], ['a/b'], ['~'], ['~0'], ['~1'], ['/'], ['//~~'], ['~0~1/~'], ['a b', 'c%d', '0', '-']];
    samples.forEach(tokens => assert.deepEqual(parsePointer(formatPointer(tokens)), tokens));
  });
  it('round trips pointer strings through parse then format', () => {
    ['', '/', '/a~1b', '/m~0n', '/~01', '//a/~0~1/z'].forEach(p => assert.equal(formatPointer(parsePointer(p)), p));
  });
  it('rejects a bad escape with its position', () => {
    for (const [ptr, pos] of [['/a~', 2], ['/a~2b', 2], ['/~x', 1], ['/ok/~', 4]]) {
      assert.throws(() => parsePointer(ptr), e => e instanceof PointerError && e.position === pos, ptr);
    }
  });
  it('rejects a pointer that does not start with a slash', () => {
    assert.throws(() => parsePointer('foo'), e => e instanceof PointerError && e.position === 0);
    assert.throws(() => parsePointer('#/foo'), PointerError);
  });
  it('rejects non-string input', () => {
    assert.throws(() => parsePointer(null), PointerError);
    assert.throws(() => parsePointer(5), PointerError);
  });
});

describe('RFC 6901 evaluation rules', () => {
  const doc = { list: [10, 20, 30], o: { '0': 'zero', '01': 'oh-one', '-': 'dash' }, n: null, s: 'text', big: [] };
  it('indexes arrays with plain decimal tokens', () => {
    assert.equal(evaluatePointer(doc, '/list/0').value, 10);
    assert.equal(evaluatePointer(doc, '/list/2').value, 30);
  });
  it('rejects leading zeros, signs, decimals and spaces as array indices', () => {
    for (const bad of ['/list/00', '/list/01', '/list/+1', '/list/-1', '/list/1.0', '/list/ 1', '/list/1e0', '/list/']) {
      assert.throws(() => evaluatePointer(doc, bad), PointerError, bad);
    }
  });
  it('rejects "-" on an array because it names a non-existent element', () => {
    assert.throws(() => evaluatePointer(doc, '/list/-'), e => e instanceof PointerError && /after the last/.test(e.reason));
  });
  it('treats "-" and numeric looking tokens as plain member names on objects', () => {
    assert.equal(evaluatePointer(doc, '/o/-').value, 'dash');
    assert.equal(evaluatePointer(doc, '/o/0').value, 'zero');
    assert.equal(evaluatePointer(doc, '/o/01').value, 'oh-one');
  });
  it('reports out-of-range indices and missing members with the token position', () => {
    assert.throws(() => evaluatePointer(doc, '/list/3'), e => e.position === 5 && /out of range/.test(e.reason));
    assert.throws(() => evaluatePointer(doc, '/nope'), e => e.position === 0 && /does not exist/.test(e.reason));
    assert.throws(() => evaluatePointer(doc, '/o/zzz'), e => e.position === 2);
  });
  it('cannot descend into primitives or null', () => {
    assert.throws(() => evaluatePointer(doc, '/s/0'), e => /string/.test(e.reason));
    assert.throws(() => evaluatePointer(doc, '/n/x'), e => /null/.test(e.reason));
    assert.throws(() => evaluatePointer(doc, '/list/0/x'), e => /number/.test(e.reason));
  });
  it('returns normalized tokens and the canonical pointer', () => {
    const r = evaluatePointer({ 'a/b': [1, { 'm~n': 5 }] }, '/a~1b/1/m~0n');
    assert.equal(r.value, 5);
    assert.deepEqual(r.tokens, ['a/b', '1', 'm~n']);
    assert.equal(r.pointer, '/a~1b/1/m~0n');
  });
});

describe('JSONPath child, wildcard and descendant queries (RFC 9535 bookstore)', () => {
  it('$.store.book[*].author', () => {
    assert.deepEqual(values(BOOKS, '$.store.book[*].author'),
      ['Nigel Rees', 'Evelyn Waugh', 'Herman Melville', 'J. R. R. Tolkien']);
    assert.deepEqual(pointers(BOOKS, '$.store.book[*].author'),
      ['/store/book/0/author', '/store/book/1/author', '/store/book/2/author', '/store/book/3/author']);
  });
  it('$..author finds the same authors by recursive descent', () => {
    assert.deepEqual(values(BOOKS, '$..author'), ['Nigel Rees', 'Evelyn Waugh', 'Herman Melville', 'J. R. R. Tolkien']);
  });
  it('$.store.* lists the book array and the bicycle in member order', () => {
    assert.deepEqual(pointers(BOOKS, '$.store.*'), ['/store/book', '/store/bicycle']);
  });
  it('$.store..price visits books before the bicycle', () => {
    assert.deepEqual(values(BOOKS, '$.store..price'), [8.95, 12.99, 8.99, 22.99, 399]);
  });
  it('$..book[2] is the third book', () => {
    const r = q(BOOKS, '$..book[2]');
    assert.equal(r.length, 1);
    assert.equal(r[0].value.title, 'Moby Dick');
    assert.equal(r[0].normalizedPath, "$['store']['book'][2]");
    assert.equal(r[0].pointer, '/store/book/2');
  });
  it('$..book[-1:] is the last book and $..book[-1] too', () => {
    assert.deepEqual(pointers(BOOKS, '$..book[-1:]'), ['/store/book/3']);
    assert.deepEqual(pointers(BOOKS, '$..book[-1]'), ['/store/book/3']);
  });
  it('$..book[?(@.price<10)] selects the two cheap books', () => {
    const r = q(BOOKS, '$..book[?(@.price<10)]');
    assert.deepEqual(r.map(n => n.value.title), ['Sayings of the Century', 'Moby Dick']);
    assert.deepEqual(r.map(n => n.pointer), ['/store/book/0', '/store/book/2']);
  });
  it('$..book[?(@.isbn)] is an existence test', () => {
    assert.deepEqual(pointers(BOOKS, '$..book[?(@.isbn)]'), ['/store/book/2', '/store/book/3']);
  });
  it('$..book[0,1].title is a union', () => {
    assert.deepEqual(values(BOOKS, '$..book[0,1].title'), ['Sayings of the Century', 'Sword of Honour']);
  });
  it('$.store.book[0]["title","price"] gives title then price', () => {
    assert.deepEqual(values(BOOKS, '$.store.book[0]["title","price"]'), ['Sayings of the Century', 8.95]);
  });
  it('bracket notation matches dot notation', () => {
    assert.deepEqual(pointers(BOOKS, "$['store']['book'][0]['author']"), pointers(BOOKS, '$.store.book[0].author'));
    assert.deepEqual(pointers(BOOKS, '$["store"]["bicycle"]'), ['/store/bicycle']);
  });
  it('$ alone is the whole document with the empty pointer', () => {
    const r = q(BOOKS, '$');
    assert.equal(r.length, 1);
    assert.equal(r[0].value, BOOKS);
    assert.equal(r[0].pointer, '');
    assert.equal(r[0].normalizedPath, '$');
  });
  it('a missing member selects nothing and does not throw', () => {
    assert.deepEqual(q(BOOKS, '$.store.nope'), []);
    assert.deepEqual(q(BOOKS, '$.store.book[10]'), []);
    assert.deepEqual(q(BOOKS, '$.store.book[0].price.x'), []);
  });
});

describe('Recursive descent order', () => {
  const doc = { a: [{ b: 1 }, { b: 2 }], c: 3 };
  it('$..* lists the children of each node as the node is visited (RFC 9535 order)', () => {
    assert.deepEqual(pointers(doc, '$..*'), ['/a', '/c', '/a/0', '/a/1', '/a/0/b', '/a/1/b']);
  });
  it('$..b is in document order', () => {
    assert.deepEqual(values(doc, '$..b'), [1, 2]);
    assert.deepEqual(paths(doc, '$..b'), ["$['a'][0]['b']", "$['a'][1]['b']"]);
  });
  it('$..[0] reaches nested arrays and keeps pre-order', () => {
    const d = { x: [[1, 2], [3]], y: [4] };
    assert.deepEqual(values(d, '$..[0]'), [[1, 2], 1, 3, 4]);
    assert.deepEqual(pointers(d, '$..[0]'), ['/x/0', '/x/0/0', '/x/1/0', '/y/0']);
  });
  it('a descendant segment includes the starting node itself', () => {
    const d = { a: { a: { a: 1 } } };
    assert.deepEqual(pointers(d, '$..a'), ['/a', '/a/a', '/a/a/a']);
  });
  it('$..["a","b"] interleaves selectors per visited node', () => {
    const d = { a: 1, b: 2, n: { a: 3, b: 4 } };
    assert.deepEqual(values(d, '$..["a","b"]'), [1, 2, 3, 4]);
  });
  it('does not de-duplicate overlapping selectors', () => {
    assert.deepEqual(values({ a: 1 }, '$["a","a"]'), [1, 1]);
  });
  it('every match pointer resolves back to the matched value', () => {
    for (const query of ['$..*', '$..price', '$..book[?(@.price>9)]', '$.store.book[1:3]', '$..[?(@.color)]']) {
      q(BOOKS, query).forEach(n => assert.equal(evaluatePointer(BOOKS, n.pointer).value, n.value, query));
    }
  });
  it('handles very deep documents without a stack overflow', () => {
    let d = { leaf: true };
    for (let i = 0; i < 5000; i++) d = { n: d };
    const r = q(d, '$..leaf');
    assert.equal(r.length, 1);
    assert.equal(r[0].path.length, 5001);
  });
});

describe('Slices, indices and filters', () => {
  const arr = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  it('forward slices', () => {
    assert.deepEqual(values(arr, '$[1:3]'), [1, 2]);
    assert.deepEqual(values(arr, '$[5:]'), [5, 6, 7, 8, 9]);
    assert.deepEqual(values(arr, '$[:2]'), [0, 1]);
    assert.deepEqual(values(arr, '$[1:5:2]'), [1, 3]);
    assert.deepEqual(values(arr, '$[::5]'), [0, 5]);
    assert.deepEqual(values(arr, '$[-3:]'), [7, 8, 9]);
    assert.deepEqual(values(arr, '$[2:100]'), [2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it('reverse slices', () => {
    assert.deepEqual(values(arr, '$[::-1]').slice(0, 3), [9, 8, 7]);
    assert.deepEqual(values(arr, '$[5:1:-2]'), [5, 3]);
    assert.deepEqual(values(arr, '$[-1:-4:-1]'), [9, 8, 7]);
  });
  it('step zero and empty ranges select nothing', () => {
    assert.deepEqual(values(arr, '$[1:5:0]'), []);
    assert.deepEqual(values(arr, '$[5:2]'), []);
    assert.deepEqual(sliceIndices(null, null, 0, 5), []);
  });
  it('negative indices count from the end and out-of-range ones are ignored', () => {
    assert.deepEqual(values(arr, '$[-1]'), [9]);
    assert.deepEqual(values(arr, '$[-10]'), [0]);
    assert.deepEqual(values(arr, '$[-11]'), []);
    assert.deepEqual(values(arr, '$[10]'), []);
  });
  it('index and slice selectors ignore objects, name selectors ignore arrays', () => {
    assert.deepEqual(q({ a: 1 }, '$[0]'), []);
    assert.deepEqual(q({ a: 1 }, '$[0:1]'), []);
    assert.deepEqual(q([1], "$['a']"), []);
  });
  it('union of index, slice and name selectors keeps listed order', () => {
    assert.deepEqual(values(arr, '$[7,0:2,-1]'), [7, 0, 1, 9]);
  });
  const items = [
    { n: 'a', v: 1, t: ['x'] },
    { n: 'b', v: 5, t: [] },
    { n: 'c', v: 10 },
    { n: 'd', v: '10' },
    { v: null }
  ];
  it('numeric comparisons', () => {
    assert.deepEqual(values(items, '$[?(@.v > 1)].n'), ['b', 'c']);
    assert.deepEqual(values(items, '$[?(@.v >= 5)].n'), ['b', 'c']);
    assert.deepEqual(values(items, '$[?(@.v < 5)].n'), ['a']);
    assert.deepEqual(values(items, '$[?(@.v <= 5)].n'), ['a', 'b']);
    assert.deepEqual(values(items, '$[?(@.v == 10)].n'), ['c']);
    assert.deepEqual(values(items, '$[?(@.v != 10)].n'), ['a', 'b', 'd']);
  });
  it('comparisons never coerce types', () => {
    assert.deepEqual(values(items, "$[?(@.v == '10')].n"), ['d']);
    assert.deepEqual(values(items, '$[?(@.v > 1)].n').includes('d'), false);
    assert.deepEqual(values(items, '$[?(@.v == null)]').length, 1);
  });
  it('a missing member compares equal only to another missing member', () => {
    assert.deepEqual(values(items, '$[?(@.n == $[0].zzz)].v'), [null]);
    assert.deepEqual(values(items, '$[?(@.zzz == @.yyy)]').length, 5);
  });
  it('logical operators, negation and grouping', () => {
    assert.deepEqual(values(items, '$[?(@.v > 1 && @.v < 10)].n'), ['b']);
    assert.deepEqual(values(items, '$[?(@.v == 1 || @.v == 10)].n'), ['a', 'c']);
    assert.deepEqual(values(items, '$[?(!(@.v > 1))].n'), ['a', 'd']);
    assert.deepEqual(values(items, '$[?(@.v == 1 || (@.v > 1 && @.v < 10))].n'), ['a', 'b']);
    assert.deepEqual(values(items, '$[?!@.t].n'), ['c', 'd']);
  });
  it('filters without parentheses work and whitespace is flexible', () => {
    assert.deepEqual(values(items, '$[?@.v>1].n'), ['b', 'c']);
    assert.deepEqual(values(items, '$[ ?  ( @.v   >   1 ) ].n'), ['b', 'c']);
  });
  it('string comparison and the root reference $', () => {
    assert.deepEqual(values(items, "$[?(@.n > 'b')].n"), ['c', 'd']);
    const d = { limit: 5, list: [{ v: 1 }, { v: 9 }] };
    assert.deepEqual(values(d, '$.list[?(@.v > $.limit)].v'), [9]);
  });
  it('filter over object members and nested existence queries', () => {
    const d = { a: { k: 1 }, b: { k: 2 }, c: 3 };
    assert.deepEqual(pointers(d, '$[?(@.k == 2)]'), ['/b']);
    assert.deepEqual(pointers(d, '$[?(@.k)]'), ['/a', '/b']);
    assert.deepEqual(pointers({ r: [{ x: [{ y: 1 }] }, { x: [] }] }, '$.r[?(@.x[?(@.y)])]'), ['/r/0']);
  });
  it('length() and count()', () => {
    assert.deepEqual(values(items, '$[?(length(@.t) == 1)].n'), ['a']);
    assert.deepEqual(values(items, '$[?(length(@.n) == 1)].n').length, 4);
    assert.deepEqual(values(items, '$[?(count(@.*) == 3)].n'), ['a', 'b']);
    assert.equal(values({ s: 'a\ud83d\ude00' }, '$[?(length(@) > 1)]').length, 1);
    assert.equal(values([{ s: 'a\ud83d\ude00' }], '$[?(length(@.s) == 2)]').length, 1);
  });
  it('filters on primitives select nothing', () => {
    assert.deepEqual(q([1, 2], '$[?(@ > 0)]').length, 2);
    assert.deepEqual(q(5, '$[?(@ > 0)]'), []);
  });
  it('deep equality of objects and arrays inside a filter', () => {
    const d = [{ p: { x: [1, 2] } }, { p: { x: [1, 3] } }];
    assert.deepEqual(pointers(d, '$[?(@.p == $[0].p)]'), ['/0']);
  });
});

describe('Normalized paths', () => {
  it('uses single-quoted names and bare indices', () => {
    assert.equal(normalizedPath([]), '$');
    assert.equal(normalizedPath(['a', 0, 'b']), "$['a'][0]['b']");
  });
  it('escapes quotes, backslashes and control characters', () => {
    assert.equal(normalizedPath(["it's"]), "$['it\\'s']");
    assert.equal(normalizedPath(['a\\b']), "$['a\\\\b']");
    assert.equal(normalizedPath(['x\ny\tz\u0001']), "$['x\\ny\\tz\\u0001']");
    assert.equal(normalizedPath(['a/b', 'm~n']), "$['a/b']['m~n']");
  });
  it('pairs each match with a pointer that escapes / and ~', () => {
    const d = { 'a/b': { 'm~n': [true] } };
    const r = q(d, "$['a/b']['m~n'][0]");
    assert.equal(r[0].pointer, '/a~1b/m~0n/0');
    assert.equal(r[0].normalizedPath, "$['a/b']['m~n'][0]");
    assert.equal(evaluatePointer(d, r[0].pointer).value, true);
  });
  it('a name that looks like a number stays a member, an array index stays a number', () => {
    const r = q({ '0': 'obj', arr: ['a'] }, '$..*');
    assert.deepEqual(r.map(n => n.normalizedPath), ["$['0']", "$['arr']", "$['arr'][0]"]);
  });
});

describe('Names and escapes in queries', () => {
  it('handles escapes and unicode in quoted names', () => {
    assert.deepEqual(values({ 'a b': 1, "it's": 2, 'q"': 3, tab: 4, '\u00e9': 5 }, "$['a b',\"it's\",'q\"']"), [1, 2, 3]);
    assert.deepEqual(values({ "it's": 2 }, "$['it\\'s']"), [2]);
    assert.deepEqual(values({ '\u00e9': 5 }, "$['\\u00e9']"), [5]);
    assert.deepEqual(values({ '\ud83d\ude00': 6 }, "$['\\ud83d\\ude00']"), [6]);
    assert.deepEqual(values({ 'a\nb': 7 }, "$['a\\nb']"), [7]);
  });
  it('shorthand names allow underscores, digits (not first) and non-ASCII letters', () => {
    assert.deepEqual(values({ _a1: 1, '\u00fcber': 2 }, '$._a1'), [1]);
    assert.deepEqual(values({ '\u00fcber': 2 }, '$.\u00fcber'), [2]);
  });
  it('keys named like pointers or JSONPath are plain strings', () => {
    const d = { '/a': 1, '$': 2, '..': 3 };
    assert.deepEqual(values(d, "$['/a','$','..']"), [1, 2, 3]);
  });
});

describe('Malformed queries report a position', () => {
  const cases = [
    ['', 0],
    ['store', 0],
    [' $.a', 0],
    ['$.a ', 3],
    ['$.', 2],
    ['$..', 3],
    ['$.1a', 2],
    ['$.a.', 4],
    ['$.a b', 3],
    ['$[', 2],
    ['$[]', 2],
    ['$[1', 3],
    ['$[1 2]', 4],
    ['$[01]', 2],
    ['$[-0]', 2],
    ['$[1.5]', 3],
    ['$[a]', 2],
    ["$['abc]", 2],
    ["$['a\\x']", 4],
    ["$['a\\u12']", 6],
    ["$['\\ud800']", 3],
    ['$[?]', 3],
    ['$[?(@.a ==)]', 10],
    ['$[?(@.a == 1]', 12],
    ['$[?(@.a = 1)]', 8],
    ['$[?(1)]', 4],
    ['$[?(@.a == @.*)]', 11],
    ['$[?(foo(@) == 1)]', 4],
    ['$[?(length(@) )]', 4],
    ['$[?(count(1) == 1)]', 10],
    ['$[?(bogus)]', 4],
    ['$[?(@.a == 01)]', 11],
    ['$[1:2:3:4]', 7],
    ['$[9007199254740993]', 2]
  ];
  cases.forEach(([query, pos]) => {
    it(JSON.stringify(query) + ' fails at ' + pos, () => failsAt(query, pos));
  });
  it('is a JsonPathError carrying reason and position', () => {
    try {
      parseJsonPath('$[?(@.a ==)]');
      assert.fail('should throw');
    } catch (e) {
      assert.ok(e instanceof JsonPathError);
      assert.equal(typeof e.reason, 'string');
      assert.match(e.message, /at position \d+$/);
    }
  });
  it('rejects absurd nesting with an error rather than overflowing the stack', () => {
    const query = '$[?' + '('.repeat(500) + '@.a' + ')'.repeat(500) + ']';
    assert.throws(() => parseJsonPath(query), e => e instanceof JsonPathError && /nested too deeply/.test(e.reason));
  });
  it('non-string queries are rejected', () => {
    assert.throws(() => parseJsonPath(null), JsonPathError);
  });
  it('enforces a result limit on explosive queries', () => {
    let d = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    for (let i = 0; i < 3; i++) d = d.map(() => d.slice());
    assert.throws(() => queryJsonPath(d, '$..*..*..*..*', { limit: 1000 }), e => e instanceof JsonPathError && e.position === null);
  });
});

describe('runQuery wrapper', () => {
  it('returns matches for both languages', () => {
    const a = runQuery(BOOKS, '$..author', 'jsonpath');
    assert.equal(a.ok, true);
    assert.equal(a.nodes.length, 4);
    const b = runQuery(BOOKS, '/store/book/1/price', 'pointer');
    assert.equal(b.ok, true);
    assert.equal(b.nodes[0].value, 12.99);
    assert.equal(b.nodes[0].normalizedPath, "$['store']['book'][1]['price']");
    assert.equal(b.nodes[0].pointer, '/store/book/1/price');
  });
  it('pointer mode treats an empty string as the whole document', () => {
    const r = runQuery(BOOKS, '', 'pointer');
    assert.equal(r.ok, true);
    assert.equal(r.nodes[0].value, BOOKS);
    assert.equal(r.nodes[0].normalizedPath, '$');
  });
  it('reports errors instead of throwing', () => {
    const r = runQuery(BOOKS, '$[', 'jsonpath');
    assert.equal(r.ok, false);
    assert.equal(r.error.position, 2);
    const p = runQuery(BOOKS, '/store/zzz', 'pointer');
    assert.equal(p.ok, false);
    assert.equal(p.error.position, 6);
  });
  it('pointer mode keeps numeric-looking object keys as names in the normalized path', () => {
    const r = runQuery({ o: { '0': 'x' }, a: ['y'] }, '/o/0', 'pointer');
    assert.equal(r.nodes[0].normalizedPath, "$['o']['0']");
    assert.equal(runQuery({ o: { '0': 'x' }, a: ['y'] }, '/a/0', 'pointer').nodes[0].normalizedPath, "$['a'][0]");
  });
});

describe('Safety: no prototype leakage and no dynamic code', () => {
  it('does not resolve inherited members by name', () => {
    for (const name of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'prototype']) {
      assert.deepEqual(q({}, "$['" + name + "']"), [], name);
      assert.throws(() => evaluatePointer({}, '/' + name), PointerError, name);
    }
    assert.deepEqual(q([1, 2], "$['length']"), []);
    assert.throws(() => evaluatePointer([1, 2], '/length'), PointerError);
  });
  it('only returns an own "__proto__" key that really exists in the data', () => {
    const doc = JSON.parse('{"__proto__": {"polluted": 1}, "constructor": 2}');
    assert.deepEqual(values(doc, "$['__proto__']"), [{ polluted: 1 }]);
    assert.deepEqual(values(doc, "$['constructor']"), [2]);
    assert.equal(evaluatePointer(doc, '/__proto__/polluted').value, 1);
    assert.deepEqual(pointers(doc, '$..polluted'), ['/__proto__/polluted']);
  });
  it('shorthand .__proto__ and .constructor do not reach Object.prototype', () => {
    assert.deepEqual(q({ a: 1 }, '$.__proto__'), []);
    assert.deepEqual(q({ a: 1 }, '$.constructor'), []);
    assert.deepEqual(q({ a: 1 }, '$.constructor.prototype'), []);
    assert.deepEqual(q([], '$[?(@.constructor)]'), []);
    assert.deepEqual(q({ a: { b: 1 } }, '$[?(@.__proto__)]'), []);
  });
  it('querying never mutates Object.prototype or the document', () => {
    const doc = JSON.parse('{"__proto__": {"x": 1}, "a": [1]}');
    const before = JSON.stringify(doc);
    queryJsonPath(doc, '$..*');
    queryJsonPath(doc, "$['__proto__']['x']");
    assert.equal(JSON.stringify(doc), before);
    assert.equal({}.x, undefined);
    assert.equal(Object.prototype.polluted, undefined);
  });
  it('filter text is never executed', () => {
    globalThis.__jqlPwned = 0;
    for (const query of [
      '$[?(globalThis.__jqlPwned = 1)]',
      '$[?(process.exit(1))]',
      '$[?(@.a == (globalThis.__jqlPwned = 1))]',
      '$[?(constructor.constructor("globalThis.__jqlPwned=1")())]',
      '$[?(@.a.constructor.constructor)]'
    ]) {
      try { queryJsonPath([{ a: 1 }], query); } catch (e) { assert.ok(e instanceof JsonPathError, query); }
    }
    assert.equal(globalThis.__jqlPwned, 0);
    delete globalThis.__jqlPwned;
  });
  it('the source contains no eval, Function constructor or dynamic import', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'jsonpath-query-lab.js'), 'utf8');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\beval\s*\(/);
    assert.doesNotMatch(code, /\bnew\s+Function\b/);
    assert.doesNotMatch(code, /(^|[^.\w])Function\s*\(/);
    assert.doesNotMatch(code, /\bimport\s*\(/);
    assert.doesNotMatch(code, /\.innerHTML|insertAdjacentHTML|document\.write/);
  });
  it('shipped files are ASCII only', () => {
    const root = path.join(__dirname, '..');
    for (const f of ['assets/js/jsonpath-query-lab.js', 'assets/css/jsonpath-query-lab.css', 'scripts/test-jsonpath-query-lab.js']) {
      const buf = fs.readFileSync(path.join(root, f));
      for (const byte of buf) assert.ok(byte < 128, f + ' contains a non-ASCII byte');
    }
  });
});
