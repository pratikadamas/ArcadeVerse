'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    SPEED_OF_SOUND,
    computeImageSources,
    synthesizeRoomIr
} = require('../assets/js/ism-room-convolver.js');

test('Image-source delay times satisfy d / c and direct path matches Euclidean distance', () => {
    const room = { width: 10, depth: 8, height: 4 };
    const source = { x: 2, y: 2, z: 1.5 };
    const listener = { x: 5, y: 6, z: 1.5 };

    const sources = computeImageSources(room, source, listener, { maxOrder: 4, wallReflectivity: 0.75 });
    assert.ok(sources.length > 20);

    // Direct path: dx=3, dy=4, dz=0 => dist = 5.0 m
    const direct = sources.find((s) => s.order === 0);
    assert.ok(direct);
    assert.ok(Math.abs(direct.distance - 5.0) < 1e-9);
    assert.ok(Math.abs(direct.delaySec - 5.0 / SPEED_OF_SOUND) < 1e-12);

    for (const s of sources) {
        assert.ok(Math.abs(s.delaySec - s.distance / SPEED_OF_SOUND) < 1e-12);
    }
});

test('Reflection energy decays with order and synthesized IR is bounded in [-1, 1]', () => {
    const room = { width: 8, depth: 6, height: 3.5 };
    const source = { x: 2, y: 2, z: 1.5 };
    const listener = { x: 6, y: 4, z: 1.5 };

    const sources = computeImageSources(room, source, listener, { maxOrder: 4, wallReflectivity: 0.7 });
    const directAmp = sources.find((s) => s.order === 0).amplitude;
    const order4Max = Math.max(...sources.filter((s) => s.order === 4).map((s) => s.amplitude));
    assert.ok(order4Max < directAmp);

    const ir = synthesizeRoomIr(sources, 44100, 1.0);
    assert.ok(ir instanceof Float32Array);
    for (let i = 0; i < ir.length; i++) {
        assert.ok(Number.isFinite(ir[i]) && Math.abs(ir[i]) <= 1.0);
    }
});

test('No Unicode emojis in ism-room-convolver JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'ism-room-convolver.js'),
        path.join(__dirname, '..', 'assets', 'css', 'ism-room-convolver.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
