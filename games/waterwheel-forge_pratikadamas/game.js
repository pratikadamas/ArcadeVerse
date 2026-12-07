(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_waterwheel_forge_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 480;
    const SEGS = 12;

    function makeBlade(fn) {
        const arr = [];
        for (let i = 0; i < SEGS; i++) {
            const u = i / (SEGS - 1);
            arr.push(Math.max(0.25, Math.min(0.95, fn(u))));
        }
        return arr;
    }

    const ORDERS = [
        { id: 1, name: 'Camp Knife', target: makeBlade(function (u) { return 0.85 - u * 0.45; }) },
        { id: 2, name: 'Dirk Blade', target: makeBlade(function (u) { return 0.90 - u * 0.60; }) },
        { id: 3, name: 'Cleaver Tang', target: makeBlade(function (u) { return u < 0.3 ? 0.55 : 0.85; }) },
        { id: 4, name: 'Broadsword', target: makeBlade(function (u) { return 0.78 - u * 0.42; }) },
        { id: 5, name: 'Katana Taper', target: makeBlade(function (u) { return 0.82 * (1 - u * 0.55); }) },
        { id: 6, name: 'Kukri Curve', target: makeBlade(function (u) { return 0.55 + 0.30 * Math.sin(u * Math.PI); }) },
        { id: 7, name: 'Halberd Point', target: makeBlade(function (u) { return u > 0.65 ? 0.90 - (u - 0.65) * 1.6 : 0.62; }) },
        { id: 8, name: 'Rapier Foil', target: makeBlade(function (u) { return 0.72 - u * 0.45; }) },
        { id: 9, name: 'Scimitar Edge', target: makeBlade(function (u) { return 0.50 + 0.35 * Math.sin(u * Math.PI * 0.85); }) },
        { id: 10, name: 'Claymore', target: makeBlade(function (u) { return 0.85 - u * 0.50; }) },
        { id: 11, name: 'Kris Wave', target: makeBlade(function (u) { return 0.62 + 0.16 * Math.sin(u * Math.PI * 4); }) },
        { id: 12, name: 'Imperial Damascus', target: makeBlade(function (u) { return 0.45 + 0.40 * Math.pow(Math.sin(u * Math.PI), 1.5); }) }
    ];

    function loadProgress() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return { cleared: [] };
            const parsed = JSON.parse(raw);
            return { cleared: Array.isArray(parsed.cleared) ? parsed.cleared : [] };
        } catch (_) {
            return { cleared: [] };
        }
    }

    function saveProgress(prog) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
        } catch (_) {}
    }

    const canvas = document.getElementById('wf-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let lastTime = 0;

    function createOrderState(order) {
        return {
            order: order,
            billet: new Array(SEGS).fill(1.0),
            activeSeg: 5,
            sluice: 55,
            wheelAngle: 0,
            omega: 0.8,
            camPhase: 0,
            hammerLift: 0,
            temp: 1150,
            cracks: 0,
            sparks: [],
            status: 'playing'
        };
    }

    function loadOrder(idx) {
        currentIdx = Math.max(0, Math.min(ORDERS.length - 1, idx));
        state = createOrderState(ORDERS[currentIdx]);

        document.getElementById('wf-stage-title').textContent =
            'Order ' + state.order.id + ': ' + state.order.name;
        document.getElementById('wf-sluice').value = String(state.sluice);
        document.getElementById('wf-sluice-val').textContent = state.sluice + '%';
        document.getElementById('wf-overlay').classList.add('wf-hidden');
        updateHud();
        renderLevelGrid();
    }

    function computeAccuracy() {
        let err = 0;
        for (let i = 0; i < SEGS; i++) {
            err += Math.abs(state.billet[i] - state.order.target[i]);
        }
        return Math.max(0, Math.round(100 - (err / SEGS) * 145 - state.cracks * 5));
    }

    function blackBodyColor(tempC) {
        if (tempC >= 1050) return '#fef08a';
        if (tempC >= 900) return '#fb923c';
        if (tempC >= 720) return '#ef4444';
        return '#475569';
    }

    function triggerHammerBlow() {
        const seg = state.activeSeg;
        if (state.temp >= 720) {
            state.billet[seg] = Math.max(0.22, state.billet[seg] - 0.085);
            for (let i = 0; i < 8; i++) {
                state.sparks.push({
                    x: 560,
                    y: 295,
                    vx: (Math.random() - 0.5) * 180,
                    vy: -60 - Math.random() * 140,
                    life: 0.55
                });
            }
        } else {
            state.cracks++;
        }
    }

    function updateSimulation(dt) {
        if (!state || state.status !== 'playing') return;

        // Undershot waterwheel RPM inertia
        const targetOmega = (state.sluice / 100) * 3.8;
        state.omega += (targetOmega - state.omega) * Math.min(1, dt * 1.8);
        state.wheelAngle += state.omega * dt;

        // 4-lobe cam hammer cadence
        const prevCam = Math.floor(state.camPhase);
        state.camPhase += (state.omega * 2 / Math.PI) * dt;
        const curCam = Math.floor(state.camPhase);
        const frac = state.camPhase - curCam;
        state.hammerLift = frac < 0.7 ? frac / 0.7 : 0;

        if (curCam > prevCam && state.omega > 0.25) {
            triggerHammerBlow();
        }

        // Black-body cooling
        state.temp = Math.max(480, state.temp - 18 * dt);

        // Sparks
        const nextSparks = [];
        for (let i = 0; i < state.sparks.length; i++) {
            const sp = state.sparks[i];
            sp.life -= dt;
            sp.vy += 360 * dt;
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            if (sp.life > 0) nextSparks.push(sp);
        }
        state.sparks = nextSparks;
    }

    function finishBlade() {
        if (!state || state.status !== 'playing') return;
        const acc = computeAccuracy();
        if (acc >= 85) {
            state.status = 'won';
            if (!progress.cleared.includes(state.order.id)) {
                progress.cleared.push(state.order.id);
                saveProgress(progress);
            }
            document.getElementById('wf-overlay-title').textContent = 'Order ' + state.order.id + ' Forged';
            document.getElementById('wf-overlay-desc').textContent =
                'Damascus blade accuracy: ' + acc + '% (' + state.cracks + ' cold cracks).';
            document.getElementById('wf-next-btn').classList.toggle('wf-hidden', currentIdx >= ORDERS.length - 1);
            document.getElementById('wf-overlay').classList.remove('wf-hidden');
            renderLevelGrid();
        } else {
            state.status = 'lost';
            document.getElementById('wf-overlay-title').textContent = 'Blade Rejected (' + acc + '%)';
            document.getElementById('wf-overlay-desc').textContent =
                'Requires at least 85% accuracy. Draw the billet closer to the cyan profile.';
            document.getElementById('wf-next-btn').classList.add('wf-hidden');
            document.getElementById('wf-overlay').classList.remove('wf-hidden');
        }
    }

    function updateHud() {
        const rpm = Math.round((state.omega * 60) / (Math.PI * 2));
        document.getElementById('wf-temp').textContent = Math.round(state.temp) + ' C';
        document.getElementById('wf-acc').textContent = computeAccuracy() + '%';
        document.getElementById('wf-rpm').textContent = String(rpm);
        document.getElementById('wf-seg').textContent = (state.activeSeg + 1) + ' / ' + SEGS;
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Tailrace water channel at bottom
        ctx.fillStyle = '#0c4a6e';
        ctx.fillRect(0, 405, CANVAS_W, 75);

        // Undershot waterwheel on left
        const wx = 190;
        const wy = 290;
        const wr = 115;
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(wx, wy, wr, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 8; i++) {
            const a = state.wheelAngle + (i * Math.PI) / 4;
            ctx.strokeStyle = '#78350f';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(wx, wy);
            ctx.lineTo(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr);
            ctx.stroke();
        }

        // Anvil
        ctx.fillStyle = '#334155';
        ctx.fillRect(510, 325, 100, 80);

        // Trip-hammer head
        const hammerY = 235 - state.hammerLift * 65;
        ctx.fillStyle = '#64748b';
        ctx.fillRect(535, hammerY, 50, 48);

        // Billet positioned so activeSeg sits at x=560
        const segW = 28;
        const billetX0 = 560 - state.activeSeg * segW - segW * 0.5;
        const glowColor = blackBodyColor(state.temp);

        for (let i = 0; i < SEGS; i++) {
            const x = billetX0 + i * segW;
            const h = state.billet[i] * 48;
            ctx.fillStyle = glowColor;
            ctx.fillRect(x + 1, 325 - h, segW - 2, h);

            // Target profile line
            const th = state.order.target[i] * 48;
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 1, 325 - th, segW - 2, th);
        }

        // Sparks
        ctx.fillStyle = '#fde047';
        for (let i = 0; i < state.sparks.length; i++) {
            const sp = state.sparks[i];
            ctx.fillRect(sp.x, sp.y, 4, 4);
        }
    }

    function renderLevelGrid() {
        const grid = document.getElementById('wf-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < ORDERS.length; i++) {
            const o = ORDERS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'wf-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(o.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="wf-level-num">Order ' + o.id + '</span>' +
                '<span class="wf-level-name">' + o.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadOrder(idx);
                    document.getElementById('wf-levels-modal').classList.add('wf-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    document.getElementById('wf-sluice').addEventListener('input', function (ev) {
        state.sluice = parseInt(ev.target.value, 10);
        document.getElementById('wf-sluice-val').textContent = state.sluice + '%';
    });
    document.getElementById('wf-reheat-btn').addEventListener('click', function () {
        state.temp = 1150;
    });
    document.getElementById('wf-finish-btn').addEventListener('click', finishBlade);

    window.addEventListener('keydown', function (ev) {
        if (ev.key === 'a' || ev.key === 'A' || ev.key === 'ArrowLeft') {
            state.activeSeg = Math.max(0, state.activeSeg - 1);
        } else if (ev.key === 'd' || ev.key === 'D' || ev.key === 'ArrowRight') {
            state.activeSeg = Math.min(SEGS - 1, state.activeSeg + 1);
        } else if (ev.key === 'w' || ev.key === 'W') {
            state.sluice = Math.min(100, state.sluice + 5);
            document.getElementById('wf-sluice').value = String(state.sluice);
            document.getElementById('wf-sluice-val').textContent = state.sluice + '%';
        } else if (ev.key === 's' || ev.key === 'S') {
            state.sluice = Math.max(0, state.sluice - 5);
            document.getElementById('wf-sluice').value = String(state.sluice);
            document.getElementById('wf-sluice-val').textContent = state.sluice + '%';
        } else if (ev.key === 'f' || ev.key === 'F') {
            state.temp = 1150;
        } else if (ev.key === ' ') {
            ev.preventDefault();
            finishBlade();
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadOrder(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('wf-help-modal').classList.toggle('wf-hidden');
        }
    });

    document.getElementById('wf-reset-btn').addEventListener('click', function () { loadOrder(currentIdx); });
    document.getElementById('wf-retry-btn').addEventListener('click', function () { loadOrder(currentIdx); });
    document.getElementById('wf-next-btn').addEventListener('click', function () { loadOrder(currentIdx + 1); });
    document.getElementById('wf-help-btn').addEventListener('click', function () {
        document.getElementById('wf-help-modal').classList.remove('wf-hidden');
    });
    document.getElementById('wf-help-close').addEventListener('click', function () {
        document.getElementById('wf-help-modal').classList.add('wf-hidden');
    });
    document.getElementById('wf-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('wf-levels-modal').classList.remove('wf-hidden');
    });
    document.getElementById('wf-levels-close').addEventListener('click', function () {
        document.getElementById('wf-levels-modal').classList.add('wf-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadOrder(0);
    requestAnimationFrame(frame);
}());
