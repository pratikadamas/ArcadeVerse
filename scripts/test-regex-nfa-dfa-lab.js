'use strict';
/**
 * test-regex-nfa-dfa-lab.js
 * Unit tests for RegexParser, NFABuilder, NFASimulator, DFAConverter.
 * Run with: node --test scripts/test-regex-nfa-dfa-lab.js
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  RegexParser,
  NFABuilder,
  NFASimulator,
  DFAConverter,
  EPSILON,
} = require('../assets/js/regex-nfa-dfa-lab.js');

/* ───────────────────────────────────────────────
   Helpers
─────────────────────────────────────────────── */
function buildNFA(pattern) {
  const ast     = new RegexParser(pattern).parse();
  const builder = new NFABuilder();
  return builder.build(ast);
}

function accepts(pattern, str) {
  const nfa = buildNFA(pattern);
  const sim = new NFASimulator(nfa);
  return sim.accepts(str);
}

function buildDFA(pattern, alphabet) {
  const nfa       = buildNFA(pattern);
  const converter = new DFAConverter(nfa, alphabet);
  return converter.convert();
}

/* ───────────────────────────────────────────────
   1. RegexParser — AST structure
─────────────────────────────────────────────── */
describe('RegexParser — empty pattern', () => {
  it('empty string produces Eps node', () => {
    const ast = new RegexParser('').parse();
    assert.strictEqual(ast.type, 'Eps');
  });
});

describe('RegexParser — single literal', () => {
  it('a → Lit node with ch=a', () => {
    const ast = new RegexParser('a').parse();
    assert.strictEqual(ast.type, 'Lit');
    assert.strictEqual(ast.ch, 'a');
  });
});

describe('RegexParser — concatenation', () => {
  it('ab → Cat(Lit(a), Lit(b))', () => {
    const ast = new RegexParser('ab').parse();
    assert.strictEqual(ast.type, 'Cat');
    assert.strictEqual(ast.left.type, 'Lit');
    assert.strictEqual(ast.left.ch, 'a');
    assert.strictEqual(ast.right.type, 'Lit');
    assert.strictEqual(ast.right.ch, 'b');
  });
});

describe('RegexParser — alternation', () => {
  it('a|b → Alt(Lit(a), Lit(b))', () => {
    const ast = new RegexParser('a|b').parse();
    assert.strictEqual(ast.type, 'Alt');
    assert.strictEqual(ast.left.type,  'Lit');
    assert.strictEqual(ast.right.type, 'Lit');
  });
});

describe('RegexParser — star', () => {
  it('a* → Star(Lit(a))', () => {
    const ast = new RegexParser('a*').parse();
    assert.strictEqual(ast.type, 'Star');
    assert.strictEqual(ast.child.type, 'Lit');
  });
});

describe('RegexParser — plus', () => {
  it('a+ → Plus(Lit(a))', () => {
    const ast = new RegexParser('a+').parse();
    assert.strictEqual(ast.type, 'Plus');
    assert.strictEqual(ast.child.type, 'Lit');
  });
});

describe('RegexParser — question', () => {
  it('a? → Quest(Lit(a))', () => {
    const ast = new RegexParser('a?').parse();
    assert.strictEqual(ast.type, 'Quest');
    assert.strictEqual(ast.child.type, 'Lit');
  });
});

describe('RegexParser — grouping', () => {
  it('(a|b)* → Star(Alt(Lit(a), Lit(b)))', () => {
    const ast = new RegexParser('(a|b)*').parse();
    assert.strictEqual(ast.type, 'Star');
    assert.strictEqual(ast.child.type, 'Alt');
  });
});

describe('RegexParser — dot', () => {
  it('. → Dot node', () => {
    const ast = new RegexParser('.').parse();
    assert.strictEqual(ast.type, 'Dot');
  });
});

describe('RegexParser — character class', () => {
  it('[a-c] → Class node with chars a,b,c', () => {
    const ast = new RegexParser('[a-c]').parse();
    assert.strictEqual(ast.type, 'Class');
    assert.ok(ast.chars.has('a'));
    assert.ok(ast.chars.has('b'));
    assert.ok(ast.chars.has('c'));
    assert.ok(!ast.chars.has('d'));
    assert.strictEqual(ast.negate, false);
  });

  it('[^ab] → negated Class', () => {
    const ast = new RegexParser('[^ab]').parse();
    assert.strictEqual(ast.type, 'Class');
    assert.strictEqual(ast.negate, true);
  });
});

