(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeMultitapTapeDelay = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const PI = Math.PI;

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function createTapeDelayEngine(opts) {
        const options = opts || {};
        const sampleRate = options.sampleRate || 44100;
        const maxDelaySec = options.maxDelaySec || 2.0;
        const bufferSize = Math.max(256, Math.ceil(sampleRate * maxDelaySec));

        const defaultHeads = [
            { enabled: true, delayMs: 160, gain: 0.75, pan: -0.65 },
            { enabled: true, delayMs: 320, gain: 0.58, pan: 0.65 },
            { enabled: true, delayMs: 480, gain: 0.44, pan: 0.0 }
        ];

        const heads = (options.heads || defaultHeads).map(function (h) {
            return {
                enabled: h.enabled !== false,
                delayMs: h.delayMs != null ? h.delayMs : 200,
                gain: h.gain != null ? h.gain : 0.6,
                pan: h.pan != null ? h.pan : 0
            };
        });

        return {
            sampleRate: sampleRate,
            bufferSize: bufferSize,
            bufL: new Float32Array(bufferSize),
            bufR: new Float32Array(bufferSize),
            writeIdx: 0,
            wowPhase: 0,
            wowRateHz: options.wowRateHz != null ? options.wowRateHz : 0.85,
            wowDepthMs: options.wowDepthMs != null ? options.wowDepthMs : 2.5,
            feedback: options.feedback != null ? options.feedback : 0.48,
            pingPong: options.pingPong !== false,
            dryMix: options.dryMix != null ? options.dryMix : 0.65,
            wetMix: options.wetMix != null ? options.wetMix : 0.85,
            heads: heads
        };
    }

    function resetTapeDelay(engine) {
        engine.bufL.fill(0);
        engine.bufR.fill(0);
        engine.writeIdx = 0;
        engine.wowPhase = 0;
    }

    function readInterpolated(buf, bufferSize, writeIdx, delaySamples) {
        const d = clamp(delaySamples, 1, bufferSize - 2);
        let readPos = writeIdx - d;
        while (readPos < 0) readPos += bufferSize;
        const idx0 = Math.floor(readPos) % bufferSize;
        const idx1 = (idx0 + 1) % bufferSize;
        const frac = readPos - Math.floor(readPos);
        return buf[idx0] * (1 - frac) + buf[idx1] * frac;
    }

    function processStereoSample(engine, inL, inR) {
        const sr = engine.sampleRate;
        const bufSize = engine.bufferSize;

        let wowOffsetMs = 0;
        if (engine.wowDepthMs > 0) {
            wowOffsetMs = Math.sin(engine.wowPhase) * engine.wowDepthMs;
            engine.wowPhase += (2 * PI * engine.wowRateHz) / sr;
            if (engine.wowPhase >= 2 * PI) engine.wowPhase -= 2 * PI;
        }

        let wetL = 0;
        let wetR = 0;

        for (let i = 0; i < engine.heads.length; i++) {
            const head = engine.heads[i];
            if (!head.enabled || head.gain <= 0) continue;

            const baseSamples = Math.round((head.delayMs * sr) / 1000);
            const modSamples = engine.wowDepthMs > 0 ? (wowOffsetMs * sr) / 1000 : 0;
            const delaySamples = Math.max(1, baseSamples + modSamples);

            const tapL = readInterpolated(engine.bufL, bufSize, engine.writeIdx, delaySamples);
            const tapR = readInterpolated(engine.bufR, bufSize, engine.writeIdx, delaySamples);
            const monoTap = 0.5 * (tapL + tapR);

            const panAngle = ((clamp(head.pan, -1, 1) + 1) * PI) / 4;
            const pL = Math.cos(panAngle);
            const pR = Math.sin(panAngle);

            wetL += (engine.pingPong ? tapL : monoTap) * head.gain * pL;
            wetR += (engine.pingPong ? tapR : monoTap) * head.gain * pR;
        }

        const fb = clamp(engine.feedback, 0, 0.96);
        const fbInL = engine.pingPong ? wetR * fb : wetL * fb;
        const fbInR = engine.pingPong ? wetL * fb : wetR * fb;

        engine.bufL[engine.writeIdx] = Math.tanh(inL + fbInL);
        engine.bufR[engine.writeIdx] = Math.tanh(inR + fbInR);
        engine.writeIdx = (engine.writeIdx + 1) % bufSize;

        const outL = Math.tanh(engine.dryMix * inL + engine.wetMix * wetL);
        const outR = Math.tanh(engine.dryMix * inR + engine.wetMix * wetR);
        return { left: outL, right: outR };
    }

    function processStereoBlock(engine, inBufL, inBufR) {
        const len = inBufL.length;
        const outL = new Float32Array(len);
        const outR = new Float32Array(len);
        for (let i = 0; i < len; i++) {
            const r = processStereoSample(engine, inBufL[i], inBufR ? inBufR[i] : inBufL[i]);
            outL[i] = r.left;
            outR[i] = r.right;
        }
        return { left: outL, right: outR };
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let scriptNode = null;
    let audioEnabled = false;
    let engine = createTapeDelayEngine();
    let pendingPluckSamples = 0;
    let pluckPhase = 0;
    let scopeL = new Float32Array(256);
    let scopeR = new Float32Array(256);
    let tapeScroll = 0;

    function triggerPluck() {
        pendingPluckSamples = Math.floor(engine.sampleRate * 0.045);
        pluckPhase = 0;
    }

    function nextInputSample() {
        if (pendingPluckSamples <= 0) return 0;
        pendingPluckSamples--;
        const env = pendingPluckSamples / (engine.sampleRate * 0.045);
        pluckPhase += 330 / engine.sampleRate;
        if (pluckPhase >= 1) pluckPhase -= 1;
        return (2 * pluckPhase - 1) * env * 0.85;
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

        if (engine.sampleRate !== audioCtx.sampleRate) {
            const oldHeads = engine.heads;
            const oldFb = engine.feedback;
            const oldPP = engine.pingPong;
            const oldWow = engine.wowDepthMs;
            engine = createTapeDelayEngine({
                sampleRate: audioCtx.sampleRate,
                heads: oldHeads,
                feedback: oldFb,
                pingPong: oldPP,
                wowDepthMs: oldWow
            });
        }

        scriptNode = audioCtx.createScriptProcessor(512, 0, 2);
        scriptNode.onaudioprocess = function (ev) {
            const outL = ev.outputBuffer.getChannelData(0);
            const outR = ev.outputBuffer.getChannelData(1);
            for (let i = 0; i < outL.length; i++) {
                const inp = nextInputSample();
                const res = processStereoSample(engine, inp, inp);
                outL[i] = res.left * 0.7;
                outR[i] = res.right * 0.7;
            }
            for (let i = 0; i < scopeL.length; i++) {
                scopeL[i] = outL[i];
                scopeR[i] = outR[i];
            }
        };
        scriptNode.connect(audioCtx.destination);
    }

    function renderTapeDiagram(canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        // Tape loop track
        const trackY = h * 0.56;
        const leftX = 70;
        const rightX = w - 70;

        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(leftX, trackY);
        ctx.lineTo(rightX, trackY);
        ctx.stroke();

        // Moving tape splice markers
        tapeScroll = (tapeScroll + 2.4 + Math.sin(engine.wowPhase) * (engine.wowDepthMs * 0.15)) % 48;
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        for (let x = leftX + tapeScroll; x < rightX; x += 48) {
            ctx.beginPath();
            ctx.moveTo(x, trackY - 4);
            ctx.lineTo(x, trackY + 4);
            ctx.stroke();
        }

        // Record head
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(leftX + 18, trackY - 26, 22, 20);
        ctx.fillStyle = '#fda4af';
        ctx.font = '11px ui-sans-serif, sans-serif';
        ctx.fillText('REC', leftX + 18, trackY - 32);

        // 3 Playback tape heads spaced by delayMs
        const maxMs = 700;
        for (let i = 0; i < engine.heads.length; i++) {
            const head = engine.heads[i];
            const hx = leftX + 75 + (clamp(head.delayMs, 40, maxMs) / maxMs) * (rightX - leftX - 110);
            ctx.fillStyle = head.enabled ? '#38bdf8' : '#1e293b';
            ctx.strokeStyle = head.enabled ? '#7dd3fc' : '#475569';
            ctx.lineWidth = 1.5;
            ctx.fillRect(hx - 12, trackY - 26, 24, 20);
            ctx.strokeRect(hx - 12, trackY - 26, 24, 20);

            ctx.fillStyle = head.enabled ? '#e0f2fe' : '#64748b';
            ctx.fillText('H' + (i + 1) + ' ' + Math.round(head.delayMs) + 'ms', hx - 22, trackY - 34);
            ctx.fillText('Pan ' + head.pan.toFixed(1), hx - 18, trackY + 22);
        }
    }

    function renderScope(canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        if (!audioEnabled) {
            for (let i = 0; i < scopeL.length; i++) {
                const inp = nextInputSample();
                const res = processStereoSample(engine, inp, inp);
                scopeL[i] = res.left;
                scopeR[i] = res.right;
            }
        }

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.beginPath();
        ctx.moveTo(0, h * 0.5);
        ctx.lineTo(w, h * 0.5);
        ctx.stroke();

        // Left channel (cyan)
        ctx.beginPath();
        for (let i = 0; i < scopeL.length; i++) {
            const x = (i / (scopeL.length - 1)) * w;
            const y = h * 0.5 - scopeL[i] * (h * 0.42);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Right channel (amber)
        ctx.beginPath();
        for (let i = 0; i < scopeR.length; i++) {
            const x = (i / (scopeR.length - 1)) * w;
            const y = h * 0.5 - scopeR[i] * (h * 0.42);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'mtd-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Multi-Tap Tape-Head Delay Matrix');

        modalEl.innerHTML = [
            '<div class="mtd-panel">',
            '  <div class="mtd-header">',
            '    <div>',
            '      <h2 class="mtd-title">Multi-Tap Ping-Pong Tape-Head Delay Matrix</h2>',
            '      <p class="mtd-subtitle">3-head Space-Echo topology, tanh tape saturation &amp; wow-modulation</p>',
            '    </div>',
            '    <button type="button" class="mtd-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="mtd-controls">',
            '    <label class="mtd-toggle"><input id="mtd-h1" type="checkbox" checked> Head 1 (160ms)</label>',
            '    <label class="mtd-toggle"><input id="mtd-h2" type="checkbox" checked> Head 2 (320ms)</label>',
            '    <label class="mtd-toggle"><input id="mtd-h3" type="checkbox" checked> Head 3 (480ms)</label>',
            '    <label class="mtd-toggle"><input id="mtd-pp" type="checkbox" checked> Ping-Pong</label>',
            '    <label class="mtd-control">Feedback: <span id="mtd-fb-val">0.48</span>',
            '      <input id="mtd-fb" type="range" min="0" max="0.92" step="0.02" value="0.48">',
            '    </label>',
            '    <label class="mtd-control">Wow: <span id="mtd-wow-val">2.5</span>ms',
            '      <input id="mtd-wow" type="range" min="0" max="8" step="0.5" value="2.5">',
            '    </label>',
            '    <button type="button" id="mtd-pluck" class="mtd-btn mtd-btn-accent">Trigger Pluck</button>',
            '    <button type="button" id="mtd-audio" class="mtd-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="mtd-canvases">',
            '    <canvas id="mtd-tape-canvas" width="840" height="170"></canvas>',
            '    <canvas id="mtd-scope-canvas" width="840" height="190"></canvas>',
            '  </div>',
            '  <div class="mtd-stats">',
            '    <span>Active Heads: <strong id="mtd-stat-heads">3 / 3</strong></span>',
            '    <span>Routing: <strong id="mtd-stat-mode">Ping-Pong</strong></span>',
            '    <span>Feedback: <strong id="mtd-stat-fb">48%</strong></span>',
            '    <span>Channels: <strong>L (Cyan) / R (Amber)</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const tapeCanvas = modalEl.querySelector('#mtd-tape-canvas');
        const scopeCanvas = modalEl.querySelector('#mtd-scope-canvas');
        const h1 = modalEl.querySelector('#mtd-h1');
        const h2 = modalEl.querySelector('#mtd-h2');
        const h3 = modalEl.querySelector('#mtd-h3');
        const pp = modalEl.querySelector('#mtd-pp');
        const fb = modalEl.querySelector('#mtd-fb');
        const wow = modalEl.querySelector('#mtd-wow');
        const pluckBtn = modalEl.querySelector('#mtd-pluck');
        const audioBtn = modalEl.querySelector('#mtd-audio');
        const closeBtn = modalEl.querySelector('.mtd-close');

        function syncHeads() {
            engine.heads[0].enabled = h1.checked;
            engine.heads[1].enabled = h2.checked;
            engine.heads[2].enabled = h3.checked;
            const active = (h1.checked ? 1 : 0) + (h2.checked ? 1 : 0) + (h3.checked ? 1 : 0);
            modalEl.querySelector('#mtd-stat-heads').textContent = active + ' / 3';
        }

        h1.addEventListener('change', syncHeads);
        h2.addEventListener('change', syncHeads);
        h3.addEventListener('change', syncHeads);
        pp.addEventListener('change', function () {
            engine.pingPong = pp.checked;
            modalEl.querySelector('#mtd-stat-mode').textContent = pp.checked ? 'Ping-Pong' : 'Parallel';
        });
        fb.addEventListener('input', function () {
            engine.feedback = parseFloat(fb.value);
            modalEl.querySelector('#mtd-fb-val').textContent = engine.feedback.toFixed(2);
            modalEl.querySelector('#mtd-stat-fb').textContent = Math.round(engine.feedback * 100) + '%';
        });
        wow.addEventListener('input', function () {
            engine.wowDepthMs = parseFloat(wow.value);
            modalEl.querySelector('#mtd-wow-val').textContent = engine.wowDepthMs.toFixed(1);
        });
        pluckBtn.addEventListener('click', triggerPluck);
        audioBtn.addEventListener('click', function () {
            toggleAudio(!audioEnabled);
            audioBtn.textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
        });
        closeBtn.addEventListener('click', closeModal);

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            renderTapeDiagram(tapeCanvas);
            renderScope(scopeCanvas);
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
        createTapeDelayEngine: createTapeDelayEngine,
        resetTapeDelay: resetTapeDelay,
        processStereoSample: processStereoSample,
        processStereoBlock: processStereoBlock,
        openModal: openModal,
        closeModal: closeModal
    };
}));
