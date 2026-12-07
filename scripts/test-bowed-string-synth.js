'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    classifyBowRegime,
    createBowedString,
    processBowedBlock
} = require('../assets/js/bowed-string-synth.js');

test('Dual-delay-line waveguide remains bounded and finite across all bow-force regimes', () => {
    for (const force of [0.08, 0.32, 0.78]) {
        const synth = createBowedString({
            sampleRate: 22050,
            freqHz: 220,
            bowVelocity: 0.35,
            bowForce: force
        });
        const out = processBowedBlock(synth, 8000);
        let maxAbs = 0;
        for (let i = 0; i < out.length; i++) {
            assert.ok(Number.isFinite(out[i]));
            assert.ok(Math.abs(out[i]) <= 1.0);
            if (Math.abs(out[i]) > maxAbs) maxAbs = Math.abs(out[i]);
        }
        assert.ok(maxAbs > 0.01, `Expected non-silent oscillation for force=${force}`);
    }
});

test('Bow pressure transitions cleanly between airy, sustained, and scratchy regimes', () => {
    assert.equal(classifyBowRegime(0.08, 0.35), 'Airy / Flautando');
    assert.equal(classifyBowRegime(0.32, 0.35), 'Sustained Helmholtz');
    assert.equal(classifyBowRegime(0.75, 0.35), 'Scratchy / Wolf-Tone');
    assert.equal(classifyBowRegime(0.32, 0.0), 'Silent / Rest');
});

test('No Unicode emojis in bowed-string-synth JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'bowed-string-synth.js'),
        path.join(__dirname, '..', 'assets', 'css', 'bowed-string-synth.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
