'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    snapToZeroCrossing,
    detectOnsets,
    buildSlices,
    generateDrumLoop
} = require('../assets/js/transient-beat-slicer.js');

test('snapToZeroCrossing snaps arbitrary index to nearest sign change or zero', () => {
    const buf = new Float32Array(200);
    for (let i = 0; i < buf.length; i++) {
        buf[i] = Math.sin((2 * Math.PI * i) / 40);
    }
    const snapped = snapToZeroCrossing(buf, 17, 50);
    const isZero = buf[snapped] === 0 ||
        (buf[snapped - 1] < 0 && buf[snapped] >= 0) ||
        (buf[snapped - 1] >= 0 && buf[snapped] < 0);
    assert.equal(isZero, true, `Index ${snapped} is not a zero-crossing`);
});

test('Spectral flux onset detector finds drum hits and snaps slice boundaries', () => {
    const sr = 44100;
    const loop = generateDrumLoop(sr, 120);
    const onsets = detectOnsets(loop, sr, { sensitivity: 1.2 });
    assert.ok(onsets.length >= 6, `Expected >= 6 drum hits, got ${onsets.length}`);

    const slices = buildSlices(loop, sr, { sensitivity: 1.2 });
    assert.ok(slices.length >= 6 && slices.length <= 16);

    for (const sl of slices) {
        assert.ok(sl.end > sl.start);
        const s = sl.start;
        const isZero = loop[s] === 0 ||
            (loop[s - 1] < 0 && loop[s] >= 0) ||
            (loop[s - 1] >= 0 && loop[s] < 0);
        assert.equal(isZero, true, `Slice start ${s} is not a zero-crossing`);
    }
});

test('No Unicode emojis in transient-beat-slicer JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'transient-beat-slicer.js'),
        path.join(__dirname, '..', 'assets', 'css', 'transient-beat-slicer.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
