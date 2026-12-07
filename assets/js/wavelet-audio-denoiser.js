(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeWaveletAudioDenoiser = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const INV_SQRT2 = Math.SQRT1_2;
    const S3 = Math.sqrt(3);
    const D4_DENOM = 4 * Math.SQRT2;

    const FILTERS = {
        haar: {
            h: [INV_SQRT2, INV_SQRT2],
            g: [INV_SQRT2, -INV_SQRT2]
        },
        db4: {
            h: [(1 + S3) / D4_DENOM, (3 + S3) / D4_DENOM, (3 - S3) / D4_DENOM, (1 - S3) / D4_DENOM],
            g: [(1 - S3) / D4_DENOM, -(3 - S3) / D4_DENOM, (3 + S3) / D4_DENOM, -(1 + S3) / D4_DENOM]
        }
    };

    function getFilter(name) {
        return FILTERS[name] || FILTERS.db4;
    }

    function dwt1dLevel(signal, filterName) {
        const n = signal.length;
        const half = n >> 1;
        const f = getFilter(filterName);
        const h = f.h;
        const g = f.g;
        const L = h.length;

        const approx = new Float64Array(half);
        const detail = new Float64Array(half);

        for (let k = 0; k < half; k++) {
            let sa = 0;
            let sd = 0;
            const base = 2 * k;
            for (let m = 0; m < L; m++) {
                const idx = (base + m) % n;
                const x = signal[idx];
                sa += h[m] * x;
                sd += g[m] * x;
            }
            approx[k] = sa;
            detail[k] = sd;
        }
        return { approx: approx, detail: detail };
    }

    function idwt1dLevel(approx, detail, filterName) {
        const half = approx.length;
        const n = half * 2;
        const f = getFilter(filterName);
        const h = f.h;
        const g = f.g;
        const L = h.length;

        const out = new Float64Array(n);
        for (let k = 0; k < half; k++) {
            const a = approx[k];
            const d = detail[k];
            const base = 2 * k;
            for (let m = 0; m < L; m++) {
                const idx = (base + m) % n;
                out[idx] += h[m] * a + g[m] * d;
            }
        }
        return out;
    }

    function dwt1d(signal, levels, filterName) {
        const details = [];
        let current = Float64Array.from(signal);
        for (let l = 0; l < levels; l++) {
            if (current.length < 4) break;
            const res = dwt1dLevel(current, filterName);
            details.push(res.detail);
            current = res.approx;
        }
        return { approx: current, details: details, filterName: filterName || 'db4' };
    }

    function idwt1d(decomp, filterName) {
        const fname = filterName || decomp.filterName || 'db4';
        let current = Float64Array.from(decomp.approx);
        for (let l = decomp.details.length - 1; l >= 0; l--) {
            current = idwt1dLevel(current, decomp.details[l], fname);
        }
        return current;
    }

    function estimateNoiseSigma(detail) {
        const absVals = Array.from(detail, function (v) { return Math.abs(v); });
        absVals.sort(function (a, b) { return a - b; });
        const mid = absVals[absVals.length >> 1] || 0;
        return mid / 0.6745;
    }

    function applyThreshold(arr, lambda, mode) {
        const out = new Float64Array(arr.length);
        for (let i = 0; i < arr.length; i++) {
            const v = arr[i];
            const av = Math.abs(v);
            if (mode === 'hard') {
                out[i] = av >= lambda ? v : 0;
            } else {
                out[i] = av > lambda ? (v > 0 ? av - lambda : -(av - lambda)) : 0;
            }
        }
        return out;
    }

    function denoiseSignal(signal, opts) {
        const options = opts || {};
        const levels = options.levels || 4;
        const filterName = options.filterName || 'db4';
        const mode = options.mode || 'soft';
        const thresholdScale = options.thresholdScale != null ? options.thresholdScale : 1.0;

        const decomp = dwt1d(signal, levels, filterName);
        const sigma = decomp.details.length > 0 ? estimateNoiseSigma(decomp.details[0]) : 0;
        const visu = sigma * Math.sqrt(2 * Math.log(Math.max(2, signal.length))) * thresholdScale;

        const thresholdedDetails = decomp.details.map(function (d) {
            return applyThreshold(d, visu, mode);
        });

        const reconstructed = idwt1d({
            approx: decomp.approx,
            details: thresholdedDetails,
            filterName: filterName
        }, filterName);

        return {
            denoised: reconstructed,
            decomp: decomp,
            threshold: visu,
            sigma: sigma
        };
    }

    function computeSnrDb(clean, testSig) {
        let sigPow = 0;
        let errPow = 0;
        for (let i = 0; i < clean.length; i++) {
            const c = clean[i];
            const e = c - testSig[i];
            sigPow += c * c;
            errPow += e * e;
        }
        if (errPow <= 1e-16) return 100;
        return 10 * Math.log10(sigPow / errPow);
    }

    function generateNoisyTestSignal(length, noiseStd) {
        const len = length || 512;
        const std = noiseStd != null ? noiseStd : 0.18;
        const clean = new Float64Array(len);
        const noisy = new Float64Array(len);
        let seed = 4242;

        for (let i = 0; i < len; i++) {
            const t = i / len;
            clean[i] = 0.65 * Math.sin(2 * Math.PI * 6 * t) + 0.25 * Math.sin(2 * Math.PI * 14 * t);
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const u1 = Math.max(1e-6, seed / 4294967296);
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const u2 = seed / 4294967296;
            const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
            noisy[i] = clean[i] + std * gauss;
        }
        return { clean: clean, noisy: noisy };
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
        modalEl.className = 'wad-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Wavelet Audio Denoiser Studio');

        modalEl.innerHTML = [
            '<div class="wad-panel">',
            '  <div class="wad-header">',
            '    <div>',
            '      <h2 class="wad-title">Wavelet Sub-Band Audio Denoiser &amp; Thresholding</h2>',
            '      <p class="wad-subtitle">Haar &amp; Daubechies-4 DWT/IDWT with Soft vs. Hard VisuShrink</p>',
            '    </div>',
            '    <button type="button" class="wad-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="wad-controls">',
            '    <label class="wad-control">Wavelet',
            '      <select id="wad-filter">',
            '        <option value="db4" selected>Daubechies-4</option>',
            '        <option value="haar">Haar</option>',
            '      </select>',
            '    </label>',
            '    <label class="wad-control">Mode',
            '      <select id="wad-mode">',
            '        <option value="soft" selected>Soft VisuShrink</option>',
            '        <option value="hard">Hard VisuShrink</option>',
            '      </select>',
            '    </label>',
            '    <label class="wad-control">Threshold Scale: <span id="wad-scale-val">1.0</span>',
            '      <input id="wad-scale" type="range" min="0" max="2.5" step="0.1" value="1.0">',
            '    </label>',
            '  </div>',
            '  <div class="wad-canvases">',
            '    <canvas id="wad-wave-canvas" width="840" height="190"></canvas>',
            '    <canvas id="wad-scalo-canvas" width="840" height="150"></canvas>',
            '  </div>',
            '  <div class="wad-stats">',
            '    <span>Noisy SNR: <strong id="wad-stat-in">0.0</strong> dB</span>',
            '    <span>Denoised SNR: <strong id="wad-stat-out">0.0</strong> dB</span>',
            '    <span>VisuShrink Lambda: <strong id="wad-stat-lam">0.000</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const waveCanvas = modalEl.querySelector('#wad-wave-canvas');
        const scaloCanvas = modalEl.querySelector('#wad-scalo-canvas');
        const filterSel = modalEl.querySelector('#wad-filter');
        const modeSel = modalEl.querySelector('#wad-mode');
        const scaleIn = modalEl.querySelector('#wad-scale');
        const pair = generateNoisyTestSignal(512, 0.2);

        function render() {
            const res = denoiseSignal(pair.noisy, {
                levels: 4,
                filterName: filterSel.value,
                mode: modeSel.value,
                thresholdScale: parseFloat(scaleIn.value)
            });

            const wCtx = waveCanvas.getContext('2d');
            const ww = waveCanvas.width;
            const wh = waveCanvas.height;
            wCtx.fillStyle = '#060a13';
            wCtx.fillRect(0, 0, ww, wh);

            // Draw noisy signal
            wCtx.beginPath();
            for (let i = 0; i < pair.noisy.length; i++) {
                const x = (i / (pair.noisy.length - 1)) * ww;
                const y = wh * 0.5 - pair.noisy[i] * (wh * 0.35);
                if (i === 0) wCtx.moveTo(x, y);
                else wCtx.lineTo(x, y);
            }
            wCtx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
            wCtx.lineWidth = 1.2;
            wCtx.stroke();

            // Draw denoised signal
            wCtx.beginPath();
            for (let i = 0; i < res.denoised.length; i++) {
                const x = (i / (res.denoised.length - 1)) * ww;
                const y = wh * 0.5 - res.denoised[i] * (wh * 0.35);
                if (i === 0) wCtx.moveTo(x, y);
                else wCtx.lineTo(x, y);
            }
            wCtx.strokeStyle = '#38bdf8';
            wCtx.lineWidth = 2;
            wCtx.stroke();

            // Draw sub-band scalogram
            const sCtx = scaloCanvas.getContext('2d');
            const sw = scaloCanvas.width;
            const sh = scaloCanvas.height;
            sCtx.fillStyle = '#060a13';
            sCtx.fillRect(0, 0, sw, sh);

            const bands = res.decomp.details.concat([res.decomp.approx]);
            const rowH = sh / bands.length;
            for (let b = 0; b < bands.length; b++) {
                const arr = bands[b];
                const cellW = sw / arr.length;
                for (let k = 0; k < arr.length; k++) {
                    const mag = Math.min(1, Math.abs(arr[k]) * 1.2);
                    const c = Math.round(mag * 240);
                    sCtx.fillStyle = 'rgb(' + Math.round(c * 0.25) + ',' + Math.round(c * 0.75) + ',' + c + ')';
                    sCtx.fillRect(k * cellW, b * rowH, Math.ceil(cellW), Math.ceil(rowH) - 1);
                }
            }

            modalEl.querySelector('#wad-stat-in').textContent = computeSnrDb(pair.clean, pair.noisy).toFixed(1);
            modalEl.querySelector('#wad-stat-out').textContent = computeSnrDb(pair.clean, res.denoised).toFixed(1);
            modalEl.querySelector('#wad-stat-lam').textContent = res.threshold.toFixed(3);
        }

        filterSel.addEventListener('change', render);
        modeSel.addEventListener('change', render);
        scaleIn.addEventListener('input', function () {
            modalEl.querySelector('#wad-scale-val').textContent = parseFloat(scaleIn.value).toFixed(1);
            render();
        });
        modalEl.querySelector('.wad-close').addEventListener('click', closeModal);
        render();
    }

    function closeModal() {
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        dwt1dLevel: dwt1dLevel,
        idwt1dLevel: idwt1dLevel,
        dwt1d: dwt1d,
        idwt1d: idwt1d,
        denoiseSignal: denoiseSignal,
        computeSnrDb: computeSnrDb,
        generateNoisyTestSignal: generateNoisyTestSignal,
        openModal: openModal,
        closeModal: closeModal
    };
}));
