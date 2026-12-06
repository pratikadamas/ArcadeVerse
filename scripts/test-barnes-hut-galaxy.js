'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    buildQuadtree,
    computeBarnesHutForces,
    computeDirectForces,
    stepBarnesHut,
    computeTotalMass,
    createCollidingGalaxies
} = require('../assets/js/barnes-hut-galaxy.js');

test('Barnes-Hut theta = 0 matches O(N^2) direct summation exactly', () => {
    const bodies = createCollidingGalaxies(40, 12345);
    const tree = buildQuadtree(bodies);
    const opts = { G: 1.5, softeningSq: 400 };
    const bhForces = computeBarnesHutForces(bodies, tree, { theta: 0, ...opts });
    const directForces = computeDirectForces(bodies, opts);

    assert.equal(bhForces.length, directForces.length);
    for (let i = 0; i < bodies.length; i++) {
        assert.ok(
            Math.abs(bhForces[i].ax - directForces[i].ax) < 1e-10,
            `ax mismatch at body ${i}: ${bhForces[i].ax} vs ${directForces[i].ax}`
        );
        assert.ok(
            Math.abs(bhForces[i].ay - directForces[i].ay) < 1e-10,
            `ay mismatch at body ${i}: ${bhForces[i].ay} vs ${directForces[i].ay}`
        );
    }
});

test('Total mass is conserved across Leapfrog steps on 1,042 colliding galaxy bodies', () => {
    const bodies = createCollidingGalaxies(520, 2329);
    assert.equal(bodies.length, 1042);

    const initialMass = computeTotalMass(bodies);
    assert.ok(initialMass > 0);

    for (let step = 0; step < 5; step++) {
        const tree = stepBarnesHut(bodies, { dt: 0.25, theta: 0.65, G: 1.5, softeningSq: 400 });
        assert.ok(tree && tree.totalMass > 0);
    }

    const finalMass = computeTotalMass(bodies);
    assert.ok(Math.abs(finalMass - initialMass) < 1e-9);

    for (let i = 0; i < bodies.length; i++) {
        assert.ok(Number.isFinite(bodies[i].x));
        assert.ok(Number.isFinite(bodies[i].y));
        assert.ok(Number.isFinite(bodies[i].vx));
        assert.ok(Number.isFinite(bodies[i].vy));
    }
});

test('Multipole approximation (theta = 0.6) stays close to direct summation', () => {
    const bodies = createCollidingGalaxies(60, 999);
    const tree = buildQuadtree(bodies);
    const opts = { G: 1.5, softeningSq: 400 };
    const approx = computeBarnesHutForces(bodies, tree, { theta: 0.6, ...opts });
    const exact = computeDirectForces(bodies, opts);

    let maxRelErr = 0;
    for (let i = 0; i < bodies.length; i++) {
        const magExact = Math.hypot(exact[i].ax, exact[i].ay);
        if (magExact < 1e-6) continue;
        const diff = Math.hypot(approx[i].ax - exact[i].ax, approx[i].ay - exact[i].ay);
        const rel = diff / magExact;
        if (rel > maxRelErr) maxRelErr = rel;
    }
    assert.ok(maxRelErr < 0.15, `Relative error too high: ${maxRelErr}`);
});

test('No Unicode emojis in barnes-hut-galaxy JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'barnes-hut-galaxy.js'),
        path.join(__dirname, '..', 'assets', 'css', 'barnes-hut-galaxy.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
