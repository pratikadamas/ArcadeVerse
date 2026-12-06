'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createCqtKernelBank,
    computeCqt,
    computeChroma,
    findTopPeaks
} = require('../assets/js/cqt-musical-spectrogram.js');

test('CQT kernel bank generates exact logarithmic bin center frequencies f_k = f_0 * 2^(k/B)', () => {
    const f0 = 65.40639132514966; // C2
    for (const B of [12, 24]) {
        const bank = createCqtKernelBank({ fMin: f0, binsPerOctave: B, octaves: 4, maxWindowSize: 2048 });
        assert.equal(bank.totalBins, 4 * B);
        for (let k = 0; k < bank.totalBins; k++) {
            const expected = f0 * Math.pow(2, k / B);
            assert.ok(
                Math.abs(bank.kernels[k].freqHz - expected) < 1e-9,
                `Bin ${k} (B=${B}): ${bank.kernels[k].freqHz} vs ${expected}`
            );
        }
    }
});

test('CQT resolves A4 (440 Hz) and C-major chord semitone peaks accurately', () => {
    const sr = 44100;
    const bank = createCqtKernelBank({
        sampleRate: sr,
        fMin: 130.81278265, // C3
        binsPerOctave: 12,
        octaves: 4,
        maxWindowSize: 4096
    });

    // 1. Pure A4 (440 Hz)
    const a4Buf = new Float32Array(4096);
    for (let i = 0; i < a4Buf.length; i++) {
        a4Buf[i] = Math.sin((2 * Math.PI * 440 * i) / sr);
    }
    const magsA4 = computeCqt(bank, a4Buf);
    const peaksA4 = findTopPeaks(bank, magsA4, 3);
    assert.ok(peaksA4.length >= 1);
    assert.equal(peaksA4[0].noteName, 'A4');

    // 2. Chord: E3 (164.81 Hz), G3 (196.00 Hz), C4 (261.63 Hz)
    const chordBuf = new Float32Array(4096);
    const freqs = [164.813778, 195.997718, 261.625565];
    for (let i = 0; i < chordBuf.length; i++) {
        let s = 0;
        for (const f of freqs) s += Math.sin((2 * Math.PI * f * i) / sr);
        chordBuf[i] = s / freqs.length;
    }
    const magsChord = computeCqt(bank, chordBuf);
    const peaksChord = findTopPeaks(bank, magsChord, 5);
    const detectedNotes = new Set(peaksChord.map((p) => p.noteName));

    assert.ok(detectedNotes.has('E3'), `Missing E3 in ${Array.from(detectedNotes)}`);
    assert.ok(detectedNotes.has('G3'), `Missing G3 in ${Array.from(detectedNotes)}`);
    assert.ok(detectedNotes.has('C4'), `Missing C4 in ${Array.from(detectedNotes)}`);

    const chroma = computeChroma(bank, magsChord);
    assert.equal(chroma.length, 12);
    const maxChroma = Math.max(...chroma);
    assert.ok(Math.abs(maxChroma - 1.0) < 1e-6);
});

test('No Unicode emojis in cqt-musical-spectrogram JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'cqt-musical-spectrogram.js'),
        path.join(__dirname, '..', 'assets', 'css', 'cqt-musical-spectrogram.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