describe('RegexParser — unclosed paren throws', () => {
  it('throws SyntaxError for missing )', () => {
    assert.throws(() => new RegexParser('(ab').parse(), /SyntaxError|missing/i);
  });
});

/* ───────────────────────────────────────────────
   2. NFABuilder — structure
─────────────────────────────────────────────── */
describe('NFABuilder — NFA has correct structure', () => {
  it('single literal a: 2 states, 1 transition on a', () => {
    const nfa = buildNFA('a');
    assert.strictEqual(nfa.states.length, 2);
    assert.strictEqual(nfa.transitions.length, 1);
    assert.strictEqual(nfa.transitions[0].label, 'a');
  });

  it('a|b: start state, accept state, and two branches', () => {
    const nfa = buildNFA('a|b');
    // Thompson Alt: 2 states for a, 2 for b, 1 start, 1 accept = 6 total
    assert.ok(nfa.states.length >= 4, 'Alt should have at least 4 states');
  });

  it('accepting state is marked', () => {
    const nfa = buildNFA('a');
    const acceptState = nfa.states.find(s => s.accepting);
    assert.ok(acceptState, 'one state should be accepting');
    assert.strictEqual(nfa.states.filter(s => s.accepting).length, 1);
  });
});

/* ───────────────────────────────────────────────
   3. NFASimulator — epsilon closure
─────────────────────────────────────────────── */
describe('NFASimulator — epsilonClosure', () => {
  it('closure of empty set is empty', () => {
    const nfa = buildNFA('a');
    const sim = new NFASimulator(nfa);
    const closure = sim.epsilonClosure(new Set());
    assert.strictEqual(closure.size, 0);
  });

  it('closure of start always contains start', () => {
    const nfa = buildNFA('a');
    const sim = new NFASimulator(nfa);
    const closure = sim.epsilonClosure(new Set([nfa.start]));
    assert.ok(closure.has(nfa.start));
  });

  it('closure is idempotent: closure(closure(S)) == closure(S)', () => {
    const nfa = buildNFA('a*');
    const sim = new NFASimulator(nfa);
    const c1  = sim.epsilonClosure(new Set([nfa.start]));
    const c2  = sim.epsilonClosure(c1);
    assert.deepStrictEqual([...c1].sort(), [...c2].sort());
  });
});

/* ───────────────────────────────────────────────
   4. NFASimulator — accepts() full-string match
─────────────────────────────────────────────── */
describe('NFASimulator.accepts — single literal', () => {
  it('a accepts "a"', ()  => assert.ok(accepts('a', 'a')));
  it('a rejects "b"', ()  => assert.ok(!accepts('a', 'b')));
  it('a rejects ""',  ()  => assert.ok(!accepts('a', '')));
  it('a rejects "aa"', () => assert.ok(!accepts('a', 'aa')));
});

describe('NFASimulator.accepts — concatenation', () => {
  it('ab accepts "ab"',  () => assert.ok(accepts('ab', 'ab')));
  it('ab rejects "a"',   () => assert.ok(!accepts('ab', 'a')));
  it('ab rejects "abc"', () => assert.ok(!accepts('ab', 'abc')));
  it('abc accepts "abc"', () => assert.ok(accepts('abc', 'abc')));
});

describe('NFASimulator.accepts — alternation', () => {
  it('a|b accepts "a"', () => assert.ok(accepts('a|b', 'a')));
  it('a|b accepts "b"', () => assert.ok(accepts('a|b', 'b')));
  it('a|b rejects "c"', () => assert.ok(!accepts('a|b', 'c')));
  it('a|b rejects ""',  () => assert.ok(!accepts('a|b', '')));
});

describe('NFASimulator.accepts — star', () => {
  it('a* accepts ""',    () => assert.ok(accepts('a*', '')));
  it('a* accepts "a"',   () => assert.ok(accepts('a*', 'a')));
  it('a* accepts "aaa"', () => assert.ok(accepts('a*', 'aaa')));
  it('a* rejects "b"',   () => assert.ok(!accepts('a*', 'b')));
});

describe('NFASimulator.accepts — plus', () => {
  it('a+ rejects ""',   () => assert.ok(!accepts('a+', '')));
  it('a+ accepts "a"',  () => assert.ok(accepts('a+', 'a')));
  it('a+ accepts "aa"', () => assert.ok(accepts('a+', 'aa')));
});

describe('NFASimulator.accepts — question', () => {
  it('a? accepts ""',  () => assert.ok(accepts('a?', '')));
  it('a? accepts "a"', () => assert.ok(accepts('a?', 'a')));
  it('a? rejects "aa"', () => assert.ok(!accepts('a?', 'aa')));
});

