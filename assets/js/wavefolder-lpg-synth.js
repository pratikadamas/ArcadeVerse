(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeWavefolderLpgSynth = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI = Math.PI;

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function foldTriangleOnce(v) {
        // Odd-symmetric triangle fold into [-1, 1]
        const shifted = (v + 1) * 0.25;
        const frac = shifted - Math.floor(shifted);
        return 1 - 4 * Math.abs(frac - 0.5);
    }

    function foldWave(x, drive, stages, mode) {
        const drv = drive != null ? drive : 1.0;
        const stg = Math.max(1, stages || 2);
        let y = x * drv;

        if (mode === 'triangle') {
            for (let s = 0; s < stg; s++) {
                y = foldTriangleOnce(y);
            }
            return clamp(y, -1, 1);
        }

        // Sinusoidal multi-stage wavefolder (odd-symmetric, bounded in [-1, 1])
        y = Math.sin(y * PI * 0.5);
        for (let s = 1; s < stg; s++) {
            y = Math.sin(y * 1.65);
        }
        return clamp(y, -1, 1);
    }

    function createVactrolLpg(opts) {
        const options = opts || {};
        return {
            sampleRate: options.sampleRate || 44100,
            vactrolEnv: 0,
            decaySec: options.decaySec != null ? options.decaySec : 0.35,
            lpState: 0
        };
    }

    function triggerVactrol(lpg, velocity) {
        lpg.vactrolEnv = clamp(velocity != null ? velocity : 1.0, 0, 1);
    }

    function stepVactrolSample(lpg, inputSample) {
        const decayCoeff = Math.exp(-1 / Math.max(0.01, lpg.decaySec * lpg.sampleRate));
        lpg.vactrolEnv *= decayCoeff;

        const cutoffHz = 90 + lpg.vactrolEnv * 7200;
        const g = 1 - Math.exp((-2 * PI * cutoffHz) / lpg.sampleRate);
        const gated = inputSample * lpg.vactrolEnv;
        lpg.lpState += g * (gated - lpg.lpState);
        return clamp(lpg.lpState, -1, 1);
    }

    function computeFoldedSpectrum(drive, stages, mode) {
        const N = 128;
        const mags = new Float64Array(8);
        for (let h = 1; h <= 8; h++) {
            let re = 0;
            let im = 0;
            for (let i = 0; i < N; i++) {
                const theta = (2 * PI * i) / N;
                const y = foldWave(Math.sin(theta), drive, stages, mode);
                re += y * Math.cos(h * theta);
                im -= y * Math.sin(h * theta);
            }
            mags[h - 1] = (2 * Math.hypot(re, im)) / N;
        }
        return mags;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let scriptNode = null;
    let audioEnabled = false;
    let drive = 2.4;
    let stages = 2;
    let mode = 'sine';
    let lpg = createVactrolLpg({ decaySec: 0.35 });
    let seqNotes = [110, 146.83, 164.81, 220, 196, 146.83, 261.63, 110];
    let seqStep = 0;
    let seqTimer = 0;
    let oscPhase = 0;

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

        lpg.sampleRate = audioCtx.sampleRate;
        scriptNode = audioCtx.createScriptProcessor(512, 0, 1);
        scriptNode.onaudioprocess = function (ev) {
            const out = ev.outputBuffer.getChannelData(0);
            const sr = audioCtx.sampleRate;
            for (let i = 0; i < out.length; i++) {
                seqTimer += 1 / sr;
                if (seqTimer >= 0.24) {
                    seqTimer = 0;
                    seqStep = (seqStep + 1) % seqNotes.length;
                    triggerVactrol(lpg, 1.0);
                }
                oscPhase = (oscPhase + seqNotes[seqStep] / sr) % 1;
                const raw = Math.sin(2 * PI * oscPhase);
                const folded = foldWave(raw, drive, stages, mode);
                out[i] = stepVactrolSample(lpg, folded) * 0.45;
            }
        };
        scriptNode.connect(audioCtx.destination);
    }

    function renderCanvases(curveCanvas, waveCanvas) {
        const cCtx = curveCanvas.getContext('2d');
        const cw = curveCanvas.width;
        const ch = curveCanvas.height;
        cCtx.fillStyle = '#060a13';
        cCtx.fillRect(0, 0, cw, ch);

        cCtx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        cCtx.beginPath();
        cCtx.moveTo(0, ch * 0.5);
        cCtx.lineTo(cw, ch * 0.5);
        cCtx.moveTo(cw * 0.5, 0);
        cCtx.lineTo(cw * 0.5, ch);
        cCtx.stroke();

        cCtx.beginPath();
        for (let i = 0; i < 200; i++) {
            const xNorm = (2 * i) / 199 - 1;
            const yNorm = foldWave(xNorm, drive, stages, mode);
            const px = (i / 199) * cw;
            const py = ch * 0.5 - yNorm * (ch * 0.44);
            if (i === 0) cCtx.moveTo(px, py);
            else cCtx.lineTo(px, py);
        }
        cCtx.strokeStyle = '#fbbf24';
        cCtx.lineWidth = 2.2;
        cCtx.stroke();

        // Folded waveform + harmonic spectrum
        const wCtx = waveCanvas.getContext('2d');
        const ww = waveCanvas.width;
        const wh = waveCanvas.height;
        wCtx.fillStyle = '#060a13';
        wCtx.fillRect(0, 0, ww, wh);

        const mags = computeFoldedSpectrum(drive, stages, mode);
        const barW = (ww - 40) / 8;
        for (let h = 0; h < 8; h++) {
            const bh = Math.min(1, mags[h]) * (wh - 36);
            const bx = 20 + h * barW + 6;
            wCtx.fillStyle = h % 2 === 0 ? '#38bdf8' : '#64748b';
            wCtx.fillRect(bx, wh - 20 - bh, barW - 12, bh);
            wCtx.fillStyle = '#94a3b8';
            wCtx.font = '10px ui-monospace, monospace';
            wCtx.textAlign = 'center';
            wCtx.fillText('H' + (h + 1), bx + (barW - 12) * 0.5, wh - 6);
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'wfl-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'West-Coast Wavefolder & LPG Synth');

        modalEl.innerHTML = [
            '<div class="wfl-panel">',
            '  <div class="wfl-header">',
            '    <div>',
            '      <h2 class="wfl-title">West-Coast Wavefolder &amp; Vactrol LPG Synth</h2>',
            '      <p class="wfl-subtitle">Multi-stage harmonic folding, RC vactrol decay &amp; 8-step sequencer</p>',
            '    </div>',
            '    <button type="button" class="wfl-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="wfl-controls">',
            '    <label class="wfl-control">Folder',
            '      <select id="wfl-mode">',
            '        <option value="sine" selected>Sinusoidal</option>',
            '        <option value="triangle">Triangle</option>',
            '      </select>',
            '    </label>',
            '    <label class="wfl-control">Drive: <span id="wfl-drv-val">2.4</span>',
            '      <input id="wfl-drv" type="range" min="0.5" max="6.0" step="0.2" value="2.4">',
            '    </label>',
            '    <label class="wfl-control">Decay: <span id="wfl-dec-val">0.35</span>s',
            '      <input id="wfl-dec" type="range" min="0.08" max="0.90" step="0.05" value="0.35">',
            '    </label>',
            '    <button type="button" id="wfl-audio" class="wfl-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="wfl-canvases">',
            '    <canvas id="wfl-curve-canvas" width="380" height="220"></canvas>',
            '    <canvas id="wfl-wave-canvas" width="380" height="220"></canvas>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const curveCanvas = modalEl.querySelector('#wfl-curve-canvas');
        const waveCanvas = modalEl.querySelector('#wfl-wave-canvas');

        modalEl.querySelector('#wfl-mode').addEventListener('change', function (e) {
            mode = e.target.value;
            renderCanvases(curveCanvas, waveCanvas);
        });
        modalEl.querySelector('#wfl-drv').addEventListener('input', function (e) {
            drive = parseFloat(e.target.value);
            modalEl.querySelector('#wfl-drv-val').textContent = drive.toFixed(1);
            renderCanvases(curveCanvas, waveCanvas);
        });
        modalEl.querySelector('#wfl-dec').addEventListener('input', function (e) {
            lpg.decaySec = parseFloat(e.target.value);
            modalEl.querySelector('#wfl-dec-val').textContent = lpg.decaySec.toFixed(2);
        });
        modalEl.querySelector('#wfl-audio').addEventListener('click', function () {
            toggleAudio(!audioEnabled);
            modalEl.querySelector('#wfl-audio').textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
        });
        modalEl.querySelector('.wfl-close').addEventListener('click', closeModal);

        renderCanvases(curveCanvas, waveCanvas);
    }

    function closeModal() {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        toggleAudio(false);
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        foldWave: foldWave,
        createVactrolLpg: createVactrolLpg,
        triggerVactrol: triggerVactrol,
        stepVactrolSample: stepVactrolSample,
        computeFoldedSpectrum: computeFoldedSpectrum,
        openModal: openModal,
        closeModal: closeModal
    };
}));
