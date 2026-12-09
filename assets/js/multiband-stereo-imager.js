(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeMultibandStereoImager = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI = Math.PI;

    function computePearsonCorrelation(bufL, bufR) {
        let sumLR = 0;
        let sumL2 = 0;
        let sumR2 = 0;
        for (let i = 0; i < bufL.length; i++) {
            const l = bufL[i];
            const r = bufR[i];
            sumLR += l * r;
            sumL2 += l * l;
            sumR2 += r * r;
        }
        const denom = Math.sqrt(sumL2 * sumR2);
        if (denom <= 1e-12) return 0;
        return Math.max(-1, Math.min(1, sumLR / denom));
    }

    function applyMidSideWidth(left, right, width) {
        const mid = 0.5 * (left + right);
        const side = 0.5 * (left - right) * width;
        return { left: mid + side, right: mid - side };
    }

    function createMultibandImager(opts) {
        const options = opts || {};
        const sr = options.sampleRate || 44100;
        const lowFreq = options.lowFreq || 200;
        const highFreq = options.highFreq || 2500;
        return {
            sampleRate: sr,
            lowFreq: lowFreq,
            highFreq: highFreq,
            lowWidth: options.lowWidth != null ? options.lowWidth : 0.0,
            midWidth: options.midWidth != null ? options.midWidth : 1.0,
            highWidth: options.highWidth != null ? options.highWidth : 1.5,
            lpLowL: 0, lpLowR: 0,
            lpHighL: 0, lpHighR: 0
        };
    }

    function processMultibandStereo(imager, inL, inR) {
        const len = inL.length;
        const outL = new Float32Array(len);
        const outR = new Float32Array(len);
        const gLow = 1 - Math.exp((-2 * PI * imager.lowFreq) / imager.sampleRate);
        const gHigh = 1 - Math.exp((-2 * PI * imager.highFreq) / imager.sampleRate);

        for (let i = 0; i < len; i++) {
            const l = inL[i];
            const r = inR[i];

            imager.lpLowL += gLow * (l - imager.lpLowL);
            imager.lpLowR += gLow * (r - imager.lpLowR);
            imager.lpHighL += gHigh * (l - imager.lpHighL);
            imager.lpHighR += gHigh * (r - imager.lpHighR);

            const lowL = imager.lpLowL;
            const lowR = imager.lpLowR;
            const highL = l - imager.lpHighL;
            const highR = r - imager.lpHighR;
            const midL = l - lowL - highL;
            const midR = r - lowR - highR;

            const wLow = applyMidSideWidth(lowL, lowR, imager.lowWidth);
            const wMid = applyMidSideWidth(midL, midR, imager.midWidth);
            const wHigh = applyMidSideWidth(highL, highR, imager.highWidth);

            outL[i] = wLow.left + wMid.left + wHigh.left;
            outR[i] = wLow.right + wMid.right + wHigh.right;
        }

        return { left: outL, right: outR };
    }

    function generateStereoTestSignal(sampleRate, length) {
        const sr = sampleRate || 44100;
        const len = length || 512;
        const left = new Float32Array(len);
        const right = new Float32Array(len);
        for (let i = 0; i < len; i++) {
            const t = i / sr;
            const sub = 0.5 * Math.sin(2 * PI * 90 * t);
            const mid = 0.35 * Math.sin(2 * PI * 700 * t + 0.4);
            const hi = 0.25 * Math.sin(2 * PI * 4200 * t + 1.1);
            left[i] = sub + mid + hi;
            right[i] = 0.5 * Math.sin(2 * PI * 90 * t + 0.3) + 0.35 * Math.sin(2 * PI * 700 * t - 0.5) - hi;
        }
        return { left: left, right: right };
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let imager = createMultibandImager();

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'msi-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Multiband Stereo Imager');

        modalEl.innerHTML = [
            '<div class="msi-panel">',
            '  <div class="msi-header">',
            '    <div>',
            '      <h2 class="msi-title">3-Band Stereo Imager &amp; Phase Correlation Scope</h2>',
            '      <p class="msi-subtitle">Linkwitz-Riley 3-band Mid/Side width &amp; Lissajous goniometer</p>',
            '    </div>',
            '    <button type="button" class="msi-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="msi-controls">',
            '    <label class="msi-control">Low Width: <span id="msi-lw-val">0.0</span>',
            '      <input id="msi-lw" type="range" min="0" max="2" step="0.1" value="0.0">',
            '    </label>',
            '    <label class="msi-control">Mid Width: <span id="msi-mw-val">1.0</span>',
            '      <input id="msi-mw" type="range" min="0" max="2" step="0.1" value="1.0">',
            '    </label>',
            '    <label class="msi-control">High Width: <span id="msi-hw-val">1.5</span>',
            '      <input id="msi-hw" type="range" min="0" max="2" step="0.1" value="1.5">',
            '    </label>',
            '  </div>',
            '  <div class="msi-canvas-wrap">',
            '    <canvas id="msi-gonio-canvas" width="320" height="240"></canvas>',
            '  </div>',
            '  <div class="msi-stats">',
            '    <span>Pearson Correlation: <strong id="msi-stat-corr">+0.00</strong></span>',
            '    <span>Sub-Bass (&lt;200Hz): <strong id="msi-stat-sub">Mono-Safe</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#msi-gonio-canvas');
        const sig = generateStereoTestSignal(44100, 512);

        function refresh() {
            const out = processMultibandStereo(imager, sig.left, sig.right);
            const corr = computePearsonCorrelation(out.left, out.right);

            const ctx = canvas.getContext('2d');
            const w = canvas.width;
            const h = canvas.height;
            ctx.fillStyle = '#060a13';
            ctx.fillRect(0, 0, w, h);

            ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
            ctx.beginPath();
            ctx.moveTo(w * 0.5, 0);
            ctx.lineTo(w * 0.5, h);
            ctx.moveTo(0, h * 0.5);
            ctx.lineTo(w, h * 0.5);
            ctx.stroke();

            ctx.fillStyle = 'rgba(56, 189, 248, 0.7)';
            for (let i = 0; i < out.left.length; i++) {
                const m = 0.5 * (out.left[i] + out.right[i]);
                const s = 0.5 * (out.left[i] - out.right[i]);
                const x = w * 0.5 + s * (w * 0.42);
                const y = h * 0.5 - m * (h * 0.42);
                ctx.fillRect(x, y, 2, 2);
            }

            modalEl.querySelector('#msi-stat-corr').textContent = (corr >= 0 ? '+' : '') + corr.toFixed(2);
            modalEl.querySelector('#msi-stat-sub').textContent = imager.lowWidth <= 0.2 ? 'Mono-Safe' : 'Stereo';
        }

        modalEl.querySelector('#msi-lw').addEventListener('input', function (e) {
            imager.lowWidth = parseFloat(e.target.value);
            modalEl.querySelector('#msi-lw-val').textContent = imager.lowWidth.toFixed(1);
            refresh();
        });
        modalEl.querySelector('#msi-mw').addEventListener('input', function (e) {
            imager.midWidth = parseFloat(e.target.value);
            modalEl.querySelector('#msi-mw-val').textContent = imager.midWidth.toFixed(1);
            refresh();
        });
        modalEl.querySelector('#msi-hw').addEventListener('input', function (e) {
            imager.highWidth = parseFloat(e.target.value);
            modalEl.querySelector('#msi-hw-val').textContent = imager.highWidth.toFixed(1);
            refresh();
        });
        modalEl.querySelector('.msi-close').addEventListener('click', closeModal);

        refresh();
    }

    function closeModal() {
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        computePearsonCorrelation: computePearsonCorrelation,
        applyMidSideWidth: applyMidSideWidth,
        createMultibandImager: createMultibandImager,
        processMultibandStereo: processMultibandStereo,
        generateStereoTestSignal: generateStereoTestSignal,
        openModal: openModal,
        closeModal: closeModal
    };
}));
