(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeChebyshevWaveshaperLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function chebyshevT(n, x) {
        if (n === 0) return 1;
        if (n === 1) return x;
        let tPrev2 = 1;
        let tPrev1 = x;
        for (let k = 2; k <= n; k++) {
            const tCur = 2 * x * tPrev1 - tPrev2;
            tPrev2 = tPrev1;
            tPrev1 = tCur;
        }
        return tPrev1;
    }

    function buildChebyshevCurve(weights, numSamples, drive) {
        const len = numSamples || 1024;
        const drv = drive != null ? drive : 1.0;
        const curve = new Float32Array(len);
        const w = weights || [1, 0, 0, 0, 0, 0, 0, 0];

        let absSum = 0;
        for (let k = 0; k < w.length; k++) absSum += Math.abs(w[k]);
        const norm = absSum > 1 ? 1 / absSum : 1;

        for (let i = 0; i < len; i++) {
            const x = (2 * i) / (len - 1) - 1;
            const xd = clamp(x * drv, -1, 1);
            let y = 0;
            for (let k = 0; k < w.length; k++) {
                if (w[k] !== 0) {
                    y += w[k] * chebyshevT(k + 1, xd);
                }
            }
            curve[i] = clamp(y * norm, -1, 1);
        }
        return curve;
    }

    function evaluateHarmonicSpectrum(weights) {
        const w = weights || [1, 0, 0, 0, 0, 0, 0, 0];
        let maxW = 1e-6;
        for (let i = 0; i < w.length; i++) {
            if (Math.abs(w[i]) > maxW) maxW = Math.abs(w[i]);
        }
        return w.map(function (val, idx) {
            return {
                harmonic: idx + 1,
                weight: val,
                magnitude: Math.abs(val) / maxW
            };
        });
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let audioCtx = null;
    let oscNode = null;
    let shaperNode = null;
    let masterGain = null;
    let audioEnabled = false;
    let weights = [1.0, 0.35, 0.25, 0.0, 0.15, 0.0, 0.0, 0.0];
    let drive = 1.0;

    function syncWaveShaper() {
        if (shaperNode) {
            shaperNode.curve = buildChebyshevCurve(weights, 1024, drive);
        }
    }

    function toggleAudio(enable) {
        if (typeof window === 'undefined') return;
        audioEnabled = enable;
        if (!enable) {
            if (oscNode) {
                try { oscNode.stop(); } catch (_) {}
                try { oscNode.disconnect(); } catch (_) {}
                oscNode = null;
            }
            if (shaperNode) {
                try { shaperNode.disconnect(); } catch (_) {}
                shaperNode = null;
            }
            if (masterGain) {
                try { masterGain.disconnect(); } catch (_) {}
                masterGain = null;
            }
            return;
        }
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        oscNode = audioCtx.createOscillator();
        oscNode.type = 'sine';
        oscNode.frequency.value = 110;

        shaperNode = audioCtx.createWaveShaper();
        shaperNode.oversample = '4x';
        shaperNode.curve = buildChebyshevCurve(weights, 1024, drive);

        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.18;

        oscNode.connect(shaperNode);
        shaperNode.connect(masterGain);
        masterGain.connect(audioCtx.destination);
        oscNode.start();
    }

    function renderCanvases(curveCanvas, specCanvas) {
        const cCtx = curveCanvas.getContext('2d');
        const cw = curveCanvas.width;
        const ch = curveCanvas.height;
        cCtx.fillStyle = '#060a13';
        cCtx.fillRect(0, 0, cw, ch);

        // Axes
        cCtx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        cCtx.lineWidth = 1;
        cCtx.beginPath();
        cCtx.moveTo(0, ch * 0.5);
        cCtx.lineTo(cw, ch * 0.5);
        cCtx.moveTo(cw * 0.5, 0);
        cCtx.lineTo(cw * 0.5, ch);
        cCtx.stroke();

        // Transfer curve
        const curve = buildChebyshevCurve(weights, 256, drive);
        cCtx.beginPath();
        for (let i = 0; i < curve.length; i++) {
            const x = (i / (curve.length - 1)) * cw;
            const y = ch * 0.5 - curve[i] * (ch * 0.44);
            if (i === 0) cCtx.moveTo(x, y);
            else cCtx.lineTo(x, y);
        }
        cCtx.strokeStyle = '#38bdf8';
        cCtx.lineWidth = 2.4;
        cCtx.stroke();

        // Harmonic bar spectrum
        const sCtx = specCanvas.getContext('2d');
        const sw = specCanvas.width;
        const sh = specCanvas.height;
        sCtx.fillStyle = '#060a13';
        sCtx.fillRect(0, 0, sw, sh);

        const spec = evaluateHarmonicSpectrum(weights);
        const barW = (sw - 40) / spec.length;
        for (let i = 0; i < spec.length; i++) {
            const h = spec[i].magnitude * (sh - 38);
            const x = 20 + i * barW + 6;
            const y = sh - 22 - h;
            sCtx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#fbbf24';
            sCtx.fillRect(x, y, barW - 12, h);

            sCtx.fillStyle = '#94a3b8';
            sCtx.font = '11px ui-monospace, monospace';
            sCtx.textAlign = 'center';
            sCtx.fillText('T' + (i + 1), x + (barW - 12) * 0.5, sh - 6);
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'cwl-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Chebyshev Waveshaper Lab');

        const slidersHtml = weights.map(function (w, idx) {
            return '<label class="cwl-slider">T' + (idx + 1) +
                ' <input class="cwl-w" data-idx="' + idx + '" type="range" min="-1" max="1" step="0.05" value="' + w + '">' +
                '</label>';
        }).join('');

        modalEl.innerHTML = [
            '<div class="cwl-panel">',
            '  <div class="cwl-header">',
            '    <div>',
            '      <h2 class="cwl-title">Chebyshev Waveshaper Harmonic Exciter Lab</h2>',
            '      <p class="cwl-subtitle">T1..T8 polynomial transfer-function builder &amp; Web Audio WaveShaper</p>',
            '    </div>',
            '    <button type="button" class="cwl-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="cwl-controls">' + slidersHtml +
            '    <button type="button" id="cwl-audio" class="cwl-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="cwl-canvases">',
            '    <canvas id="cwl-curve-canvas" width="380" height="240"></canvas>',
            '    <canvas id="cwl-spec-canvas" width="380" height="240"></canvas>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const curveCanvas = modalEl.querySelector('#cwl-curve-canvas');
        const specCanvas = modalEl.querySelector('#cwl-spec-canvas');
        const audioBtn = modalEl.querySelector('#cwl-audio');

        modalEl.querySelectorAll('.cwl-w').forEach(function (inp) {
            inp.addEventListener('input', function () {
                const idx = parseInt(inp.getAttribute('data-idx'), 10);
                weights[idx] = parseFloat(inp.value);
                syncWaveShaper();
                renderCanvases(curveCanvas, specCanvas);
            });
        });

        audioBtn.addEventListener('click', function () {
            toggleAudio(!audioEnabled);
            audioBtn.textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
        });
        modalEl.querySelector('.cwl-close').addEventListener('click', closeModal);

        renderCanvases(curveCanvas, specCanvas);
    }

    function closeModal() {
        toggleAudio(false);
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        chebyshevT: chebyshevT,
        buildChebyshevCurve: buildChebyshevCurve,
        evaluateHarmonicSpectrum: evaluateHarmonicSpectrum,
        openModal: openModal,
        closeModal: closeModal
    };
}));
