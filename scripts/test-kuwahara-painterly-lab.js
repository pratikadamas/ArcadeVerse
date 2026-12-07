'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    computeStructureTensor,
    applyAnisotropicKuwahara,
    generateTestScene
} = require('../assets/js/kuwahara-painterly-lab.js');

test('Structure-tensor orientation aligns along diagonal stripe contours', () => {
    const w = 48;
    const h = 48;
    const rgba = generateTestScene('diagonal', w, h);
    const tensor = computeStructureTensor(rgba, w, h);

    // Sample interior pixel near stripe edge where gradient is strong
    let maxAniso = 0;
    let bestAngle = 0;
    for (let y = 10; y < h - 10; y++) {
        for (let x = 10; x < w - 10; x++) {
            const idx = y * w + x;
            if (tensor.anisotropy[idx] > maxAniso) {
                maxAniso = tensor.anisotropy[idx];
                bestAngle = tensor.angle[idx];
            }
        }
    }

    assert.ok(maxAniso > 0.85, `Expected strong anisotropy on stripes, got ${maxAniso}`);
    // Stripes of (x + y) have tangent at -45 deg (or +135 deg), so sin(2*phi) ~ -1
    const sin2Phi = Math.sin(2 * bestAngle);
    assert.ok(
        Math.abs(sin2Phi + 1) < 0.1,
        `Expected diagonal tangent orientation (sin(2*phi) ~ -1), got ${sin2Phi}`
    );
});

test('Anisotropic Kuwahara produces bounded [0, 255] RGBA output', () => {
    const w = 40;
    const h = 40;
    const rgba = generateTestScene('swirl', w, h);
    const out = applyAnisotropicKuwahara(rgba, w, h, { radius: 3, anisotropyStrength: 1.0 });

    assert.equal(out.length, rgba.length);
    for (let i = 0; i < out.length; i += 4) {
        assert.ok(out[i] >= 0 && out[i] <= 255);
        assert.ok(out[i + 1] >= 0 && out[i + 1] <= 255);
        assert.ok(out[i + 2] >= 0 && out[i + 2] <= 255);
        assert.equal(out[i + 3], 255);
    }
});

test('No Unicode emojis in kuwahara-painterly-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'kuwahara-painterly-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'kuwahara-painterly-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
