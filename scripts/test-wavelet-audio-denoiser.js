'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    dwt1d,
    idwt1d,
    denoiseSignal,
    computeSnrDb,
    generateNoisyTestSignal
} = require('../assets/js/wavelet-audio-denoiser.js');

test('Multi-level Haar and Daubechies-4 DWT/IDWT achieve perfect reconstruction (max |err| < 1e-9)', () => {
    const { noisy } = generateNoisyTestSignal(512, 0.15);

    for (const filterName of ['haar', 'db4']) {
        const decomp = dwt1d(noisy, 4, filterName);
        const recon = idwt1d(decomp, filterName);
        assert.equal(recon.length, noisy.length);

        let maxErr = 0;
        for (let i = 0; i < noisy.length; i++) {
            const err = Math.abs(recon[i] - noisy[i]);
            if (err > maxErr) maxErr = err;
        }
        assert.ok(maxErr < 1e-9, `${filterName} reconstruction error too high: ${maxErr}`);
    }
});

test('Soft VisuShrink thresholding improves SNR on noisy sine signal', () => {
    const { clean, noisy } = generateNoisyTestSignal(1024, 0.22);
    const inSnr = computeSnrDb(clean, noisy);

    const res = denoiseSignal(noisy, { levels: 4, filterName: 'db4', mode: 'soft', thresholdScale: 1.0 });
    const outSnr = computeSnrDb(clean, res.denoised);

    assert.ok(
        outSnr > inSnr + 3.0,
        `Expected >3 dB SNR improvement, got in=${inSnr.toFixed(2)} dB, out=${outSnr.toFixed(2)} dB`
    );
});

test('No Unicode emojis in wavelet-audio-denoiser JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'wavelet-audio-denoiser.js'),
        path.join(__dirname, '..', 'assets', 'css', 'wavelet-audio-denoiser.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
