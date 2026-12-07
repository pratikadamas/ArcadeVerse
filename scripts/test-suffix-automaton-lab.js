'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createSuffixAutomaton,
    computeEndposCounts,
    countDistinctSubstrings,
    containsSubstring
} = require('../assets/js/suffix-automaton-lab.js');

function bruteForceDistinctCount(s) {
    const set = new Set();
    for (let i = 0; i < s.length; i++) {
        for (let j = i + 1; j <= s.length; j++) {
            set.add(s.slice(i, j));
        }
    }
    return set;
}

test('SAM distinct-substring count matches brute-force Set across edge cases', () => {
    const cases = ['', 'a', 'aaaa', 'abcbc', 'abacaba', 'mississippi', 'abcdef'];
    for (const s of cases) {
        const sam = createSuffixAutomaton(s);
        const expectedSet = bruteForceDistinctCount(s);
        assert.equal(
            countDistinctSubstrings(sam),
            expectedSet.size,
            `Mismatch on "${s}": SAM=${countDistinctSubstrings(sam)} vs Set=${expectedSet.size}`
        );

        for (const sub of expectedSet) {
            assert.equal(containsSubstring(sam, sub), true);
        }
        assert.equal(containsSubstring(sam, s + 'z'), false);
    }
});

test('SAM endpos counts propagate cleanly from terminal/non-clone states', () => {
    const sam = createSuffixAutomaton('ababa');
    const counts = computeEndposCounts(sam);
    assert.equal(counts.length, sam.states.length);
    for (let v = 1; v < counts.length; v++) {
        assert.ok(counts[v] >= 1, `Expected positive endpos count for state ${v}`);
    }
});

test('No Unicode emojis in suffix-automaton-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'suffix-automaton-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'suffix-automaton-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
