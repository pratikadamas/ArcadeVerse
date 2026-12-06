(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeSphericalHarmonicsLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI = Math.PI;
    const Y00 = 0.5 * Math.sqrt(1 / PI);
    const Y1 = Math.sqrt(3 / (4 * PI));
    const Y2_XY = 0.5 * Math.sqrt(15 / PI);
    const Y2_Z2 = 0.25 * Math.sqrt(5 / PI);
    const Y2_X2Y2 = 0.25 * Math.sqrt(15 / PI);

    const BAND_WEIGHTS = [
        PI,
        (2 * PI) / 3, (2 * PI) / 3, (2 * PI) / 3,
        PI / 4, PI / 4, PI / 4, PI / 4, PI / 4
    ];

    function evaluateSHBasis(x, y, z) {
        return [
            Y00,
            Y1 * y,
            Y1 * z,
            Y1 * x,
            Y2_XY * x * y,
            Y2_XY * y * z,
            Y2_Z2 * (3 * z * z - 1),
            Y2_XY * x * z,
            Y2_X2Y2 * (x * x - y * y)
        ];
    }

    function projectEquirectangularToSH(sampleFn, width, height) {
        const w = width || 64;
        const h = height || 32;
        const coeffs = [];
        for (let i = 0; i < 9; i++) coeffs.push([0, 0, 0]);

        const dTheta = PI / h;
        const dPhi = (2 * PI) / w;

        for (let v = 0; v < h; v++) {
            const theta = (v + 0.5) * dTheta;
            const sinT = Math.sin(theta);
            const cosT = Math.cos(theta);
            const dOmega = sinT * dTheta * dPhi;

            for (let u = 0; u < w; u++) {
                const phi = (u + 0.5) * dPhi;
                const x = sinT * Math.cos(phi);
                const y = sinT * Math.sin(phi);
                const z = cosT;

                const rgb = sampleFn(x, y, z, u, v);
                const basis = evaluateSHBasis(x, y, z);

                for (let i = 0; i < 9; i++) {
                    const bw = basis[i] * dOmega;
                    coeffs[i][0] += rgb[0] * bw;
                    coeffs[i][1] += rgb[1] * bw;
                    coeffs[i][2] += rgb[2] * bw;
                }
            }
        }
        return coeffs;
    }

    function evaluateDiffuseIrradiance(coeffs, nx, ny, nz) {
        const basis = evaluateSHBasis(nx, ny, nz);
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < 9; i++) {
            const w = BAND_WEIGHTS[i] * basis[i];
            r += coeffs[i][0] * w;
            g += coeffs[i][1] * w;
            b += coeffs[i][2] * w;
        }
        return [Math.max(0, r), Math.max(0, g), Math.max(0, b)];
    }

    function sampleSkyPreset(presetId, sunAzimuth, sunElevation, x, y, z) {
        const sx = Math.cos(sunElevation) * Math.cos(sunAzimuth);
        const sy = Math.cos(sunElevation) * Math.sin(sunAzimuth);
        const sz = Math.sin(sunElevation);
        const sunDot = Math.max(0, x * sx + y * sy + z * sz);

        if (presetId === 'overcast') {
            const up = 0.5 + 0.5 * z;
            return [0.45 + 0.35 * up, 0.52 + 0.35 * up, 0.65 + 0.3 * up];
        }
        if (presetId === 'neon') {
            const lobe1 = Math.pow(sunDot, 5) * 2.2;
            const lobe2 = Math.pow(Math.max(0, -x * sx - y * sy + z * 0.3), 4) * 1.6;
            return [
                0.08 + lobe1 * 0.2 + lobe2 * 1.0,
                0.10 + lobe1 * 0.85 + lobe2 * 0.2,
                0.18 + lobe1 * 1.0 + lobe2 * 0.75
            ];
        }
        // 'sunset'
        const skyUp = Math.max(0, z);
        const horizon = Math.pow(1 - Math.abs(z), 3);
        const sunGlow = Math.pow(sunDot, 10) * 3.0;
        return [
            0.12 + 0.45 * horizon + sunGlow * 1.0,
            0.18 + 0.28 * skyUp + 0.22 * horizon + sunGlow * 0.65,
            0.35 + 0.45 * skyUp + sunGlow * 0.25
        ];
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let rafId = null;
    let preset = 'sunset';
    let sunAz = 0.8;
    let sunEl = 0.45;
    let autoOrbit = true;

    function toneMapByte(v) {
        const mapped = v / (1 + v);
        const gamma = Math.pow(Math.max(0, mapped), 1 / 2.2);
        return Math.min(255, Math.max(0, Math.round(gamma * 255)));
    }

    function renderSkyAndProbe(skyCanvas, probeCanvas) {
        const sw = skyCanvas.width;
        const sh = skyCanvas.height;
        const sCtx = skyCanvas.getContext('2d');
        const sImg = sCtx.createImageData(sw, sh);

        const coeffs = projectEquirectangularToSH(function (x, y, z) {
            return sampleSkyPreset(preset, sunAz, sunEl, x, y, z);
        }, 48, 24);

        for (let v = 0; v < sh; v++) {
            const theta = ((v + 0.5) * PI) / sh;
            const sinT = Math.sin(theta);
            const cosT = Math.cos(theta);
            for (let u = 0; u < sw; u++) {
                const phi = ((u + 0.5) * 2 * PI) / sw;
                const rgb = sampleSkyPreset(preset, sunAz, sunEl, sinT * Math.cos(phi), sinT * Math.sin(phi), cosT);
                const p = (v * sw + u) * 4;
                sImg.data[p] = toneMapByte(rgb[0]);
                sImg.data[p + 1] = toneMapByte(rgb[1]);
                sImg.data[p + 2] = toneMapByte(rgb[2]);
                sImg.data[p + 3] = 255;
            }
        }
        sCtx.putImageData(sImg, 0, 0);

        const pw = probeCanvas.width;
        const ph = probeCanvas.height;
        const pCtx = probeCanvas.getContext('2d');
        const pImg = pCtx.createImageData(pw, ph);
        const cx = pw * 0.5;
        const cy = ph * 0.5;
        const rad = Math.min(pw, ph) * 0.42;

        for (let y = 0; y < ph; y++) {
            for (let x = 0; x < pw; x++) {
                const dx = (x - cx) / rad;
                const dy = (cy - y) / rad;
                const r2 = dx * dx + dy * dy;
                const p = (y * pw + x) * 4;
                if (r2 > 1) {
                    pImg.data[p] = 6;
                    pImg.data[p + 1] = 10;
                    pImg.data[p + 2] = 19;
                    pImg.data[p + 3] = 255;
                } else {
                    const nz = Math.sqrt(1 - r2);
                    const irr = evaluateDiffuseIrradiance(coeffs, dx, dy, nz);
                    pImg.data[p] = toneMapByte(irr[0] / PI);
                    pImg.data[p + 1] = toneMapByte(irr[1] / PI);
                    pImg.data[p + 2] = toneMapByte(irr[2] / PI);
                    pImg.data[p + 3] = 255;
                }
            }
        }
        pCtx.putImageData(pImg, 0, 0);

        if (modalEl) {
            modalEl.querySelector('#shl-stat-l0').textContent =
                coeffs[0].map(function (c) { return c.toFixed(2); }).join(', ');
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'shl-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Spherical Harmonics Irradiance Baker');

        modalEl.innerHTML = [
            '<div class="shl-panel">',
            '  <div class="shl-header">',
            '    <div>',
            '      <h2 class="shl-title">2nd-Order Spherical Harmonics (SH) Irradiance Baker</h2>',
            '      <p class="shl-subtitle">9-coefficient L0..L2 projection &amp; real-time diffuse probe shading</p>',
            '    </div>',
            '    <button type="button" class="shl-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="shl-controls">',
            '    <label class="shl-control">Sky',
            '      <select id="shl-preset">',
            '        <option value="sunset">Golden Sunset</option>',
            '        <option value="neon">Neon Dual-Lobe</option>',
            '        <option value="overcast">Overcast Studio</option>',
            '      </select>',
            '    </label>',
            '    <label class="shl-control">Azimuth <input id="shl-az" type="range" min="0" max="6.28" step="0.05" value="0.80"></label>',
            '    <label class="shl-control">Elevation <input id="shl-el" type="range" min="-0.4" max="1.4" step="0.05" value="0.45"></label>',
            '    <label class="shl-toggle"><input id="shl-orbit" type="checkbox" checked> Auto-Orbit Sun</label>',
            '  </div>',
            '  <div class="shl-canvases">',
            '    <canvas id="shl-sky-canvas" width="240" height="140"></canvas>',
            '    <canvas id="shl-probe-canvas" width="180" height="180"></canvas>',
            '  </div>',
            '  <div class="shl-stats">',
            '    <span>L0 (Ambient RGB): <strong id="shl-stat-l0">0, 0, 0</strong></span>',
            '    <span>Basis: <strong>9 Real SH (L0..L2)</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const skyCanvas = modalEl.querySelector('#shl-sky-canvas');
        const probeCanvas = modalEl.querySelector('#shl-probe-canvas');
        const presetSel = modalEl.querySelector('#shl-preset');
        const azIn = modalEl.querySelector('#shl-az');
        const elIn = modalEl.querySelector('#shl-el');
        const orbitChk = modalEl.querySelector('#shl-orbit');

        presetSel.addEventListener('change', function () { preset = presetSel.value; });
        azIn.addEventListener('input', function () { sunAz = parseFloat(azIn.value); });
        elIn.addEventListener('input', function () { sunEl = parseFloat(elIn.value); });
        orbitChk.addEventListener('change', function () { autoOrbit = orbitChk.checked; });
        modalEl.querySelector('.shl-close').addEventListener('click', closeModal);

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            if (autoOrbit) {
                sunAz = (sunAz + 0.025) % (2 * PI);
                azIn.value = sunAz.toFixed(2);
            }
            renderSkyAndProbe(skyCanvas, probeCanvas);
            rafId = requestAnimationFrame(loop);
        }

        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
    }

    function closeModal() {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        evaluateSHBasis: evaluateSHBasis,
        projectEquirectangularToSH: projectEquirectangularToSH,
        evaluateDiffuseIrradiance: evaluateDiffuseIrradiance,
        sampleSkyPreset: sampleSkyPreset,
        openModal: openModal,
        closeModal: closeModal
    };
}));
