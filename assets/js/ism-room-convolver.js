(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeIsmRoomConvolver = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SPEED_OF_SOUND = 343.0;

    function mirrorCoord(n, L, s) {
        return (n & 1) === 0 ? n * L + s : (n + 1) * L - s;
    }

    function computeImageSources(room, source, listener, opts) {
        const options = opts || {};
        const maxOrder = options.maxOrder != null ? options.maxOrder : 4;
        const wallR = options.wallReflectivity != null ? options.wallReflectivity : 0.75;
        const airAlpha = options.airAlpha != null ? options.airAlpha : 0.012;
        const c = options.speedOfSound || SPEED_OF_SOUND;

        const Lx = room.width;
        const Ly = room.depth;
        const Lz = room.height;

        const sources = [];
        for (let nx = -maxOrder; nx <= maxOrder; nx++) {
            const ix = mirrorCoord(nx, Lx, source.x);
            for (let ny = -maxOrder; ny <= maxOrder; ny++) {
                if (Math.abs(nx) + Math.abs(ny) > maxOrder) continue;
                const iy = mirrorCoord(ny, Ly, source.y);
                for (let nz = -maxOrder; nz <= maxOrder; nz++) {
                    const order = Math.abs(nx) + Math.abs(ny) + Math.abs(nz);
                    if (order > maxOrder) continue;
                    const iz = mirrorCoord(nz, Lz, source.z);

                    const dx = ix - listener.x;
                    const dy = iy - listener.y;
                    const dz = iz - listener.z;
                    const dist = Math.hypot(dx, dy, dz);
                    const delaySec = dist / c;
                    const amp = (Math.pow(wallR, order) * Math.exp(-airAlpha * dist)) / Math.max(0.25, dist);

                    sources.push({
                        order: order,
                        distance: dist,
                        delaySec: delaySec,
                        amplitude: amp,
                        x: ix,
                        y: iy,
                        z: iz
                    });
                }
            }
        }

        sources.sort(function (a, b) { return a.delaySec - b.delaySec; });
        return sources;
    }

    function synthesizeRoomIr(sources, sampleRate, durationSec) {
        const sr = sampleRate || 44100;
        const dur = durationSec || 1.2;
        const len = Math.max(64, Math.ceil(sr * dur));
        const ir = new Float32Array(len);

        for (let i = 0; i < sources.length; i++) {
            const idx = Math.round(sources[i].delaySec * sr);
            if (idx >= 0 && idx < len) {
                ir[idx] += sources[i].amplitude;
            }
        }

        let maxAbs = 1e-6;
        for (let i = 0; i < len; i++) {
            const a = Math.abs(ir[i]);
            if (a > maxAbs) maxAbs = a;
        }
        if (maxAbs > 1.0) {
            for (let i = 0; i < len; i++) ir[i] /= maxAbs;
        }
        return ir;
    }

    // --- Interactive Modal & Web Audio ConvolverNode ---
    let modalEl = null;
    let audioCtx = null;
    let room = { width: 8.0, depth: 6.0, height: 3.5 };
    let sourcePos = { x: 2.2, y: 2.0, z: 1.5 };
    let listenerPos = { x: 5.8, y: 4.0, z: 1.5 };
    let wallReflectivity = 0.78;
    let maxOrder = 4;

    function auditionConvolver(irData) {
        if (typeof window === 'undefined') return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const irBuf = audioCtx.createBuffer(1, irData.length, audioCtx.sampleRate);
        irBuf.getChannelData(0).set(irData);

        const conv = audioCtx.createConvolver();
        conv.buffer = irBuf;

        const osc = audioCtx.createOscillator();
        const env = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = 330;

        const now = audioCtx.currentTime;
        env.gain.setValueAtTime(0.4, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

        osc.connect(env);
        env.connect(conv);
        conv.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'irc-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'ISM Room Convolver Designer');

        modalEl.innerHTML = [
            '<div class="irc-panel">',
            '  <div class="irc-header">',
            '    <div>',
            '      <h2 class="irc-title">3D Image-Source Room-Impulse &amp; Convolver Designer</h2>',
            '      <p class="irc-subtitle">Order-4 virtual mirror reflections, air absorption &amp; AudioBuffer IR</p>',
            '    </div>',
            '    <button type="button" class="irc-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="irc-controls">',
            '    <label class="irc-control">Width <input id="irc-w" type="range" min="4" max="20" step="0.5" value="8.0"></label>',
            '    <label class="irc-control">Depth <input id="irc-d" type="range" min="4" max="16" step="0.5" value="6.0"></label>',
            '    <label class="irc-control">Reflect <input id="irc-r" type="range" min="0.2" max="0.95" step="0.05" value="0.78"></label>',
            '    <button type="button" id="irc-audition" class="irc-btn irc-btn-accent">Audition Impulse</button>',
            '  </div>',
            '  <div class="irc-canvases">',
            '    <canvas id="irc-room-canvas" width="380" height="220"></canvas>',
            '    <canvas id="irc-ir-canvas" width="440" height="220"></canvas>',
            '  </div>',
            '  <div class="irc-stats">',
            '    <span>Reflections: <strong id="irc-stat-cnt">0</strong></span>',
            '    <span>Direct Delay: <strong id="irc-stat-dir">0.0</strong> ms</span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const roomCanvas = modalEl.querySelector('#irc-room-canvas');
        const irCanvas = modalEl.querySelector('#irc-ir-canvas');
        let currentIr = new Float32Array(1024);

        function refresh() {
            const sources = computeImageSources(room, sourcePos, listenerPos, {
                maxOrder: maxOrder,
                wallReflectivity: wallReflectivity
            });
            currentIr = synthesizeRoomIr(sources, 44100, 0.8);

            // Draw Room
            const rCtx = roomCanvas.getContext('2d');
            const rw = roomCanvas.width;
            const rh = roomCanvas.height;
            rCtx.fillStyle = '#060a13';
            rCtx.fillRect(0, 0, rw, rh);

            const scale = Math.min((rw - 40) / room.width, (rh - 40) / room.depth);
            const ox = (rw - room.width * scale) * 0.5;
            const oy = (rh - room.depth * scale) * 0.5;
            rCtx.strokeStyle = '#38bdf8';
            rCtx.lineWidth = 2;
            rCtx.strokeRect(ox, oy, room.width * scale, room.depth * scale);

            rCtx.fillStyle = '#fbbf24';
            rCtx.beginPath();
            rCtx.arc(ox + sourcePos.x * scale, oy + sourcePos.y * scale, 7, 0, Math.PI * 2);
            rCtx.fill();

            rCtx.fillStyle = '#34d399';
            rCtx.beginPath();
            rCtx.arc(ox + listenerPos.x * scale, oy + listenerPos.y * scale, 7, 0, Math.PI * 2);
            rCtx.fill();

            // Draw IR spikes
            const iCtx = irCanvas.getContext('2d');
            const iw = irCanvas.width;
            const ih = irCanvas.height;
            iCtx.fillStyle = '#060a13';
            iCtx.fillRect(0, 0, iw, ih);

            iCtx.strokeStyle = '#38bdf8';
            iCtx.lineWidth = 1.5;
            const maxView = Math.min(currentIr.length, Math.round(0.35 * 44100));
            for (let i = 0; i < maxView; i++) {
                if (currentIr[i] > 0.005) {
                    const x = (i / maxView) * iw;
                    const h = Math.min(1, currentIr[i] * 2.2) * (ih - 24);
                    iCtx.beginPath();
                    iCtx.moveTo(x, ih - 12);
                    iCtx.lineTo(x, ih - 12 - h);
                    iCtx.stroke();
                }
            }

            modalEl.querySelector('#irc-stat-cnt').textContent = String(sources.length);
            modalEl.querySelector('#irc-stat-dir').textContent = (sources[0].delaySec * 1000).toFixed(1);
        }

        modalEl.querySelector('#irc-w').addEventListener('input', function (e) { room.width = parseFloat(e.target.value); refresh(); });
        modalEl.querySelector('#irc-d').addEventListener('input', function (e) { room.depth = parseFloat(e.target.value); refresh(); });
        modalEl.querySelector('#irc-r').addEventListener('input', function (e) { wallReflectivity = parseFloat(e.target.value); refresh(); });
        modalEl.querySelector('#irc-audition').addEventListener('click', function () { auditionConvolver(currentIr); });
        modalEl.querySelector('.irc-close').addEventListener('click', closeModal);

        refresh();
    }

    function closeModal() {
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        SPEED_OF_SOUND: SPEED_OF_SOUND,
        computeImageSources: computeImageSources,
        synthesizeRoomIr: synthesizeRoomIr,
        openModal: openModal,
        closeModal: closeModal
    };
}));
