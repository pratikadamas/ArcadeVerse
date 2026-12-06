'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createZdfLadder,
    processSample,
    computeFrequencyResponseDb,
    computeClosedLoopPolesZ
} = require('../assets/js/zdf-ladder-filter.js');

test('4-pole ZDF ladder exhibits -24 dB/oct stopband rolloff in both analytical and time-domain response', () => {
    const sr = 96000;
    const fc = 500;

    // Analytical check: 2000 Hz -> 4000 Hz (1 octave in stopband)
    const db2k = computeFrequencyResponseDb(fc, 0, sr, 2000);
    const db4k = computeFrequencyResponseDb(fc, 0, sr, 4000);
    const slopeDb = db4k - db2k;
    assert.ok(
        slopeDb < -22.5 && slopeDb > -25.5,
        `Expected ~ -24 dB/oct analytical slope, got ${slopeDb}`
    );

    // Time-domain sine-wave attenuation check
    function measureSteadyRms(freqHz) {
        const filter = createZdfLadder({ sampleRate: sr, cutoffHz: fc, resonance: 0, drive: 0.25 });
        let sumSq = 0;
        const total = 8000;
        const steadyStart = 4000;
        for (let i = 0; i < total; i++) {
            const x = 0.01 * Math.sin((2 * Math.PI * freqHz * i) / sr);
            const y = processSample(filter, x);
            if (i >= steadyStart) sumSq += y * y;
        }
        return Math.sqrt(sumSq / (total - steadyStart));
    }

    const rms2k = measureSteadyRms(2000);
    const rms4k = measureSteadyRms(4000);
    const tdSlope = 20 * Math.log10(rms4k / rms2k);
    assert.ok(
        tdSlope < -22.5 && tdSlope > -25.5,
        `Expected ~ -24 dB/oct time-domain slope, got ${tdSlope}`
    );
});

test('ZDF ladder sustains bounded self-oscillation at k = 4', () => {
    const sr = 44100;
    const filter = createZdfLadder({ sampleRate: sr, cutoffHz: 880, resonance: 4.0, drive: 1.0 });

    let maxAbs = 0;
    let tailPeak = 0;

    for (let i = 0; i < 4000; i++) {
        const x = i === 0 ? 0.5 : 0;
        const y = processSample(filter, x);
        assert.ok(Number.isFinite(y), `Non-finite output at sample ${i}`);
        const a = Math.abs(y);
        if (a > maxAbs) maxAbs = a;
        if (i >= 2500 && a > tailPeak) tailPeak = a;
    }

    assert.ok(maxAbs < 1.5, `Self-oscillation exceeded bound: maxAbs=${maxAbs}`);
    assert.ok(tailPeak > 0.005, `Self-oscillation decayed prematurely: tailPeak=${tailPeak}`);
});

test('Closed-loop Z-plane poles stay inside unit circle for k < 4 and reach |z| = 1 at k = 4', () => {
    const stablePoles = computeClosedLoopPolesZ(1000, 2.5, 44100);
    for (const p of stablePoles) {
        const r = Math.hypot(p.re, p.im);
        assert.ok(r < 1.0, `Expected |z| < 1 for k=2.5, got ${r}`);
    }

    const critPoles = computeClosedLoopPolesZ(1000, 4.0, 44100);
    const maxR = Math.max(...critPoles.map((p) => Math.hypot(p.re, p.im)));
    assert.ok(Math.abs(maxR - 1.0) < 1e-6, `Expected dominant pole |z| = 1 at k=4, got ${maxR}`);
});

test('No Unicode emojis in zdf-ladder-filter JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'zdf-ladder-filter.js'),
        path.join(__dirname, '..', 'assets', 'css', 'zdf-ladder-filter.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
