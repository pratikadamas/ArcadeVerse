'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    chebyshevT,
    buildChebyshevCurve,
    evaluateHarmonicSpectrum
} = require('../assets/js/chebyshev-waveshaper-lab.js');

test('Chebyshev recurrence satisfies T_n(cos(t)) = cos(n*t) for n = 0..8', () => {
    const angles = [0, 0.35, 1.1, Math.PI * 0.5, 2.4, Math.PI];
    for (let n = 0; n <= 8; n++) {
        for (const t of angles) {
            const lhs = chebyshevT(n, Math.cos(t));
            const rhs = Math.cos(n * t);
            assert.ok(
                Math.abs(lhs - rhs) < 1e-11,
                `Identity failed at n=${n}, t=${t}: ${lhs} vs ${rhs}`
            );
        }
    }
});

test('buildChebyshevCurve returns Float32Array strictly clamped to [-1, 1]', () => {
    const curve = buildChebyshevCurve([1.0, 0.8, -0.6, 0.5, -0.4, 0.3, 0.2, 0.1], 512, 2.5);
    assert.ok(curve instanceof Float32Array);
    assert.equal(curve.length, 512);

    for (let i = 0; i < curve.length; i++) {
        assert.ok(Number.isFinite(curve[i]));
        assert.ok(curve[i] >= -1.0 && curve[i] <= 1.0, `Out of [-1, 1] at ${i}: ${curve[i]}`);
    }

    const spec = evaluateHarmonicSpectrum([1, 0.5, 0, 0, 0, 0, 0, 0]);
    assert.equal(spec.length, 8);
    assert.equal(spec[0].magnitude, 1);
    assert.equal(spec[1].magnitude, 0.5);
});

test('No Unicode emojis in chebyshev-waveshaper-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'chebyshev-waveshaper-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'chebyshev-waveshaper-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
