'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    searchAhoCorasick,
    searchRabinKarp
} = require('../assets/js/multipatt-search-lab.js');

test('Aho-Corasick and Rabin-Karp produce identical match sets on overlapping dictionary patterns', () => {
    const cases = [
        {
            text: 'ushers_she_his_hers_she',
            patterns: ['he', 'she', 'his', 'hers', 'sh', 'ers']
        },
        {
            text: 'aaaaabaabaaa',
            patterns: ['a', 'aa', 'aaa', 'aab']
        },
        {
            text: 'abracadabra_cadabra',
            patterns: ['abra', 'cad', 'ada', 'bra', 'brac']
        }
    ];

    for (const c of cases) {
        const ac = searchAhoCorasick(c.text, c.patterns);
        const rk = searchRabinKarp(c.text, c.patterns);
        assert.deepEqual(ac.matches, rk.matches);
        assert.ok(ac.matches.length > 0);
    }
});

test('Rabin-Karp with small modulus tracks hash collisions without false-positive matches', () => {
    const text = 'the_quick_brown_fox_jumps_over_the_lazy_dog_and_the_cat';
    const patterns = ['the', 'fox', 'dog', 'cat', 'owl'];

    const ac = searchAhoCorasick(text, patterns);
    const rkSmallMod = searchRabinKarp(text, patterns, { base: 257, mod: 11 });

    assert.deepEqual(rkSmallMod.matches, ac.matches);
    assert.ok(rkSmallMod.collisions > 0, `Expected collisions with mod=11, got ${rkSmallMod.collisions}`);
});

test('Aho-Corasick records failure-link jumps on mismatch transitions', () => {
    const ac = searchAhoCorasick('abacaba', ['ababc', 'bc']);
    const totalJumps = ac.steps.reduce((acc, s) => acc + s.failJumps, 0);
    assert.ok(totalJumps > 0, `Expected >0 failure-link jumps, got ${totalJumps}`);
});

test('No Unicode emojis in multipatt-search-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'multipatt-search-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'multipatt-search-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
