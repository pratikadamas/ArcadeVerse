'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    computeZeroCrossingRate,
    computeSpectralFlux,
    analyzeBuffer,
    generatePresetBuffer
} = require('../assets/js/mir-timbre-analyzer.js');

test('Exact Zero-Crossing Rate on alternating square, constant, and sine buffers', () => {
    const altSquare = new Float32Array([1, -1, 1, -1, 1, -1, 1, -1]);
    assert.equal(computeZeroCrossingRate(altSquare), 1.0);

    const constant = new Float32Array([0.5, 0.5, 0.5, 0.5]);
    assert.equal(computeZeroCrossingRate(constant), 0);

    const sr = 44100;
    const freq = 440;
    const len = 1024;
    const sine = new Float32Array(len);
    for (let i = 0; i < len; i++) {
        sine[i] = Math.sin((2 * Math.PI * freq * i) / sr);
    }
    const zcr = computeZeroCrossingRate(sine);
    const expected = (2 * freq) / sr;
    assert.ok(Math.abs(zcr - expected) < 0.003, `Sine ZCR ${zcr} vs expected ${expected}`);
});

test('Spectral Centroid and 85% Rolloff stay within [0, Nyquist] and track pure sine frequency', () => {
    const sr = 44100;
    const freq = 1000;
    const len = 1024;
    const sine = new Float32Array(len);
    for (let i = 0; i < len; i++) {
        sine[i] = Math.sin((2 * Math.PI * freq * i) / sr);
    }

    const res = analyzeBuffer(sine, sr, null, 1024);
    assert.ok(res.centroidHz >= 0 && res.centroidHz <= sr * 0.5);
    assert.ok(res.rolloffHz >= 0 && res.rolloffHz <= sr * 0.5);
    assert.ok(
        Math.abs(res.centroidHz - freq) < 120,
        `Pure 1000 Hz sine centroid=${res.centroidHz}`
    );
});

test('Bright synth preset shifts Centroid, Rolloff, and ZCR higher than dark preset', () => {
    const sr = 44100;
    const darkBuf = generatePresetBuffer('dark-sub', sr, 1024, 0);
    const brightBuf = generatePresetBuffer('bright-lead', sr, 1024, 0);

    const darkRes = analyzeBuffer(darkBuf, sr, null, 1024);
    const brightRes = analyzeBuffer(brightBuf, sr, darkRes.magnitudes, 1024);

    assert.ok(
        brightRes.centroidHz > darkRes.centroidHz * 2,
        `Expected bright centroid (${brightRes.centroidHz}) >> dark (${darkRes.centroidHz})`
    );
    assert.ok(
        brightRes.rolloffHz > darkRes.rolloffHz * 2,
        `Expected bright rolloff (${brightRes.rolloffHz}) >> dark (${darkRes.rolloffHz})`
    );
    assert.ok(brightRes.zcr > darkRes.zcr);
    assert.ok(brightRes.flux > 0);
    assert.equal(computeSpectralFlux(darkRes.magnitudes, darkRes.magnitudes), 0);
});

test('No Unicode emojis in mir-timbre-analyzer JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'mir-timbre-analyzer.js'),
        path.join(__dirname, '..', 'assets', 'css', 'mir-timbre-analyzer.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
