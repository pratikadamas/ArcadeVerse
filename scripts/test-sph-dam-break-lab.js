'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    poly6Kernel,
    spikyGrad,
    computeTaitPressure,
    createSphSimulation,
    stepSph
} = require('../assets/js/sph-dam-break-lab.js');

test('2D Poly6 kernel integrates to 1 over the disk of radius h and vanishes outside h', () => {
    const h = 0.25;
    const steps = 2000;
    const dr = h / steps;
    let integral = 0;

    for (let i = 0; i < steps; i++) {
        const r = (i + 0.5) * dr;
        integral += poly6Kernel(r, h) * 2 * Math.PI * r * dr;
    }

    assert.ok(Math.abs(integral - 1) < 1e-4, `Poly6 integral=${integral}`);
    assert.equal(poly6Kernel(h, h), 0);
    assert.equal(poly6Kernel(h + 0.1, h), 0);
});

test('2D Spiky kernel gradient matches normalized 2D Spiky kernel integral = 1', () => {
    const h = 0.3;
    const steps = 2000;
    const dr = h / steps;
    // Integrate dW/dr along [r, h] to reconstruct W_spiky(r) and integrate 2*pi*r*W(r) dr
    let integral = 0;
    let wAtR = 0;

    for (let i = steps - 1; i >= 0; i--) {
        const r = (i + 0.5) * dr;
        const g = spikyGrad(r, 0, r, h);
        // g.x is dW/dr (< 0), so integrating -g.x from h inward gives W(r)
        const dW = -g.x * dr;
        integral += (wAtR + 0.5 * dW) * 2 * Math.PI * r * dr;
        wAtR += dW;
    }

    assert.ok(Math.abs(integral - 1) < 1e-3, `Spiky reconstructed integral=${integral}`);
    const outside = spikyGrad(h, 0, h, h);
    assert.equal(outside.x, 0);
    assert.equal(outside.y, 0);
});

test('Tait EOS pressure is zero below rest density and positive above rest density', () => {
    assert.equal(computeTaitPressure(900, 1000, 380, 7), 0);
    assert.equal(computeTaitPressure(1000, 1000, 380, 7), 0);
    const p1 = computeTaitPressure(1100, 1000, 380, 7);
    const p2 = computeTaitPressure(1200, 1000, 380, 7);
    assert.ok(p1 > 0);
    assert.ok(p2 > p1);
});

test('Dam gate holds fluid when closed and releases contained wave when opened', () => {
    const sim = createSphSimulation({ cols: 12, rows: 14, gateOpen: false });
    assert.ok(sim.particles.length > 100);

    for (let step = 0; step < 30; step++) {
        stepSph(sim, 0.008);
    }

    for (const p of sim.particles) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
        assert.ok(p.x >= 0 && p.x <= sim.gateX);
        assert.ok(p.y >= 0 && p.y <= sim.height);
    }

    sim.gateOpen = true;
    for (let step = 0; step < 90; step++) {
        stepSph(sim, 0.008);
    }

    let crossedGate = 0;
    for (const p of sim.particles) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
        assert.ok(p.x >= 0 && p.x <= sim.width);
        assert.ok(p.y >= 0 && p.y <= sim.height);
        if (p.x > sim.gateX) crossedGate++;
    }
    assert.ok(crossedGate > 10, `Expected particles to flow past gate, got ${crossedGate}`);
});

test('No Unicode emojis in sph-dam-break-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'sph-dam-break-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'sph-dam-break-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
