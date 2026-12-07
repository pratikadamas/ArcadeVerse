'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    evaluateSHBasis,
    projectEquirectangularToSH,
    evaluateDiffuseIrradiance
} = require('../assets/js/spherical-harmonics-lab.js');

test('2nd-order real SH basis functions are orthonormal over the unit sphere', () => {
    const w = 128;
    const h = 64;
    const dTheta = Math.PI / h;
    const dPhi = (2 * Math.PI) / w;
    const gram = Array.from({ length: 9 }, () => new Float64Array(9));

    for (let v = 0; v < h; v++) {
        const theta = (v + 0.5) * dTheta;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const dOmega = sinT * dTheta * dPhi;

        for (let u = 0; u < w; u++) {
            const phi = (u + 0.5) * dPhi;
            const y = evaluateSHBasis(sinT * Math.cos(phi), sinT * Math.sin(phi), cosT);
            for (let i = 0; i < 9; i++) {
                for (let j = 0; j < 9; j++) {
                    gram[i][j] += y[i] * y[j] * dOmega;
                }
            }
        }
    }

    for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 9; j++) {
            const expected = i === j ? 1.0 : 0.0;
            assert.ok(
                Math.abs(gram[i][j] - expected) < 1e-3,
                `Gram[${i}][${j}] = ${gram[i][j]} vs ${expected}`
            );
        }
    }
});

test('Constant-sky projection produces exact pi * C diffuse irradiance in all directions', () => {
    const C = [1.0, 0.5, 0.25];
    const coeffs = projectEquirectangularToSH(() => C, 96, 48);

    // Higher-order L1..L2 coefficients vanish for constant sky (within quadrature tolerance)
    for (let i = 1; i < 9; i++) {
        assert.ok(Math.abs(coeffs[i][0]) < 5e-3);
        assert.ok(Math.abs(coeffs[i][1]) < 5e-3);
        assert.ok(Math.abs(coeffs[i][2]) < 5e-3);
    }

    const normals = [
        [0, 0, 1],
        [1, 0, 0],
        [0, 1, 0],
        [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)]
    ];
    for (const [nx, ny, nz] of normals) {
        const irr = evaluateDiffuseIrradiance(coeffs, nx, ny, nz);
        assert.ok(Math.abs(irr[0] - Math.PI * C[0]) < 1e-2);
        assert.ok(Math.abs(irr[1] - Math.PI * C[1]) < 1e-2);
        assert.ok(Math.abs(irr[2] - Math.PI * C[2]) < 1e-2);
    }
});

test('No Unicode emojis in spherical-harmonics-lab JS, CSS, or test files', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const files = [
        path.join(__dirname, '..', 'assets', 'js', 'spherical-harmonics-lab.js'),
        path.join(__dirname, '..', 'assets', 'css', 'spherical-harmonics-lab.css'),
        __filename
    ];
    for (const filePath of files) {
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(emojiRegex.test(content), false, `Emoji found in ${filePath}`);
    }
});
