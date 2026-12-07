(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeMirTimbreAnalyzer = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI2 = Math.PI * 2;

    function computeZeroCrossingRate(samples) {
        if (!samples || samples.length < 2) return 0;
        let crossings = 0;
        let prevSign = samples[0] >= 0 ? 1 : -1;
        for (let i = 1; i < samples.length; i++) {
            const currSign = samples[i] >= 0 ? 1 : -1;
            if (currSign !== prevSign) {
                crossings++;
            }
            prevSign = currSign;
        }
        return crossings / (samples.length - 1);
    }

    function computeRmsEnergy(samples) {
        if (!samples || samples.length === 0) return 0;
        let sumSq = 0;
        for (let i = 0; i < samples.length; i++) {
            const s = samples[i];
            sumSq += s * s;
        }
        return Math.sqrt(sumSq / samples.length);
    }

    function fftRadix2(re, im) {
        const n = re.length;
        let j = 0;
        for (let i = 1; i < n; i++) {
            let bit = n >> 1;
            while (j & bit) {
                j ^= bit;
                bit >>= 1;
            }
            j ^= bit;
            if (i < j) {
                const tr = re[i];
                re[i] = re[j];
                re[j] = tr;
                const ti = im[i];
                im[i] = im[j];
                im[j] = ti;
            }
        }

        for (let len = 2; len <= n; len <<= 1) {
            const half = len >> 1;
            const angle = -PI2 / len;
            const wLenRe = Math.cos(angle);
            const wLenIm = Math.sin(angle);
            for (let i = 0; i < n; i += len) {
                let wRe = 1;
                let wIm = 0;
                for (let k = 0; k < half; k++) {
                    const evenIdx = i + k;
                    const oddIdx = evenIdx + half;
                    const tRe = re[oddIdx] * wRe - im[oddIdx] * wIm;
                    const tIm = re[oddIdx] * wIm + im[oddIdx] * wRe;
                    re[oddIdx] = re[evenIdx] - tRe;
                    im[oddIdx] = im[evenIdx] - tIm;
                    re[evenIdx] += tRe;
                    im[evenIdx] += tIm;

                    const nextWRe = wRe * wLenRe - wIm * wLenIm;
                    wIm = wRe * wLenIm + wIm * wLenRe;
                    wRe = nextWRe;
                }
            }
        }
    }

    function computeMagnitudeSpectrum(samples, fftSize) {
        const size = fftSize || 1024;
        const re = new Float64Array(size);
        const im = new Float64Array(size);
        const copyLen = Math.min(samples.length, size);
        const denom = Math.max(1, copyLen - 1);

        for (let i = 0; i < copyLen; i++) {
            const hann = 0.5 * (1 - Math.cos((PI2 * i) / denom));
            re[i] = samples[i] * hann;
        }

        fftRadix2(re, im);

        const bins = (size >> 1) + 1;
        const mags = new Float64Array(bins);
        for (let k = 0; k < bins; k++) {
            mags[k] = Math.hypot(re[k], im[k]);
        }
        return mags;
    }

    function computeSpectralCentroid(magnitudes, sampleRate, fftSize) {
        if (!magnitudes || magnitudes.length === 0) return 0;
        const sr = sampleRate || 44100;
        const size = fftSize || (magnitudes.length - 1) * 2;
        const binHz = sr / size;

        let weightedSum = 0;
        let magSum = 0;
        for (let k = 0; k < magnitudes.length; k++) {
            const m = magnitudes[k];
            weightedSum += k * binHz * m;
            magSum += m;
        }
        if (magSum <= 1e-12) return 0;
        return weightedSum / magSum;
    }

    function computeSpectralRolloff(magnitudes, sampleRate, fftSize, ratio) {
        if (!magnitudes || magnitudes.length === 0) return 0;
        const sr = sampleRate || 44100;
        const size = fftSize || (magnitudes.length - 1) * 2;
        const binHz = sr / size;
        const thresholdRatio = ratio != null ? ratio : 0.85;

        let totalMag = 0;
        for (let k = 0; k < magnitudes.length; k++) {
            totalMag += magnitudes[k];
        }
        if (totalMag <= 1e-12) return 0;

        const target = totalMag * thresholdRatio;
        let cumulative = 0;
        for (let k = 0; k < magnitudes.length; k++) {
            cumulative += magnitudes[k];
            if (cumulative >= target) {
                return k * binHz;
            }
        }
        return (magnitudes.length - 1) * binHz;
    }

    function computeSpectralFlux(magnitudes, prevMagnitudes) {
        if (!magnitudes || magnitudes.length === 0) return 0;
        if (!prevMagnitudes || prevMagnitudes.length !== magnitudes.length) return 0;

        let sumCurr = 0;
        let sumPrev = 0;
        for (let k = 0; k < magnitudes.length; k++) {
            sumCurr += magnitudes[k];
            sumPrev += prevMagnitudes[k];
        }
        const normCurr = sumCurr > 1e-12 ? 1 / sumCurr : 0;
        const normPrev = sumPrev > 1e-12 ? 1 / sumPrev : 0;

        let fluxSq = 0;
        for (let k = 0; k < magnitudes.length; k++) {
            const diff = magnitudes[k] * normCurr - prevMagnitudes[k] * normPrev;
            if (diff > 0) fluxSq += diff * diff;
        }
        return Math.sqrt(fluxSq);
    }

    function classifyTimbre(features) {
        const centroid = features.centroidHz || 0;
        const zcr = features.zcr || 0;
        const flux = features.flux || 0;
        const rms = features.rms || 0;

        if (rms < 0.005) return 'Silent / Idle';
        if (zcr > 0.22 && centroid > 2600) return 'Noisy / Airy';
        if (centroid > 1800 && flux > 0.06) return 'Bright / Percussive';
        if (centroid > 1200) return 'Harmonic / Bright';
        if (centroid < 450 && zcr < 0.04) return 'Warm / Sub-Bass';
        return 'Balanced Midrange';
    }

    function analyzeBuffer(samples, sampleRate, prevMagnitudes, fftSize) {
        const sr = sampleRate || 44100;
        const size = fftSize || 1024;
        const magnitudes = computeMagnitudeSpectrum(samples, size);
        const centroidHz = computeSpectralCentroid(magnitudes, sr, size);
        const rolloffHz = computeSpectralRolloff(magnitudes, sr, size, 0.85);
        const zcr = computeZeroCrossingRate(samples);
        const flux = computeSpectralFlux(magnitudes, prevMagnitudes);
        const rms = computeRmsEnergy(samples);
        const label = classifyTimbre({ centroidHz: centroidHz, zcr: zcr, flux: flux, rms: rms });

        return {
            magnitudes: magnitudes,
            centroidHz: centroidHz,
            rolloffHz: rolloffHz,
            zcr: zcr,
            flux: flux,
            rms: rms,
            label: label
        };
    }

    function generatePresetBuffer(presetId, sampleRate, length, timeOffsetSec) {
        const sr = sampleRate || 44100;
        const len = length || 1024;
        const t0 = timeOffsetSec || 0;
        const buf = new Float32Array(len);

        for (let i = 0; i < len; i++) {
            const t = t0 + i / sr;
            if (presetId === 'dark-sub') {
                buf[i] = 0.72 * Math.sin(PI2 * 110 * t) + 0.18 * Math.sin(PI2 * 220 * t);
            } else if (presetId === 'warm-pad') {
                const ph = (220 * t) % 1;
                const tri = 4 * Math.abs(ph - 0.5) - 1;
                buf[i] = 0.55 * tri + 0.25 * Math.sin(PI2 * 110 * t);
            } else if (presetId === 'bright-lead') {
                let s = 0;
                for (let h = 1; h <= 10; h++) {
                    s += (1 / h) * Math.sin(PI2 * 440 * h * t);
                }
                buf[i] = 0.42 * s;
            } else if (presetId === 'metallic-fm') {
                const mod = 3.2 * Math.sin(PI2 * 740 * t);
                buf[i] = 0.65 * Math.sin(PI2 * 523.25 * t + mod);
            } else {
                // perc-noise deterministic pseudo-noise
                const x = Math.sin(i * 12.9898 + t0 * 78.233) * 43758.5453;
                buf[i] = ((x - Math.floor(x)) * 2 - 1) * 0.6;
            }
        }
        return buf;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let analyser = null;
    let synthNodes = null;
    let micStream = null;
    let currentPreset = 'dark-sub';
    let sourceMode = 'synth';
    let audioMuted = true;
    let prevMags = null;
    let scatterTrail = [];
    let simTime = 0;

    function stopAudioGraph() {
        if (synthNodes) {
            for (let i = 0; i < synthNodes.length; i++) {
                try { synthNodes[i].stop(); } catch (_) {}
                try { synthNodes[i].disconnect(); } catch (_) {}
            }
            synthNodes = null;
        }
        if (micStream) {
            const tracks = micStream.getTracks();
            for (let i = 0; i < tracks.length; i++) tracks[i].stop();
            micStream = null;
        }
    }

    function startSynthAudio(presetId) {
        if (typeof window === 'undefined') return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        stopAudioGraph();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;

        const gain = audioCtx.createGain();
        gain.gain.value = audioMuted ? 0 : 0.16;

        const osc1 = audioCtx.createOscillator();
        const osc2 = audioCtx.createOscillator();
        const g2 = audioCtx.createGain();

        if (presetId === 'dark-sub') {
            osc1.type = 'sine';
            osc1.frequency.value = 110;
            osc2.type = 'sine';
            osc2.frequency.value = 220;
            g2.gain.value = 0.25;
        } else if (presetId === 'warm-pad') {
            osc1.type = 'triangle';
            osc1.frequency.value = 220;
            osc2.type = 'sine';
            osc2.frequency.value = 110;
            g2.gain.value = 0.4;
        } else if (presetId === 'bright-lead') {
            osc1.type = 'sawtooth';
            osc1.frequency.value = 440;
            osc2.type = 'square';
            osc2.frequency.value = 880;
            g2.gain.value = 0.35;
        } else {
            osc1.type = 'sawtooth';
            osc1.frequency.value = 523.25;
            osc2.type = 'triangle';
            osc2.frequency.value = 1046.5;
            g2.gain.value = 0.5;
        }

        osc1.connect(gain);
        osc2.connect(g2);
        g2.connect(gain);
        gain.connect(analyser);
        analyser.connect(audioCtx.destination);
        osc1.start();
        osc2.start();
        synthNodes = [osc1, osc2, g2, gain];
    }

    function renderSpectrumCanvas(canvas, features, sampleRate) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const mags = features.magnitudes;
        const nyquist = sampleRate * 0.5;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        // Find peak for normalization
        let maxMag = 1e-4;
        for (let i = 0; i < mags.length; i++) {
            if (mags[i] > maxMag) maxMag = mags[i];
        }

        // Draw spectrum bars up to 8000 Hz for clear visual separation
        const viewMaxHz = Math.min(nyquist, 8000);
        const maxBin = Math.min(mags.length - 1, Math.floor((viewMaxHz / nyquist) * (mags.length - 1)));
        const barW = w / Math.max(1, maxBin);

        ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
        for (let k = 1; k <= maxBin; k++) {
            const norm = Math.sqrt(mags[k] / maxMag);
            const bh = norm * (h - 32);
            ctx.fillRect((k - 1) * barW, h - 18 - bh, Math.max(1, barW - 0.5), bh);
        }

        // Centroid marker
        const cx = Math.min(w - 4, Math.max(4, (features.centroidHz / viewMaxHz) * w));
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, 8);
        ctx.lineTo(cx, h - 18);
        ctx.stroke();
        ctx.fillStyle = '#22d3ee';
        ctx.font = '11px ui-monospace, monospace';
        ctx.fillText('Centroid ' + Math.round(features.centroidHz) + ' Hz', Math.min(w - 135, cx + 6), 20);

        // 85% Rolloff marker
        const rx = Math.min(w - 4, Math.max(4, (features.rolloffHz / viewMaxHz) * w));
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(rx, 28);
        ctx.lineTo(rx, h - 18);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('Rolloff 85% ' + Math.round(features.rolloffHz) + ' Hz', Math.min(w - 150, rx + 6), 38);
    }

    function renderTimbreSpaceCanvas(canvas, features) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        // Left half: XY Scatter Trail (Centroid vs ZCR)
        const plotW = w * 0.52;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.strokeRect(16, 16, plotW - 28, h - 40);

        const nx = Math.min(1, features.centroidHz / 4500);
        const ny = Math.min(1, features.zcr / 0.35);
        const px = 16 + nx * (plotW - 28);
        const py = h - 24 - ny * (h - 40);

        scatterTrail.push({ x: px, y: py });
        if (scatterTrail.length > 48) scatterTrail.shift();

        for (let i = 0; i < scatterTrail.length; i++) {
            const pt = scatterTrail[i];
            const alpha = (i + 1) / scatterTrail.length;
            ctx.fillStyle = 'rgba(56, 189, 248, ' + (alpha * 0.85).toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, i === scatterTrail.length - 1 ? 5 : 2.5, 0, PI2);
            ctx.fill();
        }

        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px ui-sans-serif, sans-serif';
        ctx.fillText('Centroid (Hz) ->', 22, h - 8);
        ctx.fillText('ZCR', 22, 30);

        // Right half: 4-Axis Timbre Radar
        const cx = w * 0.76;
        const cy = h * 0.52;
        const rad = Math.min(w * 0.18, h * 0.36);
        const axes = [
            { label: 'Centroid', val: Math.min(1, features.centroidHz / 4000) },
            { label: 'Rolloff', val: Math.min(1, features.rolloffHz / 6500) },
            { label: 'ZCR', val: Math.min(1, features.zcr / 0.35) },
            { label: 'Flux', val: Math.min(1, features.flux / 0.15) }
        ];

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
        for (let ring = 1; ring <= 3; ring++) {
            ctx.beginPath();
            ctx.arc(cx, cy, (rad * ring) / 3, 0, PI2);
            ctx.stroke();
        }

        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
            const ang = -Math.PI / 2 + (i * PI2) / 4;
            const vx = cx + Math.cos(ang) * rad * axes[i].val;
            const vy = cy + Math.sin(ang) * rad * axes[i].val;
            if (i === 0) ctx.moveTo(vx, vy);
            else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(167, 139, 250, 0.32)';
        ctx.fill();
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '11px ui-sans-serif, sans-serif';
        for (let i = 0; i < 4; i++) {
            const ang = -Math.PI / 2 + (i * PI2) / 4;
            const lx = cx + Math.cos(ang) * (rad + 18) - 20;
            const ly = cy + Math.sin(ang) * (rad + 14) + 4;
            ctx.fillText(axes[i].label, lx, ly);
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'mir-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'MIR Timbre Classifier');

        modalEl.innerHTML = [
            '<div class="mir-panel">',
            '  <div class="mir-header">',
            '    <div>',
            '      <h2 class="mir-title">Real-Time MIR Timbre &amp; Spectral Analyzer</h2>',
            '      <p class="mir-subtitle">Spectral Centroid, 85% Rolloff, Spectral Flux &amp; Zero-Crossing Rate</p>',
            '    </div>',
            '    <button type="button" class="mir-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="mir-controls">',
            '    <label class="mir-control">Preset',
            '      <select id="mir-preset">',
            '        <option value="dark-sub">Dark Sub Sine (110 Hz)</option>',
            '        <option value="warm-pad">Warm Triangle Pad (220 Hz)</option>',
            '        <option value="bright-lead">Bright Saw Lead (440 Hz)</option>',
            '        <option value="metallic-fm">Metallic FM Bell (523 Hz)</option>',
            '        <option value="perc-noise">Crisp Noise Burst</option>',
            '      </select>',
            '    </label>',
            '    <button type="button" id="mir-audio-toggle" class="mir-btn">Unmute Synth</button>',
            '    <button type="button" id="mir-mic-btn" class="mir-btn">Use Microphone</button>',
            '    <span class="mir-badge" id="mir-class-badge">Warm / Sub-Bass</span>',
            '  </div>',
            '  <div class="mir-canvases">',
            '    <canvas id="mir-spectrum-canvas" width="840" height="220"></canvas>',
            '    <canvas id="mir-timbre-canvas" width="840" height="230"></canvas>',
            '  </div>',
            '  <div class="mir-stats">',
            '    <span>Centroid: <strong id="mir-stat-centroid">0</strong> Hz</span>',
            '    <span>85% Rolloff: <strong id="mir-stat-rolloff">0</strong> Hz</span>',
            '    <span>ZCR: <strong id="mir-stat-zcr">0.000</strong></span>',
            '    <span>Flux: <strong id="mir-stat-flux">0.000</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const specCanvas = modalEl.querySelector('#mir-spectrum-canvas');
        const timbreCanvas = modalEl.querySelector('#mir-timbre-canvas');
        const presetSel = modalEl.querySelector('#mir-preset');
        const audioBtn = modalEl.querySelector('#mir-audio-toggle');
        const micBtn = modalEl.querySelector('#mir-mic-btn');
        const closeBtn = modalEl.querySelector('.mir-close');

        presetSel.addEventListener('change', function () {
            currentPreset = presetSel.value;
            sourceMode = 'synth';
            if (!audioMuted) startSynthAudio(currentPreset);
        });

        audioBtn.addEventListener('click', function () {
            audioMuted = !audioMuted;
            audioBtn.textContent = audioMuted ? 'Unmute Synth' : 'Mute Synth';
            if (audioMuted) {
                stopAudioGraph();
            } else {
                sourceMode = 'synth';
                startSynthAudio(currentPreset);
            }
        });

        micBtn.addEventListener('click', function () {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
            navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!audioCtx) audioCtx = new AudioCtx();
                stopAudioGraph();
                micStream = stream;
                const src = audioCtx.createMediaStreamSource(stream);
                analyser = audioCtx.createAnalyser();
                analyser.fftSize = 1024;
                src.connect(analyser);
                sourceMode = 'mic';
            }).catch(function () {
                sourceMode = 'synth';
            });
        });

        closeBtn.addEventListener('click', closeModal);

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            const sr = audioCtx ? audioCtx.sampleRate : 44100;
            let buf;
            if (sourceMode === 'mic' && analyser) {
                buf = new Float32Array(analyser.fftSize);
                analyser.getFloatTimeDomainData(buf);
            } else {
                simTime += 1 / 60;
                buf = generatePresetBuffer(currentPreset, sr, 1024, simTime);
            }

            const features = analyzeBuffer(buf, sr, prevMags, 1024);
            prevMags = features.magnitudes;

            renderSpectrumCanvas(specCanvas, features, sr);
            renderTimbreSpaceCanvas(timbreCanvas, features);

            modalEl.querySelector('#mir-stat-centroid').textContent = Math.round(features.centroidHz);
            modalEl.querySelector('#mir-stat-rolloff').textContent = Math.round(features.rolloffHz);
            modalEl.querySelector('#mir-stat-zcr').textContent = features.zcr.toFixed(3);
            modalEl.querySelector('#mir-stat-flux').textContent = features.flux.toFixed(4);
            modalEl.querySelector('#mir-class-badge').textContent = features.label;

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
        stopAudioGraph();
        if (modalEl) {
            modalEl.style.display = 'none';
        }
    }

    return {
        computeZeroCrossingRate: computeZeroCrossingRate,
        computeRmsEnergy: computeRmsEnergy,
        computeMagnitudeSpectrum: computeMagnitudeSpectrum,
        computeSpectralCentroid: computeSpectralCentroid,
        computeSpectralRolloff: computeSpectralRolloff,
        computeSpectralFlux: computeSpectralFlux,
        classifyTimbre: classifyTimbre,
        analyzeBuffer: analyzeBuffer,
        generatePresetBuffer: generatePresetBuffer,
        openModal: openModal,
        closeModal: closeModal
    };
}));
