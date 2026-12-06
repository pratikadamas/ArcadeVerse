(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeCqtSpectrogram = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI2 = Math.PI * 2;
    const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

    function freqToNoteName(freqHz) {
        const midi = Math.round(69 + 12 * Math.log2(freqHz / 440));
        const name = NOTE_NAMES[((midi % 12) + 12) % 12];
        const octave = Math.floor(midi / 12) - 1;
        return name + octave;
    }

    function createCqtKernelBank(opts) {
        const options = opts || {};
        const sampleRate = options.sampleRate || 44100;
        const fMin = options.fMin || 65.40639132514966; // C2
        const binsPerOctave = options.binsPerOctave || 12;
        const octaves = options.octaves || 5;
        const totalBins = binsPerOctave * octaves;
        const maxWindowSize = options.maxWindowSize || 4096;

        const Q = 1 / (Math.pow(2, 1 / binsPerOctave) - 1);
        const kernels = new Array(totalBins);

        for (let k = 0; k < totalBins; k++) {
            const freqHz = fMin * Math.pow(2, k / binsPerOctave);
            const rawLen = Math.ceil((Q * sampleRate) / freqHz);
            const winLen = Math.max(16, Math.min(maxWindowSize, rawLen));
            const re = new Float32Array(winLen);
            const im = new Float32Array(winLen);
            const denom = Math.max(1, winLen - 1);
            const invLen = 1 / winLen;

            for (let n = 0; n < winLen; n++) {
                const hann = (0.5 - 0.5 * Math.cos((PI2 * n) / denom)) * invLen;
                const phase = (PI2 * freqHz * n) / sampleRate;
                re[n] = hann * Math.cos(phase);
                im[n] = -hann * Math.sin(phase);
            }

            kernels[k] = {
                bin: k,
                freqHz: freqHz,
                noteName: freqToNoteName(freqHz),
                winLen: winLen,
                re: re,
                im: im
            };
        }

        return {
            sampleRate: sampleRate,
            fMin: fMin,
            binsPerOctave: binsPerOctave,
            octaves: octaves,
            totalBins: totalBins,
            Q: Q,
            maxWindowSize: maxWindowSize,
            kernels: kernels
        };
    }

    function computeCqt(bank, samples) {
        const mags = new Float32Array(bank.totalBins);
        const sLen = samples.length;

        for (let k = 0; k < bank.totalBins; k++) {
            const kern = bank.kernels[k];
            const wLen = kern.winLen;
            const offset = Math.max(0, sLen - wLen);
            const count = Math.min(sLen, wLen);
            const kRe = kern.re;
            const kIm = kern.im;

            let sumRe = 0;
            let sumIm = 0;
            for (let n = 0; n < count; n++) {
                const x = samples[offset + n];
                sumRe += x * kRe[n];
                sumIm += x * kIm[n];
            }
            mags[k] = 2 * Math.hypot(sumRe, sumIm);
        }
        return mags;
    }

    function computeChroma(bank, magnitudes) {
        const chroma = new Float32Array(12);
        const ratio = bank.binsPerOctave / 12;

        for (let k = 0; k < bank.totalBins; k++) {
            const pc = Math.floor(k / ratio) % 12;
            chroma[pc] += magnitudes[k];
        }

        let maxVal = 1e-6;
        for (let i = 0; i < 12; i++) {
            if (chroma[i] > maxVal) maxVal = chroma[i];
        }
        for (let i = 0; i < 12; i++) {
            chroma[i] /= maxVal;
        }
        return chroma;
    }

    function findTopPeaks(bank, magnitudes, maxPeaks) {
        const limit = maxPeaks || 5;
        const peaks = [];
        for (let k = 1; k < bank.totalBins - 1; k++) {
            const m = magnitudes[k];
            if (m > magnitudes[k - 1] && m >= magnitudes[k + 1] && m > 0.04) {
                peaks.push({
                    bin: k,
                    freqHz: bank.kernels[k].freqHz,
                    noteName: bank.kernels[k].noteName,
                    magnitude: m
                });
            }
        }
        peaks.sort(function (a, b) { return b.magnitude - a.magnitude; });
        return peaks.slice(0, limit);
    }

    const CHORD_PRESETS = {
        'c-maj7': [130.81, 164.81, 196.0, 246.94, 329.63],
        'a-min9': [110.0, 164.81, 196.0, 246.94, 261.63],
        'd-sus4': [146.83, 196.0, 220.0, 293.66, 440.0],
        'f-lyd': [174.61, 220.0, 261.63, 329.63, 493.88]
    };

    function generateChordBuffer(chordId, sampleRate, length, timeOffset) {
        const sr = sampleRate || 44100;
        const len = length || 4096;
        const t0 = timeOffset || 0;
        const freqs = CHORD_PRESETS[chordId] || CHORD_PRESETS['c-maj7'];
        const buf = new Float32Array(len);
        const amp = 1 / freqs.length;

        for (let i = 0; i < len; i++) {
            const t = t0 + i / sr;
            let s = 0;
            for (let f = 0; f < freqs.length; f++) {
                s += Math.sin(PI2 * freqs[f] * t) * 0.75 +
                     Math.sin(PI2 * freqs[f] * 2 * t) * 0.25;
            }
            buf[i] = s * amp;
        }
        return buf;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let chordOscs = null;
    let masterGain = null;
    let audioEnabled = false;
    let currentChord = 'c-maj7';
    let bank = createCqtKernelBank({ sampleRate: 44100, binsPerOctave: 12, octaves: 5, maxWindowSize: 2048 });
    let simTime = 0;

    function stopChordAudio() {
        if (chordOscs) {
            for (let i = 0; i < chordOscs.length; i++) {
                try { chordOscs[i].stop(); } catch (_) {}
                try { chordOscs[i].disconnect(); } catch (_) {}
            }
            chordOscs = null;
        }
        if (masterGain) {
            try { masterGain.disconnect(); } catch (_) {}
            masterGain = null;
        }
    }

    function startChordAudio(chordId) {
        if (typeof window === 'undefined' || !audioEnabled) return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        stopChordAudio();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.14;
        masterGain.connect(audioCtx.destination);

        const freqs = CHORD_PRESETS[chordId] || CHORD_PRESETS['c-maj7'];
        chordOscs = freqs.map(function (f) {
            const osc = audioCtx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.value = f;
            osc.connect(masterGain);
            osc.start();
            return osc;
        });
    }

    function heatColor(val) {
        const v = Math.min(1, Math.max(0, val));
        const r = Math.round(v * 250);
        const g = Math.round(Math.pow(v, 1.5) * 210);
        const b = Math.round(40 + Math.sin(v * Math.PI) * 200);
        return 'rgb(' + r + ',' + g + ',' + b + ')';
    }

    function renderScrollingSpectrogram(canvas, mags) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        // Scroll left by 3px
        const colW = 3;
        ctx.drawImage(canvas, colW, 0, w - colW, h, 0, 0, w - colW, h);

        const bins = mags.length;
        const binH = h / bins;
        for (let k = 0; k < bins; k++) {
            const y = h - (k + 1) * binH;
            ctx.fillStyle = heatColor(mags[k] * 3.2);
            ctx.fillRect(w - colW, y, colW, Math.ceil(binH));
        }
    }

    function renderChromaWheel(canvas, chroma, peaks) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.34;
        const cy = h * 0.5;
        const rad = Math.min(w * 0.24, h * 0.38);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, PI2);
        ctx.stroke();

        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
            const ang = -Math.PI / 2 + (i * PI2) / 12;
            const r = rad * (0.15 + 0.85 * chroma[i]);
            const x = cx + Math.cos(ang) * r;
            const y = cy + Math.sin(ang) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '11px ui-monospace, monospace';
        for (let i = 0; i < 12; i++) {
            const ang = -Math.PI / 2 + (i * PI2) / 12;
            const lx = cx + Math.cos(ang) * (rad + 16) - 6;
            const ly = cy + Math.sin(ang) * (rad + 16) + 4;
            ctx.fillText(NOTE_NAMES[i], lx, ly);
        }

        // Right side: Top detected semitone partials
        const px0 = w * 0.65;
        ctx.fillStyle = '#94a3b8';
        ctx.font = '12px ui-sans-serif, sans-serif';
        ctx.fillText('Resolved CQT Peaks:', px0, 34);
        for (let i = 0; i < peaks.length; i++) {
            const p = peaks[i];
            ctx.fillStyle = '#e2e8f0';
            ctx.font = '12px ui-monospace, monospace';
            ctx.fillText(
                p.noteName.padEnd(4, ' ') + ' ' + p.freqHz.toFixed(1) + ' Hz',
                px0,
                60 + i * 24
            );
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'cqt-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Constant-Q Musical Spectrogram');

        modalEl.innerHTML = [
            '<div class="cqt-panel">',
            '  <div class="cqt-header">',
            '    <div>',
            '      <h2 class="cqt-title">Constant-Q Transform (CQT) Musical Spectrogram</h2>',
            '      <p class="cqt-subtitle">Logarithmic semitone/quarter-tone kernel bank, piano-roll &amp; chroma wheel</p>',
            '    </div>',
            '    <button type="button" class="cqt-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="cqt-controls">',
            '    <label class="cqt-control">Chord',
            '      <select id="cqt-chord">',
            '        <option value="c-maj7">C Major 7 (C3-E3-G3-B3-E4)</option>',
            '        <option value="a-min9">A Minor 9 (A2-E3-G3-B3-C4)</option>',
            '        <option value="d-sus4">D Sus4 (D3-G3-A3-D4-A4)</option>',
            '        <option value="f-lyd">F Lydian (F3-A3-C4-E4-B4)</option>',
            '      </select>',
            '    </label>',
            '    <label class="cqt-control">Resolution',
            '      <select id="cqt-bpo">',
            '        <option value="12" selected>12 bins/oct (Semitone)</option>',
            '        <option value="24">24 bins/oct (Quarter-tone)</option>',
            '      </select>',
            '    </label>',
            '    <button type="button" id="cqt-audio" class="cqt-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="cqt-canvases">',
            '    <canvas id="cqt-roll-canvas" width="840" height="230"></canvas>',
            '    <canvas id="cqt-chroma-canvas" width="840" height="210"></canvas>',
            '  </div>',
            '  <div class="cqt-stats">',
            '    <span>Range: <strong>C2 - B6 (5 Octaves)</strong></span>',
            '    <span>Q-Factor: <strong id="cqt-stat-q">16.8</strong></span>',
            '    <span>Bins: <strong id="cqt-stat-bins">60</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const rollCanvas = modalEl.querySelector('#cqt-roll-canvas');
        const chromaCanvas = modalEl.querySelector('#cqt-chroma-canvas');
        const chordSel = modalEl.querySelector('#cqt-chord');
        const bpoSel = modalEl.querySelector('#cqt-bpo');
        const audioBtn = modalEl.querySelector('#cqt-audio');
        const closeBtn = modalEl.querySelector('.cqt-close');

        const rollCtx = rollCanvas.getContext('2d');
        rollCtx.fillStyle = '#060a13';
        rollCtx.fillRect(0, 0, rollCanvas.width, rollCanvas.height);

        chordSel.addEventListener('change', function () {
            currentChord = chordSel.value;
            if (audioEnabled) startChordAudio(currentChord);
        });
        bpoSel.addEventListener('change', function () {
            const bpo = parseInt(bpoSel.value, 10);
            bank = createCqtKernelBank({ sampleRate: 44100, binsPerOctave: bpo, octaves: 5, maxWindowSize: 2048 });
            modalEl.querySelector('#cqt-stat-q').textContent = bank.Q.toFixed(1);
            modalEl.querySelector('#cqt-stat-bins').textContent = String(bank.totalBins);
        });
        audioBtn.addEventListener('click', function () {
            audioEnabled = !audioEnabled;
            audioBtn.textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
            if (audioEnabled) startChordAudio(currentChord);
            else stopChordAudio();
        });
        closeBtn.addEventListener('click', closeModal);

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            simTime += 1 / 60;
            const buf = generateChordBuffer(currentChord, bank.sampleRate, 2048, simTime);
            const mags = computeCqt(bank, buf);
            const chroma = computeChroma(bank, mags);
            const peaks = findTopPeaks(bank, mags, 5);

            renderScrollingSpectrogram(rollCanvas, mags);
            renderChromaWheel(chromaCanvas, chroma, peaks);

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
        audioEnabled = false;
        stopChordAudio();
        if (modalEl) {
            modalEl.style.display = 'none';
        }
    }

    return {
        freqToNoteName: freqToNoteName,
        createCqtKernelBank: createCqtKernelBank,
        computeCqt: computeCqt,
        computeChroma: computeChroma,
        findTopPeaks: findTopPeaks,
        generateChordBuffer: generateChordBuffer,
        openModal: openModal,
        closeModal: closeModal
    };
}));