describe('NFASimulator.accepts — complex patterns', () => {
  it('(a|b)* accepts "ababba"', () => assert.ok(accepts('(a|b)*', 'ababba')));
  it('(a|b)* accepts ""',       () => assert.ok(accepts('(a|b)*', '')));
  it('a*b+ accepts "aaabb"',    () => assert.ok(accepts('a*b+', 'aaabb')));
  it('a*b+ accepts "b"',        () => assert.ok(accepts('a*b+', 'b')));
  it('a*b+ rejects ""',         () => assert.ok(!accepts('a*b+', '')));
  it('a*b+ rejects "aa"',       () => assert.ok(!accepts('a*b+', 'aa')));
  it('ab|cd accepts "ab"',      () => assert.ok(accepts('ab|cd', 'ab')));
  it('ab|cd accepts "cd"',      () => assert.ok(accepts('ab|cd', 'cd')));
  it('ab|cd rejects "ac"',      () => assert.ok(!accepts('ab|cd', 'ac')));
});

describe('NFASimulator.accepts — character class', () => {
  it('[a-c] accepts "a"', () => assert.ok(accepts('[a-c]', 'a')));
  it('[a-c] accepts "b"', () => assert.ok(accepts('[a-c]', 'b')));
  it('[a-c] accepts "c"', () => assert.ok(accepts('[a-c]', 'c')));
  it('[a-c] rejects "d"', () => assert.ok(!accepts('[a-c]', 'd')));
});

/* ───────────────────────────────────────────────
   5. DFAConverter — subset construction
─────────────────────────────────────────────── */
describe('DFAConverter — basic construction', () => {
  it('a: DFA has at least 1 accepting state', () => {
    const dfa = buildDFA('a', ['a', 'b']);
    assert.ok(dfa.accepts.size >= 1, 'DFA should have accepting states');
  });

  it('a|b: DFA start is not accepting (a|b not nullable)', () => {
    const dfa = buildDFA('a|b', ['a', 'b']);
    assert.ok(!dfa.accepts.has(dfa.start), 'start state should not accept (empty string not in a|b)');
  });

  it('a*: DFA start IS accepting (a* accepts empty)', () => {
    const dfa = buildDFA('a*', ['a']);
    assert.ok(dfa.accepts.has(dfa.start), 'start of a* DFA must be accepting');
  });

  it('states array is non-empty', () => {
    const dfa = buildDFA('ab', ['a', 'b']);
    assert.ok(dfa.states.length > 0);
  });

  it('transitions array is non-empty for non-empty alphabet', () => {
    const dfa = buildDFA('a', ['a', 'b']);
    assert.ok(dfa.transitions.length > 0);
  });
});

describe('DFAConverter — correctness via reachable accepting states', () => {
  it('a*b: state reachable via a-then-b is accepting', () => {
    const nfa       = buildNFA('a*b');
    const sim       = new NFASimulator(nfa);
    const converter = new DFAConverter(nfa, ['a', 'b']);
    const dfa       = converter.convert();

    // Find the DFA state we reach after 'a' then 'b'
    // by following transitions from start
    const startTrans = dfa.transitions.filter(t => t.from === dfa.start);
    const afterA     = startTrans.find(t => t.label === 'a');
    if (afterA) {
      const afterB = dfa.transitions.find(t => t.from === afterA.to && t.label === 'b');
      if (afterB) {
        assert.ok(dfa.accepts.has(afterB.to), 'State after a->b should be accepting');
      }
    }
    // At minimum the DFA has accepting states at all
    assert.ok(dfa.accepts.size > 0);
  });
});

/* ───────────────────────────────────────────────
   6. Edge cases
─────────────────────────────────────────────── */
describe('Edge cases', () => {
  it('RegexParser: non-string pattern throws TypeError', () => {
    assert.throws(() => new RegexParser(123), /TypeError/i);
  });

  it('nested groups parse correctly: ((a|b)c)+ accepts "ac", "bc", "acbc"', () => {
    assert.ok(accepts('((a|b)c)+', 'ac'));
    assert.ok(accepts('((a|b)c)+', 'bc'));
    assert.ok(accepts('((a|b)c)+', 'acbc'));
    assert.ok(!accepts('((a|b)c)+', 'a'));
  });

  it('a?b? accepts all of "", "a", "b", "ab"', () => {
    for (const s of ['', 'a', 'b', 'ab']) {
      assert.ok(accepts('a?b?', s), `a?b? should accept "${s}"`);
    }
    assert.ok(!accepts('a?b?', 'ba'), 'a?b? should reject "ba"');
  });
});
