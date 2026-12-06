(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeZdfLadderFilter = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI = Math.PI;

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function createZdfLadder(opts) {
        const options = opts || {};
        return {
            sampleRate: options.sampleRate || 44100,
            cutoffHz: options.cutoffHz != null ? options.cutoffHz : 1000,
            resonance: options.resonance != null ? options.resonance : 0.7,
            drive: options.drive != null ? options.drive : 1.0,
            s1: 0,
            s2: 0,
            s3: 0,
            s4: 0
        };
    }

    function resetLadderState(filter) {
        filter.s1 = 0;
        filter.s2 = 0;
        filter.s3 = 0;
        filter.s4 = 0;
    }

    function processSample(filter, input) {
        const sr = filter.sampleRate;
        const fc = clamp(filter.cutoffHz, 20, sr * 0.45);
        const k = clamp(filter.resonance, 0, 4.25);
        const drive = clamp(filter.drive, 0.25, 4.0);

        const g = Math.tan((PI * fc) / sr);
        const G = g / (1 + g);
        const oneMinusG = 1 - G;

        const S1 = oneMinusG * filter.s1;
        const S2 = oneMinusG * filter.s2;
        const S3 = oneMinusG * filter.s3;
        const S4 = oneMinusG * filter.s4;

        const G2 = G * G;
        const G3 = G2 * G;
        const G4 = G2 * G2;

        const S = G3 * S1 + G2 * S2 + G * S3 + S4;
        let u = (input - k * S) / (1 + k * G4);
        u = Math.tanh(u * drive) / drive;

        const v1 = G * (u - filter.s1);
        const y1 = v1 + filter.s1;
        filter.s1 = y1 + v1;

        const y1Sat = Math.tanh(y1 * drive) / drive;
        const v2 = G * (y1Sat - filter.s2);
        const y2 = v2 + filter.s2;
        filter.s2 = y2 + v2;

        const y2Sat = Math.tanh(y2 * drive) / drive;
        const v3 = G * (y2Sat - filter.s3);
        const y3 = v3 + filter.s3;
        filter.s3 = y3 + v3;

        const y3Sat = Math.tanh(y3 * drive) / drive;
        const v4 = G * (y3Sat - filter.s4);
        const y4 = v4 + filter.s4;
        filter.s4 = y4 + v4;

        return y4;
    }

    function processBlock(filter, inputBuffer) {
        const out = new Float32Array(inputBuffer.length);
        for (let i = 0; i < inputBuffer.length; i++) {
            out[i] = processSample(filter, inputBuffer[i]);
        }
        return out;
    }

    function computeFrequencyResponseDb(cutoffHz, resonance, sampleRate, freqHz) {
        const sr = sampleRate || 44100;
        const fc = clamp(cutoffHz, 20, sr * 0.45);
        const k = clamp(resonance, 0, 4.25);

        const g = Math.tan((PI * fc) / sr);
        const G = g / (1 + g);
        const a = 1 - 2 * G;

        const w = (2 * PI * freqHz) / sr;
        const cosW = Math.cos(w);
        const sinW = Math.sin(w);

        // H1(e^jw) = G * (1 + e^-jw) / (1 - a * e^-jw)
        const numRe = G * (1 + cosW);
        const numIm = -G * sinW;
        const denRe = 1 - a * cosW;
        const denIm = a * sinW;
        const denMagSq = denRe * denRe + denIm * denIm;

        const h1Re = (numRe * denRe + numIm * denIm) / denMagSq;
        const h1Im = (numIm * denRe - numRe * denIm) / denMagSq;

        // H1^4 via complex squaring twice
        const h2Re = h1Re * h1Re - h1Im * h1Im;
        const h2Im = 2 * h1Re * h1Im;
        const h4Re = h2Re * h2Re - h2Im * h2Im;
        const h4Im = 2 * h2Re * h2Im;

        // H = H1^4 / (1 + k * H1^4)
        const clDenRe = 1 + k * h4Re;
        const clDenIm = k * h4Im;
        const clDenMagSq = Math.max(1e-12, clDenRe * clDenRe + clDenIm * clDenIm);

        const hRe = (h4Re * clDenRe + h4Im * clDenIm) / clDenMagSq;
        const hIm = (h4Im * clDenRe - h4Re * clDenIm) / clDenMagSq;
        const mag = Math.max(1e-8, Math.hypot(hRe, hIm));
        return 20 * Math.log10(mag);
    }

    function computeClosedLoopPolesZ(cutoffHz, resonance, sampleRate) {
        const sr = sampleRate || 44100;
        const fc = clamp(cutoffHz, 20, sr * 0.45);
        const k = clamp(resonance, 0, 4.25);
        const g = Math.tan((PI * fc) / sr);
        const kRoot = Math.pow(k, 0.25);
        const poles = [];

        for (let m = 0; m < 4; m++) {
            const ang = PI / 4 + (m * PI) / 2;
            // Normalized s * T / 2 = g * (-1 + k^(1/4) * e^(j*ang))
            const stRe = g * (-1 + kRoot * Math.cos(ang));
            const stIm = g * (kRoot * Math.sin(ang));
            // Bilinear z = (1 + st) / (1 - st)
            const nRe = 1 + stRe;
            const nIm = stIm;
            const dRe = 1 - stRe;
            const dIm = -stIm;
            const dSq = Math.max(1e-12, dRe * dRe + dIm * dIm);
            poles.push({
                re: (nRe * dRe + nIm * dIm) / dSq,
                im: (nIm * dRe - nRe * dIm) / dSq
            });
        }
        return poles;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let scriptNode = null;
    let audioEnabled = false;
    let sourceType = 'saw';
    let filterState = createZdfLadder({ cutoffHz: 950, resonance: 2.8, drive: 1.1 });
    let oscPhase = 0;
    let lastScopeBuf = new Float32Array(256);

    function generateSourceSample(type, freq, sr) {
        oscPhase += freq / sr;
        if (oscPhase >= 1) oscPhase -= 1;
        if (type === 'saw') {
            return 2 * oscPhase - 1;
        }
        if (type === 'square') {
            return oscPhase < 0.5 ? 0.8 : -0.8;
        }
        if (type === 'impulse') {
            return oscPhase < (freq / sr) ? 1.0 : 0.0;
        }
        return 0;
    }

    function toggleAudio(enable) {
        if (typeof window === 'undefined') return;
        audioEnabled = enable;
        if (!enable) {
            if (scriptNode) {
                try { scriptNode.disconnect(); } catch (_) {}
                scriptNode = null;
            }
            return;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        filterState.sampleRate = audioCtx.sampleRate;
        scriptNode = audioCtx.createScriptProcessor(512, 0, 1);
        scriptNode.onaudioprocess = function (ev) {
            const out = ev.outputBuffer.getChannelData(0);
            for (let i = 0; i < out.length; i++) {
                const src = generateSourceSample(sourceType, 110, audioCtx.sampleRate);
                const y = processSample(filterState, src * 0.45);
                out[i] = clamp(y * 0.45, -0.95, 0.95);
            }
            for (let i = 0; i < lastScopeBuf.length; i++) {
                lastScopeBuf[i] = out[i];
            }
        };
        scriptNode.connect(audioCtx.destination);
    }

    function renderPlots(bodeCanvas, poleCanvas) {
        const bCtx = bodeCanvas.getContext('2d');
        const bw = bodeCanvas.width;
        const bh = bodeCanvas.height;

        bCtx.fillStyle = '#060a13';
        bCtx.fillRect(0, 0, bw, bh);

        // dB grid (-60 dB to +24 dB)
        bCtx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        bCtx.lineWidth = 1;
        for (let db = -48; db <= 12; db += 12) {
            const y = bh * (1 - (db + 60) / 84);
            bCtx.beginPath();
            bCtx.moveTo(0, y);
            bCtx.lineTo(bw, y);
            bCtx.stroke();
        }

        // Log-frequency Bode curve 20 Hz .. 18000 Hz
        const minLog = Math.log10(20);
        const maxLog = Math.log10(18000);
        bCtx.beginPath();
        for (let px = 0; px < bw; px++) {
            const f = Math.pow(10, minLog + (px / (bw - 1)) * (maxLog - minLog));
            const db = clamp(
                computeFrequencyResponseDb(filterState.cutoffHz, filterState.resonance, filterState.sampleRate, f),
                -60,
                24
            );
            const py = bh * (1 - (db + 60) / 84);
            if (px === 0) bCtx.moveTo(px, py);
            else bCtx.lineTo(px, py);
        }
        bCtx.strokeStyle = '#38bdf8';
        bCtx.lineWidth = 2.2;
        bCtx.stroke();

        // Cutoff marker
        const fcX = ((Math.log10(filterState.cutoffHz) - minLog) / (maxLog - minLog)) * bw;
        bCtx.strokeStyle = '#f59e0b';
        bCtx.setLineDash([4, 4]);
        bCtx.beginPath();
        bCtx.moveTo(fcX, 0);
        bCtx.lineTo(fcX, bh);
        bCtx.stroke();
        bCtx.setLineDash([]);

        // Z-Plane Pole Trajectory & Output Scope
        const pCtx = poleCanvas.getContext('2d');
        const pw = poleCanvas.width;
        const ph = poleCanvas.height;
        pCtx.fillStyle = '#060a13';
        pCtx.fillRect(0, 0, pw, ph);

        const cx = pw * 0.25;
        const cy = ph * 0.5;
        const rad = Math.min(pw * 0.18, ph * 0.38);

        pCtx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
        pCtx.lineWidth = 1.4;
        pCtx.beginPath();
        pCtx.arc(cx, cy, rad, 0, PI * 2);
        pCtx.stroke();

        // Trajectory from k = 0 to 4
        for (let ks = 0.2; ks <= 4.0; ks += 0.2) {
            const trajPoles = computeClosedLoopPolesZ(filterState.cutoffHz, ks, filterState.sampleRate);
            pCtx.fillStyle = 'rgba(167, 139, 250, 0.28)';
            for (let m = 0; m < trajPoles.length; m++) {
                pCtx.fillRect(cx + trajPoles[m].re * rad - 1, cy - trajPoles[m].im * rad - 1, 2, 2);
            }
        }

        const curPoles = computeClosedLoopPolesZ(filterState.cutoffHz, filterState.resonance, filterState.sampleRate);
        pCtx.strokeStyle = '#f43f5e';
        pCtx.lineWidth = 2;
        for (let m = 0; m < curPoles.length; m++) {
            const px = cx + curPoles[m].re * rad;
            const py = cy - curPoles[m].im * rad;
            pCtx.beginPath();
            pCtx.moveTo(px - 4, py - 4);
            pCtx.lineTo(px + 4, py + 4);
            pCtx.moveTo(px + 4, py - 4);
            pCtx.lineTo(px - 4, py + 4);
            pCtx.stroke();
        }

        // Right half: Live waveform scope
        const sx0 = pw * 0.52;
        const sw = pw * 0.45;
        pCtx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        pCtx.strokeRect(sx0, 14, sw, ph - 28);

        if (!audioEnabled) {
            for (let i = 0; i < lastScopeBuf.length; i++) {
                const src = generateSourceSample(sourceType, 110, filterState.sampleRate);
                lastScopeBuf[i] = processSample(filterState, src * 0.45);
            }
        }

        pCtx.beginPath();
        for (let i = 0; i < lastScopeBuf.length; i++) {
            const x = sx0 + (i / (lastScopeBuf.length - 1)) * sw;
            const y = ph * 0.5 - clamp(lastScopeBuf[i], -1.2, 1.2) * (ph * 0.34);
            if (i === 0) pCtx.moveTo(x, y);
            else pCtx.lineTo(x, y);
        }
        pCtx.strokeStyle = '#34d399';
        pCtx.lineWidth = 1.8;
        pCtx.stroke();
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'zdf-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'ZDF 4-Pole Ladder Filter Lab');

        modalEl.innerHTML = [
            '<div class="zdf-panel">',
            '  <div class="zdf-header">',
            '    <div>',
            '      <h2 class="zdf-title">ZDF 4-Pole Ladder Filter &amp; Self-Oscillation Lab</h2>',
            '      <p class="zdf-subtitle">TPT trapezoidal cascade, algebraic feedback solver &amp; tanh stage saturation</p>',
            '    </div>',
            '    <button type="button" class="zdf-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="zdf-controls">',
            '    <label class="zdf-control">Source',
            '      <select id="zdf-source">',
            '        <option value="saw">Sawtooth (110 Hz)</option>',
            '        <option value="square">Square (110 Hz)</option>',
            '        <option value="impulse">Self-Osc Impulse</option>',
            '      </select>',
            '    </label>',
            '    <label class="zdf-control">Cutoff: <span id="zdf-fc-val">950</span> Hz',
            '      <input id="zdf-fc" type="range" min="60" max="12000" step="10" value="950">',
            '    </label>',
            '    <label class="zdf-control">Resonance (k): <span id="zdf-k-val">2.80</span>',
            '      <input id="zdf-k" type="range" min="0" max="4.15" step="0.05" value="2.80">',
            '    </label>',
            '    <label class="zdf-control">Drive: <span id="zdf-drive-val">1.10</span>',
            '      <input id="zdf-drive" type="range" min="0.5" max="3.0" step="0.1" value="1.10">',
            '    </label>',
            '    <button type="button" id="zdf-audio-btn" class="zdf-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="zdf-canvases">',
            '    <canvas id="zdf-bode-canvas" width="840" height="220"></canvas>',
            '    <canvas id="zdf-pole-canvas" width="840" height="220"></canvas>',
            '  </div>',
            '  <div class="zdf-stats">',
            '    <span>Slope: <strong>-24 dB/oct</strong></span>',
            '    <span>Cutoff: <strong id="zdf-stat-fc">950</strong> Hz</span>',
            '    <span>Feedback k: <strong id="zdf-stat-k">2.80</strong></span>',
            '    <span>Regime: <strong id="zdf-stat-regime">Resonant</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const bodeCanvas = modalEl.querySelector('#zdf-bode-canvas');
        const poleCanvas = modalEl.querySelector('#zdf-pole-canvas');
        const srcSel = modalEl.querySelector('#zdf-source');
        const fcInput = modalEl.querySelector('#zdf-fc');
        const kInput = modalEl.querySelector('#zdf-k');
        const driveInput = modalEl.querySelector('#zdf-drive');
        const audioBtn = modalEl.querySelector('#zdf-audio-btn');
        const closeBtn = modalEl.querySelector('.zdf-close');

        srcSel.addEventListener('change', function () { sourceType = srcSel.value; });
        fcInput.addEventListener('input', function () {
            filterState.cutoffHz = parseFloat(fcInput.value);
            modalEl.querySelector('#zdf-fc-val').textContent = fcInput.value;
            modalEl.querySelector('#zdf-stat-fc').textContent = fcInput.value;
        });
        kInput.addEventListener('input', function () {
            filterState.resonance = parseFloat(kInput.value);
            modalEl.querySelector('#zdf-k-val').textContent = filterState.resonance.toFixed(2);
            modalEl.querySelector('#zdf-stat-k').textContent = filterState.resonance.toFixed(2);
            modalEl.querySelector('#zdf-stat-regime').textContent =
                filterState.resonance >= 3.95 ? 'Self-Oscillating' : (filterState.resonance >= 2.0 ? 'Resonant' : 'Damped');
        });
        driveInput.addEventListener('input', function () {
            filterState.drive = parseFloat(driveInput.value);
            modalEl.querySelector('#zdf-drive-val').textContent = filterState.drive.toFixed(2);
        });
        audioBtn.addEventListener('click', function () {
            toggleAudio(!audioEnabled);
            audioBtn.textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
        });
        closeBtn.addEventListener('click', closeModal);

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            renderPlots(bodeCanvas, poleCanvas);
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
        toggleAudio(false);
        if (modalEl) {
            modalEl.style.display = 'none';
        }
    }

    return {
        createZdfLadder: createZdfLadder,
        resetLadderState: resetLadderState,
        processSample: processSample,
        processBlock: processBlock,
        computeFrequencyResponseDb: computeFrequencyResponseDb,
        computeClosedLoopPolesZ: computeClosedLoopPolesZ,
        openModal: openModal,
        closeModal: closeModal
    };
}));
