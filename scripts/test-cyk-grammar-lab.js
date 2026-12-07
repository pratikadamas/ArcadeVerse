'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    isCnfGrammar,
    convertCfgToCnf,
    runCyk,
    reconstructParseTrees,
    getLeafYield,
    PRESETS
} = require('../assets/js/cyk-grammar-lab.js');

test('All built-in presets are valid CNF and accept/reject strings accurately', () => {
    for (const key of Object.keys(PRESETS)) {
        const p = PRESETS[key];
        assert.equal(isCnfGrammar(p.rules), true, `Preset ${key} is not valid CNF`);

        const validTokens = p.defaultInput.split(/\s+/);
        const resValid = runCyk(validTokens, p.start, p.rules);
        assert.equal(resValid.accepted, true, `Preset ${key} rejected its default input`);

        const trees = reconstructParseTrees(resValid, validTokens.length, 0, p.start, 10);
        assert.ok(trees.length >= 1);
        for (const tree of trees) {
            assert.deepEqual(getLeafYield(tree), validTokens);
        }
    }

    const parens = PRESETS.parens;
    assert.equal(runCyk(['(', ')', ')'], parens.start, parens.rules).accepted, false);
    assert.equal(runCyk(['(', '('], parens.start, parens.rules).accepted, false);
});

test('Ambiguous arithmetic and English PP-attachment presets produce multiple distinct parse trees', () => {
    const arith = PRESETS.arithmetic;
    const arithTokens = ['a', '+', 'a', '*', 'a'];
    const arithRes = runCyk(arithTokens, arith.start, arith.rules);
    const arithTrees = reconstructParseTrees(arithRes, arithTokens.length, 0, arith.start, 10);
    assert.equal(arithTrees.length, 2);

    const eng = PRESETS.english;
    const engTokens = ['she', 'saw', 'a', 'man', 'with', 'a', 'scope'];
    const engRes = runCyk(engTokens, eng.start, eng.rules);
    const engTrees = reconstructParseTrees(engRes, engTokens.length, 0, eng.start, 10);
    assert.equal(engTrees.length, 2);
});

test('convertCfgToCnf transforms general CFG into valid CNF preserving membership', () => {
    const cfg = {
        S: [['A'], ['a', 'B', 'c']],
        A: [['x']],
        B: [['y']]
    };
    assert.equal(isCnfGrammar(cfg), false);

    const cnf = convertCfgToCnf('S', cfg);
    assert.equal(isCnfGrammar(cnf.rules), true);
    assert.equal(runCyk(['x'], cnf.startSymbol, cnf.rules).accepted, true);
    assert.equal(runCyk(['a', 'y', 'c'], cnf.startSymbol, cnf.rules).accepted, true);
    assert.equal(runCyk(['a', 'x', 'c'], cnf.startSymbol, cnf.rules).accepted, false);
});

test('No Unicode emojis in cyk-grammar-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'cyk-grammar-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'cyk-grammar-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
