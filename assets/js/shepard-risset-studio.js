(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeShepardRissetStudio = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI2 = Math.PI * 2;

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function wrap01(x) {
        const r = x % 1;
        return r < 0 ? r + 1 : r;
    }

    function gaussianEnvelope(u, sigma) {
        const s = sigma != null ? sigma : 0.14;
        const d = u - 0.5;
        return Math.exp(-(d * d) / (2 * s * s));
    }

    function createShepardBank(opts) {
        const options = opts || {};
        const numPartials = options.numPartials || 8;
        const baseFreqHz = options.baseFreqHz || 27.5;
        const sigma = options.sigma != null ? options.sigma : 0.14;
        const speedOctPerSec = options.speedOctPerSec != null ? options.speedOctPerSec : 0.12;
        const direction = options.direction != null ? options.direction : 1;

        return {
            numPartials: numPartials,
            baseFreqHz: baseFreqHz,
            sigma: sigma,
            speedOctPerSec: speedOctPerSec,
            direction: direction >= 0 ? 1 : -1,
            phase: options.phase || 0,
            oscPhases: new Float64Array(numPartials)
        };
    }

    function computePartials(bank) {
        const n = bank.numPartials;
        const partials = new Array(n);
        let ampSumSq = 0;

        for (let i = 0; i < n; i++) {
            const u = wrap01((i + bank.phase) / n);
            const freqHz = bank.baseFreqHz * Math.pow(2, n * u);
            const amp = gaussianEnvelope(u, bank.sigma);
            ampSumSq += amp * amp;
            partials[i] = {
                index: i,
                u: u,
                freqHz: freqHz,
                amp: amp
            };
        }

        const norm = ampSumSq > 1e-12 ? 1 / Math.sqrt(ampSumSq) : 1;
        for (let i = 0; i < n; i++) {
            partials[i].normAmp = partials[i].amp * norm;
        }
        return partials;
    }

    function stepShepardPhase(bank, dt) {
        // phase advances by speedOctPerSec * dt (since 1 unit of bank.phase = 1 octave)
        bank.phase = wrap01(bank.phase + bank.direction * bank.speedOctPerSec * dt);
        return bank.phase;
    }

    function synthesizeBlock(bank, numSamples, sampleRate) {
        const sr = sampleRate || 44100;
        const out = new Float32Array(numSamples);
        const dt = 1 / sr;
        const n = bank.numPartials;

        for (let s = 0; s < numSamples; s++) {
            stepShepardPhase(bank, dt);
            let sample = 0;
            let ampSumSq = 0;

            for (let i = 0; i < n; i++) {
                const u = wrap01((i + bank.phase) / n);
                const freq = bank.baseFreqHz * Math.pow(2, n * u);
                const amp = gaussianEnvelope(u, bank.sigma);
                ampSumSq += amp * amp;

                bank.oscPhases[i] = wrap01(bank.oscPhases[i] + freq * dt);
                sample += amp * Math.sin(PI2 * bank.oscPhases[i]);
            }

            const norm = ampSumSq > 1e-12 ? 1 / Math.sqrt(ampSumSq) : 1;
            out[s] = sample * norm * 0.65;
        }
        return out;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let oscBankNodes = null;
    let masterGain = null;
    let audioEnabled = false;
    let bank = createShepardBank({ numPartials: 8, baseFreqHz: 27.5, sigma: 0.14, speedOctPerSec: 0.12 });
    let lastTimestamp = 0;

    function rebuildAudioNodes() {
        if (!audioCtx || !audioEnabled) return;
        teardownAudioNodes();

        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.22;
        masterGain.connect(audioCtx.destination);

        oscBankNodes = [];
        const partials = computePartials(bank);
        for (let i = 0; i < partials.length; i++) {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.value = clamp(partials[i].freqHz, 20, audioCtx.sampleRate * 0.45);
            gain.gain.value = partials[i].normAmp;
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start();
            oscBankNodes.push({ osc: osc, gain: gain });
        }
    }

    function teardownAudioNodes() {
        if (oscBankNodes) {
            for (let i = 0; i < oscBankNodes.length; i++) {
                try { oscBankNodes[i].osc.stop(); } catch (_) {}
                try { oscBankNodes[i].osc.disconnect(); } catch (_) {}
                try { oscBankNodes[i].gain.disconnect(); } catch (_) {}
            }
            oscBankNodes = null;
        }
        if (masterGain) {
            try { masterGain.disconnect(); } catch (_) {}
            masterGain = null;
        }
    }

    function toggleAudio(enable) {
        if (typeof window === 'undefined') return;
        audioEnabled = enable;
        if (!enable) {
            teardownAudioNodes();
            return;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        rebuildAudioNodes();
    }

    function syncAudioNodes(partials) {
        if (!audioCtx || !oscBankNodes || oscBankNodes.length !== partials.length) return;
        const now = audioCtx.currentTime;
        for (let i = 0; i < partials.length; i++) {
            const freq = clamp(partials[i].freqHz, 20, audioCtx.sampleRate * 0.45);
            oscBankNodes[i].osc.frequency.setTargetAtTime(freq, now, 0.02);
            oscBankNodes[i].gain.gain.setTargetAtTime(partials[i].normAmp, now, 0.02);
        }
    }

    function renderBellCurveCanvas(canvas, partials) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        const padX = 42;
        const padTop = 26;
        const padBot = 36;
        const plotW = w - padX * 2;
        const plotH = h - padTop - padBot;

        // Octave grid lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 1;
        ctx.fillStyle = '#64748b';
        ctx.font = '11px ui-monospace, monospace';
        for (let i = 0; i <= bank.numPartials; i++) {
            const x = padX + (i / bank.numPartials) * plotW;
            ctx.beginPath();
            ctx.moveTo(x, padTop);
            ctx.lineTo(x, padTop + plotH);
            ctx.stroke();
            const hz = Math.round(bank.baseFreqHz * Math.pow(2, i));
            ctx.fillText(hz + 'Hz', x - 14, h - 12);
        }

        // Gaussian spectral envelope curve
        ctx.beginPath();
        for (let px = 0; px <= plotW; px++) {
            const u = px / plotW;
            const env = gaussianEnvelope(u, bank.sigma);
            const x = padX + px;
            const y = padTop + plotH * (1 - env);
            if (px === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.7)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Active octave-spaced partials sliding along the bell curve
        for (let i = 0; i < partials.length; i++) {
            const p = partials[i];
            const x = padX + p.u * plotW;
            const y = padTop + plotH * (1 - p.amp);
            const baseY = padTop + plotH;

            ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(x, baseY);
            ctx.lineTo(x, y);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(x, y, 5, 0, PI2);
            ctx.fillStyle = '#38bdf8';
            ctx.fill();
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 1.2;
            ctx.stroke();
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            lastTimestamp = performance.now();
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'srs-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Shepard-Risset Glissando Studio');

        modalEl.innerHTML = [
            '<div class="srs-panel">',
            '  <div class="srs-header">',
            '    <div>',
            '      <h2 class="srs-title">Shepard-Risset Glissando &amp; Infinite-Pitch Studio</h2>',
            '      <p class="srs-subtitle">Octave-wrapped oscillator bank with Gaussian spectral envelope</p>',
            '    </div>',
            '    <button type="button" class="srs-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="srs-controls">',
            '    <label class="srs-control">Direction',
            '      <select id="srs-dir">',
            '        <option value="1">Rising (Endless Ascent)</option>',
            '        <option value="-1">Falling (Endless Descent)</option>',
            '      </select>',
            '    </label>',
            '    <label class="srs-control">Speed: <span id="srs-speed-val">0.12</span> oct/s',
            '      <input id="srs-speed" type="range" min="0.02" max="0.45" step="0.01" value="0.12">',
            '    </label>',
            '    <label class="srs-control">Sigma: <span id="srs-sigma-val">0.14</span>',
            '      <input id="srs-sigma" type="range" min="0.09" max="0.24" step="0.01" value="0.14">',
            '    </label>',
            '    <label class="srs-control">Partials',
            '      <select id="srs-partials">',
            '        <option value="6">6</option>',
            '        <option value="8" selected>8</option>',
            '        <option value="10">10</option>',
            '      </select>',
            '    </label>',
            '    <button type="button" id="srs-audio" class="srs-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="srs-canvas-wrap">',
            '    <canvas id="srs-canvas" width="840" height="320"></canvas>',
            '  </div>',
            '  <div class="srs-stats">',
            '    <span>Partials: <strong id="srs-stat-n">8</strong></span>',
            '    <span>Wrap Phase: <strong id="srs-stat-phase">0.00</strong></span>',
            '    <span>Mode: <strong id="srs-stat-dir">Rising</strong></span>',
            '    <span>Peak Partial: <strong id="srs-stat-peak">440</strong> Hz</span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#srs-canvas');
        const dirSel = modalEl.querySelector('#srs-dir');
        const speedInput = modalEl.querySelector('#srs-speed');
        const sigmaInput = modalEl.querySelector('#srs-sigma');
        const partialsSel = modalEl.querySelector('#srs-partials');
        const audioBtn = modalEl.querySelector('#srs-audio');
        const closeBtn = modalEl.querySelector('.srs-close');

        dirSel.addEventListener('change', function () {
            bank.direction = parseInt(dirSel.value, 10);
            modalEl.querySelector('#srs-stat-dir').textContent = bank.direction > 0 ? 'Rising' : 'Falling';
        });
        speedInput.addEventListener('input', function () {
            bank.speedOctPerSec = parseFloat(speedInput.value);
            modalEl.querySelector('#srs-speed-val').textContent = bank.speedOctPerSec.toFixed(2);
        });
        sigmaInput.addEventListener('input', function () {
            bank.sigma = parseFloat(sigmaInput.value);
            modalEl.querySelector('#srs-sigma-val').textContent = bank.sigma.toFixed(2);
        });
        partialsSel.addEventListener('change', function () {
            const count = parseInt(partialsSel.value, 10);
            bank = createShepardBank({
                numPartials: count,
                baseFreqHz: bank.baseFreqHz,
                sigma: bank.sigma,
                speedOctPerSec: bank.speedOctPerSec,
                direction: bank.direction,
                phase: bank.phase
            });
            modalEl.querySelector('#srs-stat-n').textContent = String(count);
            if (audioEnabled) rebuildAudioNodes();
        });
        audioBtn.addEventListener('click', function () {
            toggleAudio(!audioEnabled);
            audioBtn.textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
        });
        closeBtn.addEventListener('click', closeModal);

        lastTimestamp = performance.now();
        function loop(now) {
            if (!modalEl || modalEl.style.display === 'none') return;
            const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
            lastTimestamp = now;

            stepShepardPhase(bank, dt);
            const partials = computePartials(bank);
            if (audioEnabled) syncAudioNodes(partials);
            renderBellCurveCanvas(canvas, partials);

            let peakFreq = partials[0].freqHz;
            let peakAmp = -1;
            for (let i = 0; i < partials.length; i++) {
                if (partials[i].amp > peakAmp) {
                    peakAmp = partials[i].amp;
                    peakFreq = partials[i].freqHz;
                }
            }
            modalEl.querySelector('#srs-stat-phase').textContent = bank.phase.toFixed(2);
            modalEl.querySelector('#srs-stat-peak').textContent = String(Math.round(peakFreq));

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
        wrap01: wrap01,
        gaussianEnvelope: gaussianEnvelope,
        createShepardBank: createShepardBank,
        computePartials: computePartials,
        stepShepardPhase: stepShepardPhase,
        synthesizeBlock: synthesizeBlock,
        openModal: openModal,
        closeModal: closeModal
    };
}));
