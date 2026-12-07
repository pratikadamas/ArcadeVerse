(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeKuwaharaPainterlyLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI = Math.PI;
    const PI2 = Math.PI * 2;

    function clampByte(v) {
        return v < 0 ? 0 : (v > 255 ? 255 : Math.round(v));
    }

    function computeLuminance(rgba, width, height) {
        const lum = new Float32Array(width * height);
        for (let i = 0; i < lum.length; i++) {
            const p = i * 4;
            lum[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
        }
        return lum;
    }

    function computeStructureTensor(rgba, width, height) {
        const lum = computeLuminance(rgba, width, height);
        const n = width * height;
        const E0 = new Float32Array(n);
        const F0 = new Float32Array(n);
        const G0 = new Float32Array(n);

        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                const idx = y * width + x;
                const tl = lum[idx - width - 1];
                const tc = lum[idx - width];
                const tr = lum[idx - width + 1];
                const ml = lum[idx - 1];
                const mr = lum[idx + 1];
                const bl = lum[idx + width - 1];
                const bc = lum[idx + width];
                const br = lum[idx + width + 1];

                const gx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
                const gy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);

                E0[idx] = gx * gx;
                F0[idx] = gx * gy;
                G0[idx] = gy * gy;
            }
        }

        // 3x3 box smoothing of tensor components
        const angle = new Float32Array(n);
        const anisotropy = new Float32Array(n);

        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                let sE = 0, sF = 0, sG = 0;
                for (let dy = -1; dy <= 1; dy++) {
                    const row = (y + dy) * width + x;
                    sE += E0[row - 1] + E0[row] + E0[row + 1];
                    sF += F0[row - 1] + F0[row] + F0[row + 1];
                    sG += G0[row - 1] + G0[row] + G0[row + 1];
                }
                const E = sE / 9;
                const F = sF / 9;
                const G = sG / 9;

                const disc = Math.sqrt((E - G) * (E - G) + 4 * F * F);
                const l1 = 0.5 * (E + G + disc);
                const l2 = 0.5 * (E + G - disc);

                const idx = y * width + x;
                // Tangent direction is perpendicular to dominant gradient eigenvector
                angle[idx] = 0.5 * Math.atan2(2 * F, E - G) + PI * 0.5;
                anisotropy[idx] = (l1 - l2) / (l1 + l2 + 1e-4);
            }
        }

        return { angle: angle, anisotropy: anisotropy };
    }

    function applyAnisotropicKuwahara(rgba, width, height, opts) {
        const options = opts || {};
        const radius = options.radius != null ? options.radius : 4;
        const anisoStrength = options.anisotropyStrength != null ? options.anisotropyStrength : 1.0;
        const tensor = options.tensor || computeStructureTensor(rgba, width, height);
        const out = new Uint8ClampedArray(rgba.length);

        const sumR = new Float64Array(8);
        const sumG = new Float64Array(8);
        const sumB = new Float64Array(8);
        const sumL2 = new Float64Array(8);
        const counts = new Int32Array(8);

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = y * width + x;
                const phi = tensor.angle[idx];
                const A = tensor.anisotropy[idx];
                const cosP = Math.cos(phi);
                const sinP = Math.sin(phi);
                const sx = 1 + A * anisoStrength;
                const sy = 1 / (1 + A * anisoStrength);

                sumR.fill(0);
                sumG.fill(0);
                sumB.fill(0);
                sumL2.fill(0);
                counts.fill(0);

                for (let dy = -radius; dy <= radius; dy++) {
                    const ny = y + dy;
                    if (ny < 0 || ny >= height) continue;
                    for (let dx = -radius; dx <= radius; dx++) {
                        const nx = x + dx;
                        if (nx < 0 || nx >= width) continue;

                        const u = (dx * cosP + dy * sinP) / sx;
                        const v = (-dx * sinP + dy * cosP) / sy;
                        if (u * u + v * v > radius * radius) continue;

                        const sec = Math.floor(((Math.atan2(v, u) + PI) / PI2) * 8) & 7;
                        const p = (ny * width + nx) * 4;
                        const r = rgba[p];
                        const g = rgba[p + 1];
                        const b = rgba[p + 2];
                        const l = 0.299 * r + 0.587 * g + 0.114 * b;

                        sumR[sec] += r;
                        sumG[sec] += g;
                        sumB[sec] += b;
                        sumL2[sec] += l * l;
                        counts[sec]++;
                    }
                }

                let bestSec = -1;
                let minVar = Infinity;
                for (let s = 0; s < 8; s++) {
                    const c = counts[s];
                    if (c === 0) continue;
                    const mr = sumR[s] / c;
                    const mg = sumG[s] / c;
                    const mb = sumB[s] / c;
                    const ml = 0.299 * mr + 0.587 * mg + 0.114 * mb;
                    const variance = Math.max(0, sumL2[s] / c - ml * ml);
                    if (variance < minVar) {
                        minVar = variance;
                        bestSec = s;
                    }
                }

                const outP = idx * 4;
                if (bestSec >= 0) {
                    const c = counts[bestSec];
                    out[outP] = clampByte(sumR[bestSec] / c);
                    out[outP + 1] = clampByte(sumG[bestSec] / c);
                    out[outP + 2] = clampByte(sumB[bestSec] / c);
                    out[outP + 3] = 255;
                } else {
                    out[outP] = rgba[outP];
                    out[outP + 1] = rgba[outP + 1];
                    out[outP + 2] = rgba[outP + 2];
                    out[outP + 3] = 255;
                }
            }
        }

        return out;
    }

    function generateTestScene(sceneId, width, height) {
        const rgba = new Uint8ClampedArray(width * height * 4);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const p = (y * width + x) * 4;
                let r = 20, g = 30, b = 55;
                if (sceneId === 'diagonal') {
                    const stripe = Math.sin((x + y) * 0.22) > 0 ? 1 : 0;
                    r = stripe ? 235 : 28;
                    g = stripe ? 185 : 42;
                    b = stripe ? 70 : 88;
                } else if (sceneId === 'swirl') {
                    const dx = x - width * 0.5;
                    const dy = y - height * 0.5;
                    const rad = Math.hypot(dx, dy);
                    const ang = Math.atan2(dy, dx);
                    const v = Math.sin(rad * 0.14 + ang * 3);
                    r = 128 + 110 * v;
                    g = 110 + 90 * Math.cos(rad * 0.08);
                    b = 150 - 95 * v;
                } else {
                    const d1 = Math.hypot(x - width * 0.35, y - height * 0.45);
                    const d2 = Math.hypot(x - width * 0.65, y - height * 0.55);
                    if (d1 < height * 0.28) {
                        r = 240; g = 110; b = 75;
                    } else if (d2 < height * 0.26) {
                        r = 56; g = 189; b = 248;
                    } else {
                        r = 24 + (x / width) * 40;
                        g = 36 + (y / height) * 50;
                        b = 72;
                    }
                }
                rgba[p] = clampByte(r);
                rgba[p + 1] = clampByte(g);
                rgba[p + 2] = clampByte(b);
                rgba[p + 3] = 255;
            }
        }
        return rgba;
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'kpl-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Anisotropic Kuwahara Painterly Lab');

        modalEl.innerHTML = [
            '<div class="kpl-panel">',
            '  <div class="kpl-header">',
            '    <div>',
            '      <h2 class="kpl-title">Anisotropic Kuwahara Painterly &amp; Tensor-Field Lab</h2>',
            '      <p class="kpl-subtitle">Sobel structure-tensor orientation &amp; 8-sector elliptical brush kernels</p>',
            '    </div>',
            '    <button type="button" class="kpl-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="kpl-controls">',
            '    <label class="kpl-control">Scene',
            '      <select id="kpl-scene">',
            '        <option value="swirl">Swirl Contours</option>',
            '        <option value="portrait">Geometric Shapes</option>',
            '        <option value="diagonal">Diagonal Stripes</option>',
            '      </select>',
            '    </label>',
            '    <label class="kpl-control">Brush Radius: <span id="kpl-rad-val">4</span>',
            '      <input id="kpl-rad" type="range" min="2" max="7" step="1" value="4">',
            '    </label>',
            '    <label class="kpl-control">Anisotropy: <span id="kpl-aniso-val">1.0</span>',
            '      <input id="kpl-aniso" type="range" min="0" max="2" step="0.2" value="1.0">',
            '    </label>',
            '    <label class="kpl-toggle"><input id="kpl-tensor" type="checkbox" checked> Tensor-Ellipse Overlay</label>',
            '  </div>',
            '  <div class="kpl-canvas-wrap">',
            '    <canvas id="kpl-canvas" width="320" height="200"></canvas>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#kpl-canvas');
        const ctx = canvas.getContext('2d');
        const sceneSel = modalEl.querySelector('#kpl-scene');
        const radIn = modalEl.querySelector('#kpl-rad');
        const anisoIn = modalEl.querySelector('#kpl-aniso');
        const tensorChk = modalEl.querySelector('#kpl-tensor');

        function renderFilter() {
            const w = canvas.width;
            const h = canvas.height;
            const src = generateTestScene(sceneSel.value, w, h);
            const tensor = computeStructureTensor(src, w, h);
            const filtered = applyAnisotropicKuwahara(src, w, h, {
                radius: parseInt(radIn.value, 10),
                anisotropyStrength: parseFloat(anisoIn.value),
                tensor: tensor
            });

            const imgData = ctx.createImageData(w, h);
            imgData.data.set(filtered);
            ctx.putImageData(imgData, 0, 0);

            if (tensorChk.checked) {
                ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
                ctx.lineWidth = 1;
                for (let y = 12; y < h - 12; y += 18) {
                    for (let x = 12; x < w - 12; x += 18) {
                        const idx = y * w + x;
                        const phi = tensor.angle[idx];
                        const A = tensor.anisotropy[idx];
                        ctx.save();
                        ctx.translate(x, y);
                        ctx.rotate(phi);
                        ctx.beginPath();
                        ctx.ellipse(0, 0, 6 * (1 + A * 0.6), 6 / (1 + A * 0.6), 0, 0, PI2);
                        ctx.stroke();
                        ctx.restore();
                    }
                }
            }
        }

        sceneSel.addEventListener('change', renderFilter);
        radIn.addEventListener('input', function () {
            modalEl.querySelector('#kpl-rad-val').textContent = radIn.value;
            renderFilter();
        });
        anisoIn.addEventListener('input', function () {
            modalEl.querySelector('#kpl-aniso-val').textContent = parseFloat(anisoIn.value).toFixed(1);
            renderFilter();
        });
        tensorChk.addEventListener('change', renderFilter);
        modalEl.querySelector('.kpl-close').addEventListener('click', closeModal);

        renderFilter();
    }

    function closeModal() {
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        computeStructureTensor: computeStructureTensor,
        applyAnisotropicKuwahara: applyAnisotropicKuwahara,
        generateTestScene: generateTestScene,
        openModal: openModal,
        closeModal: closeModal
    };
}));
