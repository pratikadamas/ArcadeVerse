(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeAmbisonics2DPanner = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const INV_SQRT2 = Math.SQRT1_2;
    const SQRT2 = Math.SQRT2;
    const PI = Math.PI;
    const PI2 = Math.PI * 2;

    function encodeFoa2D(signal, azimuthRad) {
        return {
            W: signal * INV_SQRT2,
            X: signal * Math.cos(azimuthRad),
            Y: signal * Math.sin(azimuthRad)
        };
    }

    function rotateFoa2D(bFormat, yawRad) {
        const c = Math.cos(yawRad);
        const s = Math.sin(yawRad);
        return {
            W: bFormat.W,
            X: bFormat.X * c + bFormat.Y * s,
            Y: -bFormat.X * s + bFormat.Y * c
        };
    }

    function computeFoaEnergy(bFormat) {
        return bFormat.W * bFormat.W + bFormat.X * bFormat.X + bFormat.Y * bFormat.Y;
    }

    function decodeVirtualMic(bFormat, micAzimuthRad, patternAlpha) {
        const alpha = patternAlpha != null ? patternAlpha : 0.5;
        const omni = bFormat.W * SQRT2;
        const dir = bFormat.X * Math.cos(micAzimuthRad) + bFormat.Y * Math.sin(micAzimuthRad);
        return (1 - alpha) * omni + alpha * dir;
    }

    function decodeSpeakerArray(bFormat, speakerAnglesRad, patternAlpha) {
        const out = new Float64Array(speakerAnglesRad.length);
        for (let i = 0; i < speakerAnglesRad.length; i++) {
            out[i] = decodeVirtualMic(bFormat, speakerAnglesRad[i], patternAlpha);
        }
        return out;
    }

    // --- Interactive Modal & Web Audio Controller ---
    let modalEl = null;
    let rafId = null;
    let audioCtx = null;
    let scriptNode = null;
    let audioEnabled = false;
    let sourceAzimuth = 0.55;
    let listenerYaw = 0;
    let patternAlpha = 0.5;
    let arrayMode = 'stereo';
    let oscPhase = 0;
    let dragging = false;

    function getSpeakerAngles() {
        if (arrayMode === 'quad') {
            return [-PI * 0.25, PI * 0.25, PI * 0.75, -PI * 0.75];
        }
        return [-PI / 6, PI / 6];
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

        scriptNode = audioCtx.createScriptProcessor(512, 0, 2);
        scriptNode.onaudioprocess = function (ev) {
            const outL = ev.outputBuffer.getChannelData(0);
            const outR = ev.outputBuffer.getChannelData(1);
            const sr = audioCtx.sampleRate;
            for (let i = 0; i < outL.length; i++) {
                oscPhase = (oscPhase + 220 / sr) % 1;
                const sig = Math.sin(PI2 * oscPhase) * 0.25;
                const foa = rotateFoa2D(encodeFoa2D(sig, sourceAzimuth), listenerYaw);
                const spk = decodeSpeakerArray(foa, [-PI / 6, PI / 6], patternAlpha);
                outL[i] = spk[1];
                outR[i] = spk[0];
            }
        };
        scriptNode.connect(audioCtx.destination);
    }

    function renderPolarCanvas(canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const cx = w * 0.5;
        const cy = h * 0.5;
        const rad = Math.min(w, h) * 0.38;

        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        // Polar rings
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
        ctx.lineWidth = 1;
        for (let r = 1; r <= 3; r++) {
            ctx.beginPath();
            ctx.arc(cx, cy, (rad * r) / 3, 0, PI2);
            ctx.stroke();
        }

        // Virtual speaker cardioid / hypercardioid polar lobes
        const speakers = getSpeakerAngles();
        const colors = ['#38bdf8', '#fbbf24', '#34d399', '#f472b6'];
        for (let s = 0; s < speakers.length; s++) {
            const spkAng = speakers[s];
            ctx.beginPath();
            for (let a = 0; a <= 72; a++) {
                const theta = (a / 72) * PI2;
                const gain = Math.abs((1 - patternAlpha) + patternAlpha * Math.cos(theta - spkAng));
                const r = rad * 0.85 * gain;
                const px = cx + Math.sin(theta) * r;
                const py = cy - Math.cos(theta) * r;
                if (a === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.strokeStyle = colors[s % colors.length];
            ctx.lineWidth = 1.6;
            ctx.stroke();
        }

        // Listener yaw indicator
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.sin(listenerYaw) * 26, cy - Math.cos(listenerYaw) * 26);
        ctx.stroke();

        // Draggable sound source
        const sx = cx + Math.sin(sourceAzimuth) * rad * 0.88;
        const sy = cy - Math.cos(sourceAzimuth) * rad * 0.88;
        ctx.beginPath();
        ctx.arc(sx, sy, 9, 0, PI2);
        ctx.fillStyle = '#f43f5e';
        ctx.fill();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        if (modalEl) {
            const foa = rotateFoa2D(encodeFoa2D(1.0, sourceAzimuth), listenerYaw);
            modalEl.querySelector('#amb-stat-w').textContent = foa.W.toFixed(3);
            modalEl.querySelector('#amb-stat-x').textContent = foa.X.toFixed(3);
            modalEl.querySelector('#amb-stat-y').textContent = foa.Y.toFixed(3);
            modalEl.querySelector('#amb-stat-e').textContent = computeFoaEnergy(foa).toFixed(3);
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'amb-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Ambisonics 2D Panner & Decoder');

        modalEl.innerHTML = [
            '<div class="amb-panel">',
            '  <div class="amb-header">',
            '    <div>',
            '      <h2 class="amb-title">First-Order Ambisonics (W, X, Y) 2D Panner &amp; Decoder</h2>',
            '      <p class="amb-subtitle">B-format encoding, 2D soundfield rotation &amp; virtual microphone polar lobes</p>',
            '    </div>',
            '    <button type="button" class="amb-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="amb-controls">',
            '    <label class="amb-control">Pattern',
            '      <select id="amb-pattern">',
            '        <option value="0.5" selected>Cardioid (0.50)</option>',
            '        <option value="0.75">Hypercardioid (0.75)</option>',
            '        <option value="1.0">Figure-8 (1.00)</option>',
            '        <option value="0.0">Omni (0.00)</option>',
            '      </select>',
            '    </label>',
            '    <label class="amb-control">Array',
            '      <select id="amb-array">',
            '        <option value="stereo" selected>Stereo (+/-30 deg)</option>',
            '        <option value="quad">Quad (+/-45, +/-135)</option>',
            '      </select>',
            '    </label>',
            '    <label class="amb-control">Listener Yaw: <span id="amb-yaw-val">0</span> deg',
            '      <input id="amb-yaw" type="range" min="-180" max="180" step="2" value="0">',
            '    </label>',
            '    <button type="button" id="amb-audio" class="amb-btn">Enable Audio</button>',
            '  </div>',
            '  <div class="amb-canvas-wrap">',
            '    <canvas id="amb-canvas" width="420" height="320"></canvas>',
            '  </div>',
            '  <div class="amb-stats">',
            '    <span>W: <strong id="amb-stat-w">0.707</strong></span>',
            '    <span>X: <strong id="amb-stat-x">0.000</strong></span>',
            '    <span>Y: <strong id="amb-stat-y">0.000</strong></span>',
            '    <span>Energy: <strong id="amb-stat-e">1.500</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#amb-canvas');
        const patSel = modalEl.querySelector('#amb-pattern');
        const arrSel = modalEl.querySelector('#amb-array');
        const yawIn = modalEl.querySelector('#amb-yaw');
        const audioBtn = modalEl.querySelector('#amb-audio');

        patSel.addEventListener('change', function () { patternAlpha = parseFloat(patSel.value); });
        arrSel.addEventListener('change', function () { arrayMode = arrSel.value; });
        yawIn.addEventListener('input', function () {
            const deg = parseFloat(yawIn.value);
            modalEl.querySelector('#amb-yaw-val').textContent = String(deg);
            listenerYaw = (deg * PI) / 180;
        });
        audioBtn.addEventListener('click', function () {
            toggleAudio(!audioEnabled);
            audioBtn.textContent = audioEnabled ? 'Mute Audio' : 'Enable Audio';
        });
        modalEl.querySelector('.amb-close').addEventListener('click', closeModal);

        function updateSourceFromEvent(ev) {
            const rect = canvas.getBoundingClientRect();
            const sx = (ev.clientX - rect.left) * (canvas.width / rect.width) - canvas.width * 0.5;
            const sy = (ev.clientY - rect.top) * (canvas.height / rect.height) - canvas.height * 0.5;
            sourceAzimuth = Math.atan2(sx, -sy);
        }

        canvas.addEventListener('mousedown', function (ev) { dragging = true; updateSourceFromEvent(ev); });
        canvas.addEventListener('mousemove', function (ev) { if (dragging) updateSourceFromEvent(ev); });
        window.addEventListener('mouseup', function () { dragging = false; });

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            renderPolarCanvas(canvas);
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
        encodeFoa2D: encodeFoa2D,
        rotateFoa2D: rotateFoa2D,
        computeFoaEnergy: computeFoaEnergy,
        decodeVirtualMic: decodeVirtualMic,
        decodeSpeakerArray: decodeSpeakerArray,
        openModal: openModal,
        closeModal: closeModal
    };
}));


/* Issue #4351: Reduced-Motion & Visibility Loop Guard */
(function initLoopGuard_4351() {
  if (typeof window === "undefined") return;
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const state = { paused: Boolean(mq && mq.matches) || Boolean(typeof document !== "undefined" && document.hidden) };
  function syncState() {
    state.paused = Boolean(mq && mq.matches) || Boolean(typeof document !== "undefined" && document.hidden);
    window.__avLoopPaused_4351 = state.paused;
  }
  syncState();
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", syncState);
  }
  if (mq && typeof mq.addEventListener === "function") {
    mq.addEventListener("change", syncState);
  }
  window.addEventListener("message", function (event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") {
      state.paused = true;
      window.__avLoopPaused_4351 = true;
    }
  });
})();
