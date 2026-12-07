'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    encodeFoa2D,
    rotateFoa2D,
    computeFoaEnergy,
    decodeVirtualMic,
    decodeSpeakerArray
} = require('../assets/js/ambisonics-2d-panner.js');

test('2D FOA soundfield rotation preserves W^2 + X^2 + Y^2 energy invariant', () => {
    const signal = 0.85;
    const expectedEnergy = 1.5 * signal * signal;

    for (const az of [0, 0.7, Math.PI * 0.5, -1.9, Math.PI]) {
        const foa = encodeFoa2D(signal, az);
        assert.ok(Math.abs(computeFoaEnergy(foa) - expectedEnergy) < 1e-12);

        for (const yaw of [-2.4, -0.5, 1.1, 2.8]) {
            const rotated = rotateFoa2D(foa, yaw);
            assert.ok(
                Math.abs(computeFoaEnergy(rotated) - expectedEnergy) < 1e-12,
                `Energy drifted after rotation yaw=${yaw}`
            );
            assert.equal(rotated.W, foa.W);
        }
    }
});

test('Virtual cardioid microphone steers accurately and nulls opposite direction', () => {
    const az = Math.PI / 3;
    const foa = encodeFoa2D(1.0, az);

    const onAxis = decodeVirtualMic(foa, az, 0.5);
    const opposite = decodeVirtualMic(foa, az + Math.PI, 0.5);

    assert.ok(Math.abs(onAxis - 1.0) < 1e-12, `Expected 1.0 on-axis, got ${onAxis}`);
    assert.ok(Math.abs(opposite) < 1e-12, `Expected 0.0 at cardioid null, got ${opposite}`);

    const quad = decodeSpeakerArray(foa, [-Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4], 0.5);
    assert.equal(quad.length, 4);
    assert.ok(quad[1] > quad[0]); // +45 deg speaker closer to +60 deg source than -45 deg speaker
});

test('No Unicode emojis in ambisonics-2d-panner JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'ambisonics-2d-panner.js'),
        path.join(__dirname, '..', 'assets', 'css', 'ambisonics-2d-panner.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
