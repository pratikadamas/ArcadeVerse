'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createTapeDelayEngine,
    processStereoSample
} = require('../assets/js/multitap-tape-delay.js');

test('Exact tap-delay sample offsets for 3 playback heads on a unit impulse', () => {
    const engine = createTapeDelayEngine({
        sampleRate: 1000,
        maxDelaySec: 1.0,
        wowDepthMs: 0,
        feedback: 0,
        dryMix: 0,
        wetMix: 1.0,
        pingPong: false,
        heads: [
            { enabled: true, delayMs: 100, gain: 0.8, pan: 0 },
            { enabled: true, delayMs: 250, gain: 0.6, pan: 0 },
            { enabled: true, delayMs: 400, gain: 0.4, pan: 0 }
        ]
    });

    const outL = new Float32Array(500);
    for (let i = 0; i < 500; i++) {
        const inp = i === 0 ? 1.0 : 0.0;
        outL[i] = processStereoSample(engine, inp, inp).left;
    }

    assert.ok(outL[100] > 0.3, `Expected tap 1 at sample 100, got ${outL[100]}`);
    assert.ok(outL[250] > 0.2, `Expected tap 2 at sample 250, got ${outL[250]}`);
    assert.ok(outL[400] > 0.1, `Expected tap 3 at sample 400, got ${outL[400]}`);

    assert.equal(outL[99], 0);
    assert.equal(outL[101], 0);
    assert.equal(outL[249], 0);
    assert.equal(outL[251], 0);
});

test('Feedback saturation guarantees bounded output |y| <= 1 under high drive and feedback', () => {
    const engine = createTapeDelayEngine({
        sampleRate: 8000,
        maxDelaySec: 1.0,
        wowDepthMs: 4.0,
        wowRateHz: 1.2,
        feedback: 0.96,
        dryMix: 1.0,
        wetMix: 1.0,
        pingPong: true
    });

    for (let i = 0; i < 16000; i++) {
        const inp = Math.sin(i * 0.25) * 1.5;
        const res = processStereoSample(engine, inp, -inp);
        assert.ok(Number.isFinite(res.left) && Number.isFinite(res.right));
        assert.ok(Math.abs(res.left) <= 1.0, `Left output exceeded 1: ${res.left}`);
        assert.ok(Math.abs(res.right) <= 1.0, `Right output exceeded 1: ${res.right}`);
    }
});

test('Ping-pong cross-feedback routes left-only impulse into right channel', () => {
    const engine = createTapeDelayEngine({
        sampleRate: 1000,
        maxDelaySec: 1.0,
        wowDepthMs: 0,
        feedback: 0.7,
        dryMix: 0,
        wetMix: 1.0,
        pingPong: true,
        heads: [
            { enabled: true, delayMs: 50, gain: 0.9, pan: 0 },
            { enabled: false, delayMs: 100, gain: 0, pan: 0 },
            { enabled: false, delayMs: 150, gain: 0, pan: 0 }
        ]
    });

    const outL = [];
    const outR = [];
    for (let i = 0; i < 160; i++) {
        const res = processStereoSample(engine, i === 0 ? 1.0 : 0.0, 0.0);
        outL.push(res.left);
        outR.push(res.right);
    }

    // First echo at 50 arrives on Left; cross-fed to Right at 100
    assert.ok(outL[50] > 0.3);
    assert.equal(outR[50], 0);
    assert.ok(outR[100] > 0.1, `Expected ping-pong right echo at sample 100, got ${outR[100]}`);
});

test('No Unicode emojis in multitap-tape-delay JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'multitap-tape-delay.js'),
        path.join(__dirname, '..', 'assets', 'css', 'multitap-tape-delay.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
