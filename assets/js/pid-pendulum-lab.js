(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadePidPendulumLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function clamp(val, min, max) {
        return val < min ? min : (val > max ? max : val);
    }

    function createCartPoleSim(opts) {
        const options = opts || {};
        return {
            mc: options.mc != null ? options.mc : 1.0,
            mp: options.mp != null ? options.mp : 0.2,
            L: options.L != null ? options.L : 0.6,
            g: options.g != null ? options.g : 9.81,
            x: options.x != null ? options.x : 0,
            xDot: options.xDot != null ? options.xDot : 0,
            theta: options.theta != null ? options.theta : (10 * Math.PI) / 180,
            thetaDot: options.thetaDot != null ? options.thetaDot : 0,
            kp: options.kp != null ? options.kp : 75,
            ki: options.ki != null ? options.ki : 15,
            kd: options.kd != null ? options.kd : 18,
            integralLimit: options.integralLimit != null ? options.integralLimit : 0.6,
            maxForce: options.maxForce != null ? options.maxForce : 45,
            integral: 0,
            prevError: options.theta != null ? options.theta : (10 * Math.PI) / 180,
            filteredDeriv: 0,
            lastEffort: { p: 0, i: 0, d: 0, total: 0 }
        };
    }

    function derivatives(sim, s, force) {
        const totalMass = sim.mc + sim.mp;
        const pml = sim.mp * sim.L;
        const cosT = Math.cos(s[2]);
        const sinT = Math.sin(s[2]);
        const temp = (force + pml * s[3] * s[3] * sinT) / totalMass;
        const thetaAcc = (sim.g * sinT - cosT * temp) / (sim.L * (4 / 3 - (sim.mp * cosT * cosT) / totalMass));
        const xAcc = temp - (pml * thetaAcc * cosT) / totalMass;
        return [s[1], xAcc, s[3], thetaAcc];
    }

    function stepCartPole(sim, dt) {
        const err = sim.theta;
        sim.integral = clamp(sim.integral + err * dt, -sim.integralLimit, sim.integralLimit);
        const rawDeriv = (err - sim.prevError) / Math.max(1e-5, dt);
        sim.filteredDeriv = 0.28 * rawDeriv + 0.72 * sim.filteredDeriv;
        sim.prevError = err;

        const pTerm = sim.kp * err;
        const iTerm = sim.ki * sim.integral;
        const dTerm = sim.kd * sim.filteredDeriv;
        const centerTerm = -0.1 * sim.x - 0.3 * sim.xDot;
        const force = clamp(pTerm + iTerm + dTerm + centerTerm, -sim.maxForce, sim.maxForce);

        sim.lastEffort = { p: pTerm, i: iTerm, d: dTerm, total: force };

        // RK4 integration
        const s0 = [sim.x, sim.xDot, sim.theta, sim.thetaDot];
        const k1 = derivatives(sim, s0, force);
        const s1 = s0.map(function (v, idx) { return v + 0.5 * dt * k1[idx]; });
        const k2 = derivatives(sim, s1, force);
        const s2 = s0.map(function (v, idx) { return v + 0.5 * dt * k2[idx]; });
        const k3 = derivatives(sim, s2, force);
        const s3 = s0.map(function (v, idx) { return v + dt * k3[idx]; });
        const k4 = derivatives(sim, s3, force);

        sim.x += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
        sim.xDot += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
        sim.theta += (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
        sim.thetaDot += (dt / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);

        return sim.lastEffort;
    }

    function applyPoke(sim, impulseRadPerSec) {
        sim.thetaDot += impulseRadPerSec;
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let rafId = null;
    let sim = createCartPoleSim();
    let history = [];

    function renderCartPole(canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        const trackY = h * 0.72;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(40, trackY);
        ctx.lineTo(w - 40, trackY);
        ctx.stroke();

        const cx = w * 0.5 + clamp(sim.x * 75, -w * 0.38, w * 0.38);
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.fillRect(cx - 32, trackY - 18, 64, 28);
        ctx.strokeRect(cx - 32, trackY - 18, 64, 28);

        const poleLenPx = 120;
        const tipX = cx + Math.sin(sim.theta) * poleLenPx;
        const tipY = (trackY - 18) - Math.cos(sim.theta) * poleLenPx;

        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, trackY - 18);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(tipX, tipY, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#f43f5e';
        ctx.fill();
    }

    function renderPidChart(canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.beginPath();
        ctx.moveTo(0, h * 0.5);
        ctx.lineTo(w, h * 0.5);
        ctx.stroke();

        const keys = [
            { k: 'p', color: '#38bdf8' },
            { k: 'i', color: '#34d399' },
            { k: 'd', color: '#f472b6' }
        ];
        for (let c = 0; c < keys.length; c++) {
            const item = keys[c];
            ctx.beginPath();
            for (let i = 0; i < history.length; i++) {
                const x = (i / Math.max(1, history.length - 1)) * w;
                const y = h * 0.5 - clamp(history[i][item.k] / 35, -1, 1) * (h * 0.42);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = item.color;
            ctx.lineWidth = 1.6;
            ctx.stroke();
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'pid-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'PID Inverted Pendulum Lab');

        modalEl.innerHTML = [
            '<div class="pid-panel">',
            '  <div class="pid-header">',
            '    <div>',
            '      <h2 class="pid-title">PID Controller &amp; Inverted Pendulum Sandbox</h2>',
            '      <p class="pid-subtitle">RK4 cart-pole dynamics, anti-windup PID &amp; scrolling P/I/D strip chart</p>',
            '    </div>',
            '    <button type="button" class="pid-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="pid-controls">',
            '    <label class="pid-control">Kp <input id="pid-kp" type="range" min="10" max="100" step="2" value="58"></label>',
            '    <label class="pid-control">Ki <input id="pid-ki" type="range" min="0" max="40" step="1" value="12"></label>',
            '    <label class="pid-control">Kd <input id="pid-kd" type="range" min="0" max="30" step="1" value="14"></label>',
            '    <button type="button" id="pid-poke-l" class="pid-btn">Poke Left</button>',
            '    <button type="button" id="pid-poke-r" class="pid-btn">Poke Right</button>',
            '    <button type="button" id="pid-reset" class="pid-btn pid-btn-accent">Reset (10 deg)</button>',
            '  </div>',
            '  <div class="pid-canvases">',
            '    <canvas id="pid-cart-canvas" width="840" height="220"></canvas>',
            '    <canvas id="pid-chart-canvas" width="840" height="140"></canvas>',
            '  </div>',
            '  <div class="pid-stats">',
            '    <span>Tilt: <strong id="pid-stat-deg">10.0</strong> deg</span>',
            '    <span>Effort: <strong id="pid-stat-f">0.0</strong> N</span>',
            '    <span>Legend: <strong>P (Cyan) / I (Green) / D (Pink)</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const cartCanvas = modalEl.querySelector('#pid-cart-canvas');
        const chartCanvas = modalEl.querySelector('#pid-chart-canvas');

        modalEl.querySelector('#pid-kp').addEventListener('input', function (e) { sim.kp = parseFloat(e.target.value); });
        modalEl.querySelector('#pid-ki').addEventListener('input', function (e) { sim.ki = parseFloat(e.target.value); });
        modalEl.querySelector('#pid-kd').addEventListener('input', function (e) { sim.kd = parseFloat(e.target.value); });
        modalEl.querySelector('#pid-poke-l').addEventListener('click', function () { applyPoke(sim, -1.6); });
        modalEl.querySelector('#pid-poke-r').addEventListener('click', function () { applyPoke(sim, 1.6); });
        modalEl.querySelector('#pid-reset').addEventListener('click', function () {
            sim = createCartPoleSim({ kp: sim.kp, ki: sim.ki, kd: sim.kd });
            history = [];
        });
        modalEl.querySelector('.pid-close').addEventListener('click', closeModal);

        function loop() {
            if (!modalEl || modalEl.style.display === 'none') return;
            const eff = stepCartPole(sim, 1 / 60);
            history.push(eff);
            if (history.length > 180) history.shift();
            renderCartPole(cartCanvas);
            renderPidChart(chartCanvas);
            modalEl.querySelector('#pid-stat-deg').textContent = ((sim.theta * 180) / Math.PI).toFixed(1);
            modalEl.querySelector('#pid-stat-f').textContent = eff.total.toFixed(1);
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
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        createCartPoleSim: createCartPoleSim,
        stepCartPole: stepCartPole,
        applyPoke: applyPoke,
        openModal: openModal,
        closeModal: closeModal
    };
}));
