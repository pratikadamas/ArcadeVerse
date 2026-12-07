'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    createPoissonSolver,
    computeResidual,
    stepPoisson,
    exportBlendedRgba,
    generateDemoScene
} = require('../assets/js/poisson-blending-lab.js');

test('Dirichlet boundary pixels outside mask remain identical to target', () => {
    const w = 40;
    const h = 40;
    const scene = generateDemoScene(w, h);
    const solver = createPoissonSolver(scene.target, scene.source, scene.mask, w, h, { omega: 1.4 });

    stepPoisson(solver, 60);
    const out = exportBlendedRgba(solver);

    for (let i = 0; i < w * h; i++) {
        if (scene.mask[i] === 0) {
            const p4 = i * 4;
            assert.equal(out[p4], scene.target[p4]);
            assert.equal(out[p4 + 1], scene.target[p4 + 1]);
            assert.equal(out[p4 + 2], scene.target[p4 + 2]);
            assert.equal(out[p4 + 3], 255);
        }
    }
});

test('Gauss-Seidel Poisson solver exhibits monotonic residual decay', () => {
    const w = 36;
    const h = 36;
    const scene = generateDemoScene(w, h);
    const solver = createPoissonSolver(scene.target, scene.source, scene.mask, w, h, { omega: 1.0 });

    const r0 = computeResidual(solver);
    const r1 = stepPoisson(solver, 5);
    const r2 = stepPoisson(solver, 10);
    const r3 = stepPoisson(solver, 20);

    assert.ok(r0 > 0);
    assert.ok(r1 < r0, `Expected r1 (${r1}) < r0 (${r0})`);
    assert.ok(r2 < r1, `Expected r2 (${r2}) < r1 (${r1})`);
    assert.ok(r3 < r2, `Expected r3 (${r3}) < r2 (${r2})`);
});

test('No Unicode emojis in poisson-blending-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'poisson-blending-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'poisson-blending-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
