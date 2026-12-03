/**
 * scripts/test-regex-automaton-compiler.js
 * Automated unit test for Regex-to-NFA & DFA Thompson Construction Compiler
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const RegexCompiler = require('../assets/js/regex-automaton-compiler.js');

test('RegexCompiler: explicit concatenation insertion', () => {
  assert.equal(RegexCompiler.insertExplicitConcat('ab'), 'a.b');
  assert.equal(RegexCompiler.insertExplicitConcat('a(b|c)*d'), 'a.(b|c)*.d');
  assert.equal(RegexCompiler.insertExplicitConcat('a+b?'), 'a+.b?');
});

test('RegexCompiler: Shunting-Yard postfix parsing', () => {
  assert.equal(RegexCompiler.regexToPostfix('ab'), 'ab.');
  assert.equal(RegexCompiler.regexToPostfix('a|b'), 'ab|');
  assert.equal(RegexCompiler.regexToPostfix('a*'), 'a*');
  assert.equal(RegexCompiler.regexToPostfix('(a|b)*c'), 'ab|*c.');
});

test('RegexCompiler: Thompson NFA construction', () => {
  const postfix = RegexCompiler.regexToPostfix('ab');
  const nfa = RegexCompiler.buildThompsonNFA(postfix);
  assert.ok(nfa.start);
  assert.ok(nfa.end);
  assert.equal(nfa.end.isAccept, true);
});

test('RegexCompiler: Subset construction (NFA -> DFA) and simulation', () => {
  // Regex: a(b|c)*d
  const postfix = RegexCompiler.regexToPostfix('a(b|c)*d');
  const nfa = RegexCompiler.buildThompsonNFA(postfix);
  const dfa = RegexCompiler.nfaToDfa(nfa);

  assert.ok(dfa.length >= 3, 'DFA should contain multiple states');

  // Matching strings
  const res1 = RegexCompiler.simulateDFA(dfa, 'ad');
  assert.equal(res1.accepted, true, "'ad' should match a(b|c)*d");

  const res2 = RegexCompiler.simulateDFA(dfa, 'abd');
  assert.equal(res2.accepted, true, "'abd' should match a(b|c)*d");

  const res3 = RegexCompiler.simulateDFA(dfa, 'abcbcd');
  assert.equal(res3.accepted, true, "'abcbcd' should match a(b|c)*d");

  // Non-matching strings
  const res4 = RegexCompiler.simulateDFA(dfa, 'a');
  assert.equal(res4.accepted, false, "'a' should not match a(b|c)*d");

  const res5 = RegexCompiler.simulateDFA(dfa, 'abxcd');
  assert.equal(res5.accepted, false, "'abxcd' should not match a(b|c)*d");
});

test('RegexCompiler: Syntax error handling', () => {
  assert.throws(() => {
    RegexCompiler.regexToPostfix('a(b');
  }, /Unbalanced/);

  assert.throws(() => {
    RegexCompiler.regexToPostfix('a@b');
  }, /Unexpected/);
});
