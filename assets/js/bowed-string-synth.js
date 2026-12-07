(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeBowedStringSynth = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function stribeckFriction(relVel, bowForce) {
        const muD = 0.28;
        const muS = 0.85;
        const v0 = 0.14;
        const mu = muD + (muS - muD) * Math.exp(-Math.abs(relVel) / v0);
        return clamp(bowForce * mu * Math.tanh(relVel * 14), -0.92, 0.92);
    }

    function classifyBowRegime(bowForce, bowVelocity) {
        if (bowVelocity < 0.03) return 'Silent / Rest';
        if (bowForce < 0.14) return 'Airy / Flautando';
        if (bowForce > 0.58) return 'Scratchy / Wolf-Tone';
        return 'Sustained Helmholtz';
    }

    function createBowedString(opts) {
        const options = opts || {};
        const sampleRate = options.sampleRate || 44100;
        const freqHz = options.freqHz || 220;
        const bowPos = clamp(options.bowPos != null ? options.bowPos : 0.14, 0.06, 0.38);
        const totalDelay = Math.max(12, Math.round(sampleRate / freqHz));
        const lenB = Math.max(3, Math.round(totalDelay * bowPos));
        const lenN = Math.max(3, totalDelay - lenB);

        return {
            sampleRate: sampleRate,
            freqHz: freqHz,
            bowPos: bowPos,
            bowVelocity: options.bowVelocity != null ? options.bowVelocity : 0.35,
            bowForce: options.bowForce != null ? options.bowForce : 0.32,
            damping: options.damping != null ? options.damping : 0.992,
            bridgeLine: new Float32Array(lenB),
            nutLine: new Float32Array(lenN),
            idxB: 0,
            idxN: 0,
            lpBridge: 0,
            lpNut: 0
        };
    }

    function stepBowedSample(synth) {
        const lenB = synth.bridgeLine.length;
        const lenN = synth.nutLine.length;

        const rawB = synth.bridgeLine[synth.idxB];
        const rawN = synth.nutLine[synth.idxN];

        // Bridge and nut reflections (inverted + one-pole lowpass loss)
        synth.lpBridge = 0.72 * (-rawB * synth.damping) + 0.28 * synth.lpBridge;
        synth.lpNut = 0.85 * (-rawN * synth.damping) + 0.15 * synth.lpNut;

        const vInB = synth.lpBridge;
        const vInN = synth.lpNut;
        const vString = vInB + vInN;

        const relVel = synth.bowVelocity - vString;
        const fBow = stribeckFriction(relVel, synth.bowForce);

        synth.bridgeLine[synth.idxB] = clamp(vInN + fBow, -1.4, 1.4);
        synth.nutLine[synth.idxN] = clamp(vInB + fBow, -1.4, 1.4);

        synth.idxB = (synth.idxB + 1) % lenB;
        synth.idxN = (synth.idxN + 1) % lenN;

        return clamp(vInB, -1.0, 1.0);
    }

    function processBowedBlock(synth, numSamples) {
        const out = new Float32Array(numSamples);
        for (let i = 0; i < numSamples; i++) {
            out[i] = stepBowedSample(synth);
        }
        return out;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let scriptNode = null;
    let audioEnabled = false;
    let synth = createBowedString({ freqHz: 220, bowVelocity: 0.35, bowForce: 0.32 });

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

        if (synth.sampleRate !== audioCtx.sampleRate) {
            synth = createBowedString({
                sampleRate: audioCtx.sampleRate,
                freqHz: synth.freqHz,
                bowPos: synth.bowPos,
                bowVelocity: synth.bowVelocity,
                bowForce: synth.bowForce
            });
        }

        scriptNode = audioCtx.createScriptProcessor(512, 0, 1);
        scriptNode.onaudioprocess = function (ev) {
            const out = ev.outputBuffer.getChannelData(0);
            for (let i = 0; i < out.length; i++) {
                out[i] = stepBowedSample(synth) * 0.45;
            }
        };
        scriptNode.connect(audioCtx.destination);
    }

    function renderStringCanvas(canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        const lenB = synth.bridgeLine.length;
        const lenN = synth.nutLine.length;
        const total = lenB + lenN;
        const bowX = (lenB / total) * (w - 80) + 40;

        // Bow contact line
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(bowX, 20);
        ctx.lineTo(bowX, h - 20);
        ctx.stroke();
        ctx.setLineDash([]);

        // String displacement waveform
        ctx.beginPath();
        for (let px = 40; px <= w - 40; px += 4) {
            const u = (px - 40) / (w - 80);
            const idx = Math.floor(u * (total - 1));
            const val = idx < lenB
                ? synth.bridgeLine[(synth.idxB + idx) % lenB]
                : synth.nutLine[(synth.idxN + (idx - lenB)) % lenN];
            const y = h * 0.5 - clamp(val, -1, 1) * (h * 0.36);
            if (px === 40) ctx.moveTo(px, y);
            else ctx.lineTo(px, y);
        }
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        if (modalEl) {
            modalEl.querySelector('#bss-stat-regime').textContent =
                classifyBowRegime(synth.bowForce, synth.bowVelocity);
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'bss-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Bowed-String Stick-Slip Synth');

        modalEl.innerHTML = [
            '<div class="bss-panel">',
            '  <div class="bss-header">',
            '    <div>',
            '      <h2 class="bss-title">Physical-Modeling Bowed-String Stick-Slip Synth</h2>',
            '      <p class="bss-subtitle">Dual-delay-line waveguide &amp; Stribeck Helmholtz friction curve</p>',
            '    </div>',
            '    <button type="button" class="bss-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="bss-controls">',
            '    <label class="bss-control">Pitch: <span id="bss-fc-val">220</span> Hz',
            '      <input id="bss-fc" type="range" min="140" max="520" step="5" value="220">',
            '    </label>',
            '    <label class="bss-control">Bow Force: <span id="bss-force-val">0.32</span>',
            '      <input id="bss-force" type="range" min="0.05" max="0.85" step="0.02" value="0.32">',
            '    </label>',
            '    <label class="bss-control">Bow Vel: <span id="bss-vel-val">0.35</span>',
            '      <input id="bss-vel" type="range" min="0.05" max="0.80" step="0.02" value="0.35">',
            '    </label>',
            '    <button type="button" id="bss-audio" class="bss-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="bss-canvas-wrap">',
            '    <canvas id="bss-canvas" width="840" height="240"></canvas>',
            '  </div>',
            '  <div class="bss-stats">',
            '    <span>Regime: <strong id="bss-stat-regime">Sustained Helmholtz</strong></span>',
            '    <span>Bow Pos: <strong>14%</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#bss-canvas');
        const fcIn = modalEl.querySelector('#bss-fc');
        const forceIn = modalEl.querySelector('#bss-force');
        const velIn = modalEl.querySelector('#bss-vel');
        const audioBtn = modalEl.querySelector('#bss-audio');

        fcIn.addEventListener('input', function () {
            const hz = parseFloat(fcIn.value);
            modalEl.querySelector('#bss-fc-val').textContent = String(hz);
            synth = createBowedString({
                sampleRate: synth.sampleRate,
                freqHz: hz,
                bowPos: synth.bowPos,
                bowVelocity: synth.bowVelocity,
                bowForce: synth.bowForce
            });
        });
        forceIn.addEventListener('input', function () {
            synth.bowForce = parseFloat(forceIn.value);
            modalEl.querySelector('#bss-force-val').textContent = synth.bowForce.toFixed(2);
        });
        velIn.addEventListener('input', function () {
            synth.bowVelocity = parseFloat(velIn.value);
            modalEl.querySelector('#bss-vel-val').textContent = synth.bowVelocity.toFixed(2);
        });
        audioBtn.addEventListener('click', function () {
            toggleAudio(!audioEnabled);
            audioBtn.textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
        });
        modalEl.querySelector('.bss-close').addEventListener('click', closeModal);

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            if (!audioEnabled) processBowedBlock(synth, 256);
            renderStringCanvas(canvas);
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
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        stribeckFriction: stribeckFriction,
        classifyBowRegime: classifyBowRegime,
        createBowedString: createBowedString,
        stepBowedSample: stepBowedSample,
        processBowedBlock: processBowedBlock,
        openModal: openModal,
        closeModal: closeModal
    };
}));
