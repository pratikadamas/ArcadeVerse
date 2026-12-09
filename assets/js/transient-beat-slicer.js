(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeTransientBeatSlicer = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI2 = Math.PI * 2;

    function snapToZeroCrossing(samples, index, searchRadius) {
        const len = samples.length;
        const rad = searchRadius != null ? searchRadius : 256;
        const center = Math.max(1, Math.min(len - 1, Math.round(index)));

        if (samples[center] === 0) return center;

        for (let offset = 0; offset <= rad; offset++) {
            const right = center + offset;
            if (right > 0 && right < len) {
                if ((samples[right - 1] < 0 && samples[right] >= 0) ||
                    (samples[right - 1] >= 0 && samples[right] < 0) ||
                    samples[right] === 0) {
                    return right;
                }
            }
            const left = center - offset;
            if (left > 0 && left < len) {
                if ((samples[left - 1] < 0 && samples[left] >= 0) ||
                    (samples[left - 1] >= 0 && samples[left] < 0) ||
                    samples[left] === 0) {
                    return left;
                }
            }
        }
        return center;
    }

    function computeFrameEnergySpectrum(samples, start, winSize) {
        // Fast 16-band energy profile per frame for spectral flux onset detection
        const bands = 16;
        const spec = new Float64Array(bands);
        const bandLen = Math.max(1, Math.floor(winSize / bands));
        for (let b = 0; b < bands; b++) {
            let sum = 0;
            const bStart = start + b * bandLen;
            for (let i = 0; i < bandLen && (bStart + i) < samples.length; i++) {
                const s = samples[bStart + i];
                sum += s * s;
            }
            spec[b] = Math.sqrt(sum / bandLen);
        }
        return spec;
    }

    function detectOnsets(samples, sampleRate, opts) {
        const options = opts || {};
        const sr = sampleRate || 44100;
        const winSize = options.winSize || 512;
        const hopSize = options.hopSize || 256;
        const sensitivity = options.sensitivity != null ? options.sensitivity : 1.5;
        const minGapSamples = Math.round((options.minGapSec != null ? options.minGapSec : 0.08) * sr);

        const numFrames = Math.max(0, Math.floor((samples.length - winSize) / hopSize));
        if (numFrames < 2) return [];

        const flux = new Float64Array(numFrames);
        let prevSpec = computeFrameEnergySpectrum(samples, 0, winSize);
        let fluxSum = 0;

        for (let f = 1; f < numFrames; f++) {
            const spec = computeFrameEnergySpectrum(samples, f * hopSize, winSize);
            let sf = 0;
            for (let b = 0; b < spec.length; b++) {
                const diff = spec[b] - prevSpec[b];
                if (diff > 0) sf += diff;
            }
            flux[f] = sf;
            fluxSum += sf;
            prevSpec = spec;
        }

        const mean = fluxSum / numFrames;
        let varSum = 0;
        for (let f = 0; f < numFrames; f++) {
            const d = flux[f] - mean;
            varSum += d * d;
        }
        const std = Math.sqrt(varSum / numFrames);
        const threshold = mean + sensitivity * std;

        const onsets = [];
        let lastOnset = -minGapSamples;
        for (let f = 1; f < numFrames - 1; f++) {
            if (flux[f] > threshold && flux[f] >= flux[f - 1] && flux[f] >= flux[f + 1]) {
                const sampleIdx = f * hopSize;
                if (sampleIdx - lastOnset >= minGapSamples) {
                    onsets.push(sampleIdx);
                    lastOnset = sampleIdx;
                }
            }
        }
        return onsets;
    }

    function buildSlices(samples, sampleRate, opts) {
        const sr = sampleRate || 44100;
        const rawOnsets = detectOnsets(samples, sr, opts);
        const snapped = rawOnsets.map(function (idx) {
            return snapToZeroCrossing(samples, idx, 256);
        });

        const unique = [];
        for (let i = 0; i < snapped.length; i++) {
            if (unique.length === 0 || snapped[i] - unique[unique.length - 1] > 128) {
                unique.push(snapped[i]);
            }
        }

        const slices = [];
        for (let i = 0; i < Math.min(16, unique.length); i++) {
            const start = unique[i];
            const end = i + 1 < unique.length ? unique[i + 1] : samples.length;
            slices.push({
                id: i,
                start: start,
                end: end,
                durationMs: ((end - start) / sr) * 1000
            });
        }
        return slices;
    }

    function generateDrumLoop(sampleRate, bpm) {
        const sr = sampleRate || 44100;
        const beatSec = 60 / (bpm || 120);
        const totalSamples = Math.round(sr * beatSec * 4);
        const buf = new Float32Array(totalSamples);
        const stepSamples = Math.round((beatSec * sr) / 2); // 8th notes

        for (let hit = 0; hit < 8; hit++) {
            const offset = hit * stepSamples;
            const isKick = hit % 2 === 0;
            const dur = Math.min(Math.round(sr * 0.14), totalSamples - offset);
            for (let i = 0; i < dur; i++) {
                const t = i / sr;
                const env = Math.exp(-t * (isKick ? 24 : 42));
                const freq = isKick ? (120 * Math.exp(-t * 18) + 45) : 240;
                const noise = isKick ? 0 : (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.5;
                buf[offset + i] += (Math.sin(PI2 * freq * t) * 0.8 + noise) * env * 0.85;
            }
        }
        return buf;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let audioCtx = null;
    let loopBuf = null;
    let slices = [];
    let sensitivity = 1.3;

    function playSlice(slice) {
        if (typeof window === 'undefined' || !loopBuf || !slice) return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const len = Math.max(1, slice.end - slice.start);
        const ab = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const ch = ab.getChannelData(0);
        for (let i = 0; i < len; i++) {
            ch[i] = loopBuf[slice.start + i] || 0;
        }
        const src = audioCtx.createBufferSource();
        src.buffer = ab;
        src.connect(audioCtx.destination);
        src.start();
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        const sr = 44100;
        loopBuf = generateDrumLoop(sr, 120);

        modalEl = document.createElement('div');
        modalEl.className = 'tbs-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Spectral Flux Beat-Slicer');

        modalEl.innerHTML = [
            '<div class="tbs-panel">',
            '  <div class="tbs-header">',
            '    <div>',
            '      <h2 class="tbs-title">Spectral Flux Beat-Slicer &amp; Transient Chopper</h2>',
            '      <p class="tbs-subtitle">Zero-crossing onset snapping &amp; 16-pad slice trigger matrix</p>',
            '    </div>',
            '    <button type="button" class="tbs-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="tbs-controls">',
            '    <label class="tbs-control">Sensitivity: <span id="tbs-sens-val">1.3</span>',
            '      <input id="tbs-sens" type="range" min="0.4" max="3.0" step="0.1" value="1.3">',
            '    </label>',
            '    <span class="tbs-badge">Slices: <strong id="tbs-count">0</strong></span>',
            '  </div>',
            '  <div class="tbs-canvas-wrap">',
            '    <canvas id="tbs-canvas" width="840" height="170"></canvas>',
            '  </div>',
            '  <div id="tbs-pads" class="tbs-pads"></div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#tbs-canvas');
        const padsEl = modalEl.querySelector('#tbs-pads');
        const sensIn = modalEl.querySelector('#tbs-sens');

        function refresh() {
            slices = buildSlices(loopBuf, sr, { sensitivity: sensitivity });
            modalEl.querySelector('#tbs-count').textContent = String(slices.length);

            const ctx = canvas.getContext('2d');
            const w = canvas.width;
            const h = canvas.height;
            ctx.fillStyle = '#060a13';
            ctx.fillRect(0, 0, w, h);

            ctx.beginPath();
            const step = Math.max(1, Math.floor(loopBuf.length / w));
            for (let px = 0; px < w; px++) {
                const s = loopBuf[px * step] || 0;
                const y = h * 0.5 - s * (h * 0.42);
                if (px === 0) ctx.moveTo(px, y);
                else ctx.lineTo(px, y);
            }
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.4;
            ctx.stroke();

            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1.6;
            for (let i = 0; i < slices.length; i++) {
                const x = (slices[i].start / loopBuf.length) * w;
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, h);
                ctx.stroke();
            }

            padsEl.innerHTML = '';
            for (let i = 0; i < 16; i++) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'tbs-pad' + (slices[i] ? ' active' : '');
                btn.textContent = slices[i] ? ('Pad ' + (i + 1) + ' (' + Math.round(slices[i].durationMs) + 'ms)') : ('Pad ' + (i + 1));
                btn.disabled = !slices[i];
                if (slices[i]) {
                    btn.addEventListener('click', (function (sl) {
                        return function () { playSlice(sl); };
                    }(slices[i])));
                }
                padsEl.appendChild(btn);
            }
        }

        sensIn.addEventListener('input', function () {
            sensitivity = parseFloat(sensIn.value);
            modalEl.querySelector('#tbs-sens-val').textContent = sensitivity.toFixed(1);
            refresh();
        });
        modalEl.querySelector('.tbs-close').addEventListener('click', closeModal);
        refresh();
    }

    function closeModal() {
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        snapToZeroCrossing: snapToZeroCrossing,
        detectOnsets: detectOnsets,
        buildSlices: buildSlices,
        generateDrumLoop: generateDrumLoop,
        openModal: openModal,
        closeModal: closeModal
    };
}));
