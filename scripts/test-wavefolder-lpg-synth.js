'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    foldWave,
    createVactrolLpg,
    triggerVactrol,
    stepVactrolSample,
    computeFoldedSpectrum
} = require('../assets/js/wavefolder-lpg-synth.js');

test('Wavefolder satisfies odd-symmetry f(-x) = -f(x) and [-1, 1] bounding', () => {
    for (const mode of ['sine', 'triangle']) {
        for (const drive of [1.0, 2.5, 5.0]) {
            for (const x of [0.1, 0.35, 0.72, 0.99]) {
                const pos = foldWave(x, drive, 2, mode);
                const neg = foldWave(-x, drive, 2, mode);
                assert.ok(pos >= -1 && pos <= 1);
                assert.ok(neg >= -1 && neg <= 1);
                assert.ok(Math.abs(pos + neg) < 1e-10, `Symmetry failed for ${mode} x=${x}`);
            }
        }
    }
});

test('High fold drive populates upper odd harmonics while keeping even harmonics zero', () => {
    const mags = computeFoldedSpectrum(3.2, 2, 'sine');
    assert.ok(mags[2] + mags[4] > 0.15, 'Expected upper odd harmonics H3/H5');
    assert.ok(mags[1] < 1e-6 && mags[3] < 1e-6, 'Expected zero even harmonics');
});

test('Vactrol LPG envelope decays monotonically after trigger', () => {
    const lpg = createVactrolLpg({ sampleRate: 8000, decaySec: 0.25 });
    triggerVactrol(lpg, 1.0);
    let prevEnv = lpg.vactrolEnv;

    for (let i = 0; i < 1000; i++) {
        const y = stepVactrolSample(lpg, 0.5);
        assert.ok(Number.isFinite(y) && Math.abs(y) <= 1.0);
        assert.ok(lpg.vactrolEnv < prevEnv, `Expected monotonic decay at step ${i}`);
        prevEnv = lpg.vactrolEnv;
    }
});

test('No Unicode emojis in wavefolder-lpg-synth JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'wavefolder-lpg-synth.js'),
        path.join(__dirname, '..', 'assets', 'css', 'wavefolder-lpg-synth.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
