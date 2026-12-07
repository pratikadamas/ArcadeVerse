(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadePoissonBlendingLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function clampByte(v) {
        return v < 0 ? 0 : (v > 255 ? 255 : Math.round(v));
    }

    function createPoissonSolver(targetRgba, sourceRgba, mask, width, height, opts) {
        const options = opts || {};
        const mixedGradients = Boolean(options.mixedGradients);
        const omega = options.omega != null ? options.omega : 1.0;
        const n = width * height;

        const field = new Float32Array(n * 3);
        const div = new Float32Array(n * 3);
        const interiorIndices = [];

        for (let i = 0; i < n; i++) {
            const p4 = i * 4;
            const p3 = i * 3;
            // Initialize interior with target colors (or source) and boundary strictly with target
            field[p3] = targetRgba[p4];
            field[p3 + 1] = targetRgba[p4 + 1];
            field[p3 + 2] = targetRgba[p4 + 2];
            if (mask[i] === 1) {
                interiorIndices.push(i);
            }
        }

        const neighbors = [-1, 1, -width, width];
        for (let k = 0; k < interiorIndices.length; k++) {
            const idx = interiorIndices[k];
            const x = idx % width;
            const y = (idx - x) / width;
            if (x === 0 || x === width - 1 || y === 0 || y === height - 1) continue;

            const p4 = idx * 4;
            const p3 = idx * 3;

            for (let d = 0; d < 4; d++) {
                const nIdx = idx + neighbors[d];
                const n4 = nIdx * 4;
                for (let c = 0; c < 3; c++) {
                    const gSrc = sourceRgba[p4 + c] - sourceRgba[n4 + c];
                    if (mixedGradients) {
                        const gTgt = targetRgba[p4 + c] - targetRgba[n4 + c];
                        div[p3 + c] += Math.abs(gSrc) >= Math.abs(gTgt) ? gSrc : gTgt;
                    } else {
                        div[p3 + c] += gSrc;
                    }
                }
            }
        }

        return {
            width: width,
            height: height,
            targetRgba: targetRgba,
            sourceRgba: sourceRgba,
            mask: mask,
            field: field,
            div: div,
            interiorIndices: new Int32Array(interiorIndices),
            omega: omega,
            mixedGradients: mixedGradients,
            iterations: 0
        };
    }

    function computeResidual(solver) {
        const w = solver.width;
        const h = solver.height;
        const field = solver.field;
        const div = solver.div;
        const indices = solver.interiorIndices;
        let sumSq = 0;
        let count = 0;

        for (let k = 0; k < indices.length; k++) {
            const idx = indices[k];
            const x = idx % w;
            const y = (idx - x) / w;
            if (x === 0 || x === w - 1 || y === 0 || y === h - 1) continue;

            const p3 = idx * 3;
            const l3 = (idx - 1) * 3;
            const r3 = (idx + 1) * 3;
            const u3 = (idx - w) * 3;
            const d3 = (idx + w) * 3;

            for (let c = 0; c < 3; c++) {
                const res = 4 * field[p3 + c] -
                    (field[l3 + c] + field[r3 + c] + field[u3 + c] + field[d3 + c]) -
                    div[p3 + c];
                sumSq += res * res;
                count++;
            }
        }

        return count > 0 ? Math.sqrt(sumSq / count) : 0;
    }

    function stepPoisson(solver, numIters) {
        const iters = numIters || 1;
        const w = solver.width;
        const h = solver.height;
        const field = solver.field;
        const div = solver.div;
        const indices = solver.interiorIndices;
        const omega = solver.omega;

        for (let it = 0; it < iters; it++) {
            for (let k = 0; k < indices.length; k++) {
                const idx = indices[k];
                const x = idx % w;
                const y = (idx - x) / w;
                if (x === 0 || x === w - 1 || y === 0 || y === h - 1) continue;

                const p3 = idx * 3;
                const l3 = (idx - 1) * 3;
                const r3 = (idx + 1) * 3;
                const u3 = (idx - w) * 3;
                const d3 = (idx + w) * 3;

                for (let c = 0; c < 3; c++) {
                    const gs = 0.25 * (field[l3 + c] + field[r3 + c] + field[u3 + c] + field[d3 + c] + div[p3 + c]);
                    field[p3 + c] = (1 - omega) * field[p3 + c] + omega * gs;
                }
            }
            solver.iterations++;
        }
        return computeResidual(solver);
    }

    function exportBlendedRgba(solver) {
        const n = solver.width * solver.height;
        const out = new Uint8ClampedArray(n * 4);
        const field = solver.field;
        const target = solver.targetRgba;
        const mask = solver.mask;

        for (let i = 0; i < n; i++) {
            const p4 = i * 4;
            if (mask[i] === 1) {
                const p3 = i * 3;
                out[p4] = clampByte(field[p3]);
                out[p4 + 1] = clampByte(field[p3 + 1]);
                out[p4 + 2] = clampByte(field[p3 + 2]);
            } else {
                out[p4] = target[p4];
                out[p4 + 1] = target[p4 + 1];
                out[p4 + 2] = target[p4 + 2];
            }
            out[p4 + 3] = 255;
        }
        return out;
    }

    function generateDemoScene(width, height) {
        const n = width * height;
        const target = new Uint8ClampedArray(n * 4);
        const source = new Uint8ClampedArray(n * 4);
        const mask = new Uint8Array(n);

        const cx = width * 0.5;
        const cy = height * 0.5;
        const rad = Math.min(width, height) * 0.28;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * width + x;
                const p4 = i * 4;

                // Target: warm sunset gradient
                target[p4] = clampByte(45 + (y / height) * 165);
                target[p4 + 1] = clampByte(35 + (x / width) * 75);
                target[p4 + 2] = clampByte(95 - (y / height) * 55);
                target[p4 + 3] = 255;

                // Source: cool cyan/white emblem on bright studio backdrop
                const dx = x - cx;
                const dy = y - cy;
                const d = Math.hypot(dx, dy);
                const ring = Math.sin(d * 0.35) > 0 ? 45 : -25;
                source[p4] = clampByte(165 + ring);
                source[p4 + 1] = clampByte(215 + ring * 0.6);
                source[p4 + 2] = clampByte(245);
                source[p4 + 3] = 255;

                if (d <= rad && x > 1 && x < width - 2 && y > 1 && y < height - 2) {
                    mask[i] = 1;
                }
            }
        }
        return { target: target, source: source, mask: mask };
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let solver = null;
    let residualHistory = [];
    let rafId = null;
    let running = false;

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'pbl-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Poisson Image Blending Studio');

        modalEl.innerHTML = [
            '<div class="pbl-panel">',
            '  <div class="pbl-header">',
            '    <div>',
            '      <h2 class="pbl-title">Poisson Image Blending (Gradient-Domain) Studio</h2>',
            '      <p class="pbl-subtitle">Discrete Laplacian Gauss-Seidel / SOR solver &amp; residual convergence</p>',
            '    </div>',
            '    <button type="button" class="pbl-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="pbl-controls">',
            '    <label class="pbl-control">SOR Omega: <span id="pbl-omega-val">1.40</span>',
            '      <input id="pbl-omega" type="range" min="1.0" max="1.75" step="0.05" value="1.40">',
            '    </label>',
            '    <label class="pbl-toggle"><input id="pbl-mixed" type="checkbox"> Mixed Gradients</label>',
            '    <button type="button" id="pbl-step" class="pbl-btn">Step (+10)</button>',
            '    <button type="button" id="pbl-solve" class="pbl-btn pbl-btn-accent">Auto-Solve</button>',
            '    <button type="button" id="pbl-reset" class="pbl-btn">Reset</button>',
            '  </div>',
            '  <div class="pbl-canvases">',
            '    <canvas id="pbl-canvas" width="220" height="160"></canvas>',
            '    <canvas id="pbl-res-canvas" width="260" height="160"></canvas>',
            '  </div>',
            '  <div class="pbl-stats">',
            '    <span>Iterations: <strong id="pbl-stat-iter">0</strong></span>',
            '    <span>RMS Residual: <strong id="pbl-stat-res">0.00</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const imgCanvas = modalEl.querySelector('#pbl-canvas');
        const resCanvas = modalEl.querySelector('#pbl-res-canvas');
        const omegaIn = modalEl.querySelector('#pbl-omega');
        const mixedChk = modalEl.querySelector('#pbl-mixed');

        function resetSolver() {
            running = false;
            const scene = generateDemoScene(imgCanvas.width, imgCanvas.height);
            solver = createPoissonSolver(scene.target, scene.source, scene.mask, imgCanvas.width, imgCanvas.height, {
                omega: parseFloat(omegaIn.value),
                mixedGradients: mixedChk.checked
            });
            residualHistory = [computeResidual(solver)];
            renderViews();
        }

        function renderViews() {
            const ctx = imgCanvas.getContext('2d');
            const imgData = ctx.createImageData(imgCanvas.width, imgCanvas.height);
            imgData.data.set(exportBlendedRgba(solver));
            ctx.putImageData(imgData, 0, 0);

            const rCtx = resCanvas.getContext('2d');
            const rw = resCanvas.width;
            const rh = resCanvas.height;
            rCtx.fillStyle = '#060a13';
            rCtx.fillRect(0, 0, rw, rh);

            if (residualHistory.length > 1) {
                const maxR = Math.max(1e-3, residualHistory[0]);
                rCtx.beginPath();
                for (let i = 0; i < residualHistory.length; i++) {
                    const x = (i / Math.max(1, residualHistory.length - 1)) * (rw - 16) + 8;
                    const y = rh - 10 - (residualHistory[i] / maxR) * (rh - 24);
                    if (i === 0) rCtx.moveTo(x, y);
                    else rCtx.lineTo(x, y);
                }
                rCtx.strokeStyle = '#38bdf8';
                rCtx.lineWidth = 2;
                rCtx.stroke();
            }

            modalEl.querySelector('#pbl-stat-iter').textContent = String(solver.iterations);
            modalEl.querySelector('#pbl-stat-res').textContent =
                residualHistory[residualHistory.length - 1].toFixed(2);
        }

        resetSolver();

        omegaIn.addEventListener('input', function () {
            modalEl.querySelector('#pbl-omega-val').textContent = parseFloat(omegaIn.value).toFixed(2);
            if (solver) solver.omega = parseFloat(omegaIn.value);
        });
        mixedChk.addEventListener('change', resetSolver);
        modalEl.querySelector('#pbl-reset').addEventListener('click', resetSolver);
        modalEl.querySelector('#pbl-step').addEventListener('click', function () {
            residualHistory.push(stepPoisson(solver, 10));
            renderViews();
        });
        modalEl.querySelector('#pbl-solve').addEventListener('click', function () {
            running = !running;
        });
        modalEl.querySelector('.pbl-close').addEventListener('click', closeModal);

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            if (running && solver && solver.iterations < 400) {
                residualHistory.push(stepPoisson(solver, 8));
                renderViews();
            }
            rafId = requestAnimationFrame(loop);
        }
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
    }

    function closeModal() {
        running = false;
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        createPoissonSolver: createPoissonSolver,
        computeResidual: computeResidual,
        stepPoisson: stepPoisson,
        exportBlendedRgba: exportBlendedRgba,
        generateDemoScene: generateDemoScene,
        openModal: openModal,
        closeModal: closeModal
    };
}));
