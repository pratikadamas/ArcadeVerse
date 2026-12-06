(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeKarplusBridgeArray = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const DEFAULT_TUNING_HZ = [82.41, 110.0, 146.83, 196.0, 246.94, 329.63];
    const DEFAULT_NAMES = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function createStringArray(opts) {
        const options = opts || {};
        const sampleRate = options.sampleRate || 44100;
        const freqs = options.frequencies || DEFAULT_TUNING_HZ;
        const names = options.names || DEFAULT_NAMES;

        const strings = freqs.map(function (freq, idx) {
            const exactDelay = Math.max(4, sampleRate / freq - 0.5);
            const len = Math.ceil(exactDelay) + 2;
            const intDelay = Math.floor(exactDelay);
            const frac = exactDelay - intDelay;

            return {
                index: idx,
                name: names[idx] || ('S' + (idx + 1)),
                freqHz: freq,
                exactDelay: exactDelay,
                intDelay: intDelay,
                frac: frac,
                buf: new Float32Array(len),
                writeIdx: 0,
                prevSample: 0,
                energy: 0
            };
        });

        return {
            sampleRate: sampleRate,
            strings: strings,
            decay: options.decay != null ? options.decay : 0.996,
            damping: options.damping != null ? options.damping : 0.22,
            coupling: options.coupling != null ? options.coupling : 0.08,
            pluckPosition: options.pluckPosition != null ? options.pluckPosition : 0.24,
            bridgeState: 0,
            seed: 1337
        };
    }

    function nextRand(arr) {
        arr.seed = (arr.seed * 1664525 + 1013904223) >>> 0;
        return (arr.seed / 4294967296) * 2 - 1;
    }

    function pluckString(arr, stringIndex, velocity, pluckPosOverride) {
        const s = arr.strings[stringIndex];
        if (!s) return;
        const vel = clamp(velocity != null ? velocity : 0.9, 0.05, 1.0);
        const pos = clamp(pluckPosOverride != null ? pluckPosOverride : arr.pluckPosition, 0.05, 0.5);
        const N = s.intDelay;
        const raw = new Float32Array(N);

        for (let i = 0; i < N; i++) {
            raw[i] = nextRand(arr) * vel;
        }

        // Karplus-Strong-II pluck-position comb filter: x[n] - x[n - round(pos * N)]
        const combOffset = Math.max(1, Math.round(pos * N));
        for (let i = 0; i < N; i++) {
            const delayed = i >= combOffset ? raw[i - combOffset] : 0;
            const idx = (s.writeIdx + i) % s.buf.length;
            s.buf[idx] += clamp((raw[i] - delayed) * 0.65, -1, 1);
        }
    }

    function stepSample(arr) {
        const strings = arr.strings;
        const count = strings.length;
        const damp = clamp(arr.damping, 0.02, 0.48);
        const decay = clamp(arr.decay, 0.95, 0.9995);
        const coupling = clamp(arr.coupling, 0, 0.45);

        const filtered = new Float64Array(count);
        let sumBridge = 0;

        for (let k = 0; k < count; k++) {
            const s = strings[k];
            const len = s.buf.length;
            let r0 = s.writeIdx - s.intDelay;
            while (r0 < 0) r0 += len;
            const r1 = (r0 - 1 + len) % len;

            const delayed = s.buf[r0] * (1 - s.frac) + s.buf[r1] * s.frac;
            const lp = (1 - damp) * delayed + damp * s.prevSample;
            s.prevSample = lp;

            filtered[k] = lp * decay;
            sumBridge += filtered[k];
        }

        const meanBridge = sumBridge / count;
        // One-pole bridge admittance body filter
        arr.bridgeState = 0.7 * meanBridge + 0.3 * arr.bridgeState;

        let out = 0;
        for (let k = 0; k < count; k++) {
            const s = strings[k];
            const coupled = (1 - coupling) * filtered[k] + coupling * arr.bridgeState;
            s.buf[s.writeIdx] = clamp(coupled, -1.5, 1.5);
            s.writeIdx = (s.writeIdx + 1) % s.buf.length;
            s.energy = 0.995 * s.energy + 0.005 * (coupled * coupled);
            out += coupled;
        }

        return clamp(out / Math.sqrt(count), -1, 1);
    }

    function processBlock(arr, numSamples) {
        const out = new Float32Array(numSamples);
        for (let i = 0; i < numSamples; i++) {
            out[i] = stepSample(arr);
        }
        return out;
    }

    function computeTotalEnergy(arr) {
        let total = 0;
        for (let k = 0; k < arr.strings.length; k++) {
            const buf = arr.strings[k].buf;
            for (let i = 0; i < buf.length; i++) {
                total += buf[i] * buf[i];
            }
        }
        return total;
    }

    function computeStringEnergy(arr, stringIndex) {
        const s = arr.strings[stringIndex];
        if (!s) return 0;
        let sum = 0;
        for (let i = 0; i < s.buf.length; i++) {
            sum += s.buf[i] * s.buf[i];
        }
        return sum;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let scriptNode = null;
    let audioEnabled = false;
    let stringArray = createStringArray();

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

        if (stringArray.sampleRate !== audioCtx.sampleRate) {
            stringArray = createStringArray({
                sampleRate: audioCtx.sampleRate,
                damping: stringArray.damping,
                coupling: stringArray.coupling,
                pluckPosition: stringArray.pluckPosition
            });
        }

        scriptNode = audioCtx.createScriptProcessor(512, 0, 1);
        scriptNode.onaudioprocess = function (ev) {
            const out = ev.outputBuffer.getChannelData(0);
            for (let i = 0; i < out.length; i++) {
                out[i] = stepSample(stringArray) * 0.6;
            }
        };
        scriptNode.connect(audioCtx.destination);
    }

    function renderStringsCanvas(canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        const nutX = 72;
        const bridgeX = w - 84;
        const spanW = bridgeX - nutX;

        // Bridge block
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.fillRect(bridgeX, 24, 22, h - 48);
        ctx.strokeRect(bridgeX, 24, 22, h - 48);

        // Pluck position guide line
        const pluckX = nutX + stringArray.pluckPosition * spanW;
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.5)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pluckX, 20);
        ctx.lineTo(pluckX, h - 20);
        ctx.stroke();
        ctx.setLineDash([]);

        const strings = stringArray.strings;
        const rowH = (h - 60) / strings.length;

        for (let k = 0; k < strings.length; k++) {
            const s = strings[k];
            const y0 = 36 + k * rowH + rowH * 0.5;
            const amp = Math.min(22, Math.sqrt(s.energy) * 140);

            ctx.fillStyle = '#94a3b8';
            ctx.font = '12px ui-monospace, monospace';
            ctx.fillText(s.name + ' (' + Math.round(s.freqHz) + ')', 10, y0 + 4);

            ctx.beginPath();
            const pts = 64;
            for (let i = 0; i <= pts; i++) {
                const u = i / pts;
                const x = nutX + u * spanW;
                const idx = Math.floor(u * (s.intDelay - 1));
                const disp = s.buf[(s.writeIdx + idx) % s.buf.length] * 26 +
                             Math.sin(u * Math.PI) * amp * 0.4;
                const y = y0 + clamp(disp, -22, 22);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = amp > 0.4 ? '#38bdf8' : '#475569';
            ctx.lineWidth = 1.6 + k * 0.25;
            ctx.stroke();

            // Sympathetic energy meter bar on right
            const meterW = Math.min(46, Math.sqrt(s.energy) * 380);
            ctx.fillStyle = '#34d399';
            ctx.fillRect(bridgeX + 30, y0 - 5, meterW, 10);
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'kba-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Bridge-Coupled Karplus-Strong String Array');

        modalEl.innerHTML = [
            '<div class="kba-panel">',
            '  <div class="kba-header">',
            '    <div>',
            '      <h2 class="kba-title">Bridge-Coupled Karplus-Strong 6-String Array</h2>',
            '      <p class="kba-subtitle">Fractional-delay waveguides, pluck-position comb filtering &amp; sympathetic bridge resonance</p>',
            '    </div>',
            '    <button type="button" class="kba-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="kba-controls">',
            '    <label class="kba-control">Pluck Pos: <span id="kba-pos-val">0.24</span>',
            '      <input id="kba-pos" type="range" min="0.06" max="0.50" step="0.02" value="0.24">',
            '    </label>',
            '    <label class="kba-control">Damping: <span id="kba-damp-val">0.22</span>',
            '      <input id="kba-damp" type="range" min="0.04" max="0.46" step="0.02" value="0.22">',
            '    </label>',
            '    <label class="kba-control">Coupling: <span id="kba-coup-val">0.08</span>',
            '      <input id="kba-coup" type="range" min="0" max="0.35" step="0.01" value="0.08">',
            '    </label>',
            '    <button type="button" id="kba-strum" class="kba-btn kba-btn-accent">Pluck E2</button>',
            '    <button type="button" id="kba-audio" class="kba-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="kba-canvas-wrap">',
            '    <canvas id="kba-canvas" width="840" height="330"></canvas>',
            '    <div class="kba-hint">Click any string on the canvas to pluck it and watch sympathetic harmonics excite neighbor strings</div>',
            '  </div>',
            '  <div class="kba-stats">',
            '    <span>Strings: <strong>6 (E2 A2 D3 G3 B3 E4)</strong></span>',
            '    <span>Bridge Coupling: <strong id="kba-stat-coup">8%</strong></span>',
            '    <span>Pluck Position: <strong id="kba-stat-pos">24%</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#kba-canvas');
        const posInput = modalEl.querySelector('#kba-pos');
        const dampInput = modalEl.querySelector('#kba-damp');
        const coupInput = modalEl.querySelector('#kba-coup');
        const strumBtn = modalEl.querySelector('#kba-strum');
        const audioBtn = modalEl.querySelector('#kba-audio');
        const closeBtn = modalEl.querySelector('.kba-close');

        posInput.addEventListener('input', function () {
            stringArray.pluckPosition = parseFloat(posInput.value);
            modalEl.querySelector('#kba-pos-val').textContent = stringArray.pluckPosition.toFixed(2);
            modalEl.querySelector('#kba-stat-pos').textContent = Math.round(stringArray.pluckPosition * 100) + '%';
        });
        dampInput.addEventListener('input', function () {
            stringArray.damping = parseFloat(dampInput.value);
            modalEl.querySelector('#kba-damp-val').textContent = stringArray.damping.toFixed(2);
        });
        coupInput.addEventListener('input', function () {
            stringArray.coupling = parseFloat(coupInput.value);
            modalEl.querySelector('#kba-coup-val').textContent = stringArray.coupling.toFixed(2);
            modalEl.querySelector('#kba-stat-coup').textContent = Math.round(stringArray.coupling * 100) + '%';
        });
        strumBtn.addEventListener('click', function () {
            pluckString(stringArray, 0, 0.95);
        });
        audioBtn.addEventListener('click', function () {
            toggleAudio(!audioEnabled);
            audioBtn.textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
        });
        closeBtn.addEventListener('click', closeModal);

        canvas.addEventListener('click', function (ev) {
            const rect = canvas.getBoundingClientRect();
            const sx = (ev.clientX - rect.left) * (canvas.width / rect.width);
            const sy = (ev.clientY - rect.top) * (canvas.height / rect.height);
            const rowH = (canvas.height - 60) / stringArray.strings.length;
            const idx = clamp(Math.floor((sy - 36) / rowH), 0, stringArray.strings.length - 1);
            const pos = clamp((sx - 72) / (canvas.width - 156), 0.06, 0.5);
            pluckString(stringArray, idx, 0.95, pos);
        });

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            if (!audioEnabled) {
                processBlock(stringArray, 256);
            }
            renderStringsCanvas(canvas);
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
        createStringArray: createStringArray,
        pluckString: pluckString,
        stepSample: stepSample,
        processBlock: processBlock,
        computeTotalEnergy: computeTotalEnergy,
        computeStringEnergy: computeStringEnergy,
        openModal: openModal,
        closeModal: closeModal
    };
}));
