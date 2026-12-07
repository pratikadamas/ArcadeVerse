'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    gaussianEnvelope,
    createShepardBank,
    computePartials,
    stepShepardPhase,
    synthesizeBlock
} = require('../assets/js/shepard-risset-studio.js');

test('Gaussian spectral envelope is symmetric around u = 0.5 and peaks at 1', () => {
    const sigma = 0.14;
    assert.equal(gaussianEnvelope(0.5, sigma), 1.0);

    const offsets = [0.05, 0.12, 0.25, 0.38, 0.49];
    for (const d of offsets) {
        const left = gaussianEnvelope(0.5 - d, sigma);
        const right = gaussianEnvelope(0.5 + d, sigma);
        assert.ok(Math.abs(left - right) < 1e-12, `Asymmetry at d=${d}: ${left} vs ${right}`);
    }

    // Edge attenuation prevents octave-wrap clicks
    assert.ok(gaussianEnvelope(0, sigma) < 0.003);
    assert.ok(gaussianEnvelope(1, sigma) < 0.003);
});

test('Octave-wrapping continuity and exact 2:1 octave spacing across partials', () => {
    const bank = createShepardBank({ numPartials: 8, baseFreqHz: 27.5, sigma: 0.14, phase: 0.35 });
    const partials = computePartials(bank);
    const freqs = partials.map((p) => p.freqHz).sort((a, b) => a - b);

    for (let i = 1; i < freqs.length; i++) {
        const ratio = freqs[i] / freqs[i - 1];
        assert.ok(Math.abs(ratio - 2.0) < 1e-9, `Expected 2:1 octave ratio, got ${ratio}`);
    }

    // Sweeping 1 full octave wraps back to identical partial distribution
    const bankA = createShepardBank({ numPartials: 8, speedOctPerSec: 1.0, phase: 0 });
    const pStart = computePartials(bankA).map((p) => p.freqHz).sort((a, b) => a - b);
    stepShepardPhase(bankA, 1.0);
    const pWrap = computePartials(bankA).map((p) => p.freqHz).sort((a, b) => a - b);

    for (let i = 0; i < pStart.length; i++) {
        assert.ok(Math.abs(pStart[i] - pWrap[i]) < 1e-9);
    }
});

test('Audio synthesis across octave-wrap boundary is click-free and bounded', () => {
    const bank = createShepardBank({
        numPartials: 8,
        baseFreqHz: 27.5,
        sigma: 0.14,
        speedOctPerSec: 0.4,
        direction: 1,
        phase: 0.99
    });

    const block = synthesizeBlock(bank, 4096, 44100);
    let maxJump = 0;
    for (let i = 1; i < block.length; i++) {
        assert.ok(Number.isFinite(block[i]));
        assert.ok(Math.abs(block[i]) <= 1.0);
        const jump = Math.abs(block[i] - block[i - 1]);
        if (jump > maxJump) maxJump = jump;
    }

    assert.ok(maxJump < 0.35, `Detected potential wrap click: maxJump=${maxJump}`);
});

test('No Unicode emojis in shepard-risset-studio JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'shepard-risset-studio.js'),
        path.join(__dirname, '..', 'assets', 'css', 'shepard-risset-studio.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
