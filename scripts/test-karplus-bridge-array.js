'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createStringArray,
    pluckString,
    processBlock,
    computeTotalEnergy,
    computeStringEnergy
} = require('../assets/js/karplus-bridge-array.js');

test('Bridge-coupled waveguide energy decays stably with bounded output', () => {
    const arr = createStringArray({ sampleRate: 22050, decay: 0.994, damping: 0.22, coupling: 0.12 });
    pluckString(arr, 0, 0.95, 0.24);
    pluckString(arr, 2, 0.85, 0.30);

    const e0 = computeTotalEnergy(arr);
    assert.ok(e0 > 0);

    const block1 = processBlock(arr, 22050);
    for (let i = 0; i < block1.length; i++) {
        assert.ok(Number.isFinite(block1[i]));
        assert.ok(Math.abs(block1[i]) <= 1.0);
    }
    const e1 = computeTotalEnergy(arr);

    const block2 = processBlock(arr, 22050);
    for (let i = 0; i < block2.length; i++) {
        assert.ok(Number.isFinite(block2[i]));
        assert.ok(Math.abs(block2[i]) <= 1.0);
    }
    const e2 = computeTotalEnergy(arr);

    assert.ok(e1 < e0, `Expected energy decay e1 (${e1}) < e0 (${e0})`);
    assert.ok(e2 < e1, `Expected energy decay e2 (${e2}) < e1 (${e1})`);
});

test('Shared bridge admittance excites sympathetic resonance in unplucked neighbor strings', () => {
    const uncoupled = createStringArray({ sampleRate: 22050, coupling: 0.0 });
    pluckString(uncoupled, 0, 0.95);
    processBlock(uncoupled, 4000);
    assert.equal(computeStringEnergy(uncoupled, 5), 0);

    const coupled = createStringArray({ sampleRate: 22050, coupling: 0.12 });
    pluckString(coupled, 0, 0.95);
    processBlock(coupled, 4000);
    const sympEnergy = computeStringEnergy(coupled, 5);
    assert.ok(sympEnergy > 1e-4, `Expected sympathetic energy in E4 string, got ${sympEnergy}`);
});

test('No Unicode emojis in karplus-bridge-array JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'karplus-bridge-array.js'),
        path.join(__dirname, '..', 'assets', 'css', 'karplus-bridge-array.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
