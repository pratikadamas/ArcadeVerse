'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    buildMerkleTree,
    getProof,
    verifyProof,
    diffMerkleTrees
} = require('../assets/js/merkle-tree-lab.js');

test('Merkle tree produces deterministic roots and valid inclusion proofs for every leaf', () => {
    const leaves = ['block-0', 'block-1', 'block-2', 'block-3', 'block-4'];
    for (const algo of ['sha256', 'fnv1a']) {
        const treeA = buildMerkleTree(leaves, algo);
        const treeB = buildMerkleTree(leaves, algo);
        assert.equal(treeA.root, treeB.root);

        for (let i = 0; i < leaves.length; i++) {
            const proof = getProof(treeA, i);
            assert.equal(verifyProof(leaves[i], proof, treeA.root, algo), true);
            assert.equal(verifyProof(leaves[i] + '!', proof, treeA.root, algo), false);
        }
    }
});

test('Tampered sibling proofs are rejected and diffMerkleTrees marks root path', () => {
    const leaves = ['a', 'b', 'c', 'd'];
    const tree = buildMerkleTree(leaves, 'sha256');
    const proof = getProof(tree, 1);

    // Tamper with a sibling hash in the proof
    const tamperedProof = proof.map((p, idx) => (idx === 0 ? { ...p, hash: 'deadbeef'.repeat(8) } : p));
    assert.equal(verifyProof('b', tamperedProof, tree.root, 'sha256'), false);

    // Tamper with leaf 2 and verify diff path reaches root
    const tamperedTree = buildMerkleTree(['a', 'b', 'c-tampered', 'd'], 'sha256');
    const diff = diffMerkleTrees(tree, tamperedTree);
    assert.equal(diff.has('0:2'), true);
    assert.equal(diff.has('1:1'), true);
    assert.equal(diff.has('2:0'), true);
    assert.equal(diff.size, 3);
});

test('No Unicode emojis in merkle-tree-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'merkle-tree-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'merkle-tree-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
