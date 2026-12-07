'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createPersistentSegTree } = require('../assets/js/persistent-segtree-lab.js');

test('Historical versions remain immutable across point updates and branches', () => {
    const base = [3, 1, 4, 1, 5, 9, 2, 6];
    const pst = createPersistentSegTree(base);

    const v1 = pst.update(0, 2, 10); // [3, 1, 10, 1, 5, 9, 2, 6]
    const v2 = pst.update(v1, 5, 0); // [3, 1, 10, 1, 5, 0, 2, 6]
    const v3 = pst.update(0, 0, 99); // Branch from v0: [99, 1, 4, 1, 5, 9, 2, 6]

    assert.equal(pst.rangeQuery(0, 0, 7), 31);
    assert.equal(pst.rangeQuery(v1, 0, 7), 37);
    assert.equal(pst.rangeQuery(v2, 0, 7), 28);
    assert.equal(pst.rangeQuery(v3, 0, 7), 127);

    // Exhaustive [l, r] check on v0 and v2
    const expectedV2 = [3, 1, 10, 1, 5, 0, 2, 6];
    for (let l = 0; l < 8; l++) {
        for (let r = l; r < 8; r++) {
            let sum0 = 0;
            let sum2 = 0;
            for (let k = l; k <= r; k++) {
                sum0 += base[k];
                sum2 += expectedV2[k];
            }
            assert.equal(pst.rangeQuery(0, l, r), sum0);
            assert.equal(pst.rangeQuery(v2, l, r), sum2);
        }
    }
});

test('Path-copying allocates exactly O(log N) new nodes per update', () => {
    const pst = createPersistentSegTree([1, 2, 3, 4, 5, 6, 7, 8]);
    const v1 = pst.update(0, 3, 42);
    const spine = pst.getVersionSpine(v1);

    assert.equal(spine.newlyAllocated.size, 4); // depth 0,1,2,3 for N=8
    assert.ok(spine.shared.size > 0);
});

test('kthOrder finds K-th order statistic between two persistent frequency versions', () => {
    const pst = createPersistentSegTree([0, 0, 0, 0, 0, 0, 0, 0]);
    const v1 = pst.update(0, 5, 1);
    const v2 = pst.update(v1, 2, 1);
    const v3 = pst.update(v2, 6, 1);

    assert.equal(pst.kthOrder(0, v3, 1), 2);
    assert.equal(pst.kthOrder(0, v3, 2), 5);
    assert.equal(pst.kthOrder(0, v3, 3), 6);
});

test('No Unicode emojis in persistent-segtree-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'persistent-segtree-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'persistent-segtree-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
