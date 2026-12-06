(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_noria_wheel_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 500;
    const WHEEL_X = 250;
    const WHEEL_Y = 275;
    const WHEEL_R = 148;
    const NUM_SLOTS = 12;

    const FARMS = [
        { id: 1, name: 'Willow Bend', duration: 22, riverSpeed: 1.0, decay: 3.2, terraces: 2 },
        { id: 2, name: 'Terrace Steps', duration: 24, riverSpeed: 1.05, decay: 3.8, terraces: 2 },
        { id: 3, name: 'Bamboo Gorge', duration: 26, riverSpeed: 0.95, decay: 4.1, terraces: 3 },
        { id: 4, name: 'Red Clay Ridge', duration: 26, riverSpeed: 1.1, decay: 4.5, terraces: 3 },
        { id: 5, name: 'Silt Weir Valley', duration: 28, riverSpeed: 0.9, decay: 4.4, terraces: 3 },
        { id: 6, name: 'Monsoon Channel', duration: 28, riverSpeed: 1.25, decay: 5.0, terraces: 3 },
        { id: 7, name: 'Dry Plateau', duration: 30, riverSpeed: 0.95, decay: 4.8, terraces: 3 },
        { id: 8, name: 'Quadruple Rice', duration: 30, riverSpeed: 1.1, decay: 4.6, terraces: 4 },
        { id: 9, name: 'Amber Escarpment', duration: 32, riverSpeed: 1.0, decay: 5.1, terraces: 4 },
        { id: 10, name: 'Swift Rapids', duration: 32, riverSpeed: 1.35, decay: 5.5, terraces: 4 },
        { id: 11, name: 'Low-Water Basin', duration: 34, riverSpeed: 0.85, decay: 4.9, terraces: 4 },
        { id: 12, name: 'Sun-Baked Cliff', duration: 34, riverSpeed: 1.15, decay: 5.7, terraces: 4 },
        { id: 13, name: 'High-Head Aqueduct', duration: 36, riverSpeed: 1.05, decay: 5.9, terraces: 4 },
        { id: 14, name: 'Imperial Valley', duration: 40, riverSpeed: 1.2, decay: 6.2, terraces: 4 }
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

    const canvas = document.getElementById('nw-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentFarmIdx = 0;
    let state = null;
    let paused = false;
    let lastTime = 0;

    function createFarmState(farm) {
        const slots = [];
        for (let i = 0; i < NUM_SLOTS; i++) {
            slots.push({
                hasBucket: i % 2 === 0,
                fill: 0
            });
        }

        const terraces = [];
        const baseY = 140;
        const stepY = 76;
        for (let t = 0; t < farm.terraces; t++) {
            terraces.push({
                id: t + 1,
                x: 560 + t * 24,
                y: baseY + t * stepY,
                w: 330 - t * 24,
                h: 44,
                moisture: 78 - t * 6
            });
        }

        return {
            farm: farm,
            wheelAngle: 0,
            omega: 1.2,
            weirFlow: 1.0,
            troughAngleDeg: -62,
            slots: slots,
            terraces: terraces,
            activeTerrace: 0,
            droplets: [],
            timeLeft: farm.duration,
            riverOffset: 0,
            status: 'playing'
        };
    }

    function loadFarm(idx) {
        currentFarmIdx = Math.max(0, Math.min(FARMS.length - 1, idx));
        state = createFarmState(FARMS[currentFarmIdx]);
        paused = false;

        document.getElementById('nw-stage-title').textContent =
            'Farm ' + state.farm.id + ': ' + state.farm.name;
        document.getElementById('nw-weir').value = '1.00';
        document.getElementById('nw-weir-val').textContent = '1.00x';
        document.getElementById('nw-trough').value = '-62';
        document.getElementById('nw-trough-val').textContent = '-62 deg';
        document.getElementById('nw-sluice-val').textContent = 'Terrace 1';
        document.getElementById('nw-overlay').classList.add('nw-hidden');
        document.getElementById('nw-pause-label').textContent = 'Pause';
        updateHud();
        renderLevelGrid();
    }

    function updateSimulation(dt) {
        if (paused || state.status !== 'playing') return;

        state.riverOffset = (state.riverOffset + dt * 110 * state.farm.riverSpeed * state.weirFlow) % 60;

        // 1. River-paddle impulse vs. bucket-load gravitational torque
        const riverDrive = 2.6 * state.farm.riverSpeed * state.weirFlow;
        let loadTorque = 0;

        for (let i = 0; i < NUM_SLOTS; i++) {
            const slot = state.slots[i];
            if (!slot.hasBucket) continue;

            const ang = state.wheelAngle + (i * Math.PI * 2) / NUM_SLOTS;
            const normSin = Math.sin(ang);
            const normCos = Math.cos(ang);

            // Dip into river at bottom (sin(ang) > 0.72)
            if (normSin > 0.72) {
                slot.fill = Math.min(1, slot.fill + dt * 3.5);
            }

            // Rising side (cos(ang) < 0 when rotating clockwise: wait - clockwise means angle increases,
            // so bottom is +PI/2, left is PI, top is -PI/2, right is 0.
            // Rising side is left half: cos(ang) < 0!)
            if (slot.fill > 0 && normCos < 0) {
                loadTorque += slot.fill * (-normCos) * 0.28;
            }

            // Spill near top (-85 deg to -40 deg)
            const deg = ((ang * 180) / Math.PI) % 360;
            const wrappedDeg = deg > 180 ? deg - 360 : (deg < -180 ? deg + 360 : deg);
            if (slot.fill > 0.15 && wrappedDeg > -88 && wrappedDeg < -38) {
                const spillAmt = slot.fill;
                slot.fill = 0;

                const aligned = Math.abs(wrappedDeg - state.troughAngleDeg) <= 22;
                const sx = WHEEL_X + Math.cos(ang) * (WHEEL_R + 10);
                const sy = WHEEL_Y + Math.sin(ang) * (WHEEL_R + 10);
                state.droplets.push({
                    x: sx,
                    y: sy,
                    vx: aligned ? 220 : 60,
                    vy: aligned ? 15 : 90,
                    captured: aligned,
                    amount: spillAmt * 8.5,
                    life: 1.2
                });
            }
        }

        const netTorque = riverDrive - loadTorque - state.omega * 1.15;
        state.omega = Math.max(0.15, state.omega + netTorque * dt * 1.6);
        state.wheelAngle += state.omega * dt;

        // 2. Update water droplets
        const nextDrops = [];
        for (let i = 0; i < state.droplets.length; i++) {
            const d = state.droplets[i];
            d.life -= dt;
            if (d.captured) {
                const target = state.terraces[state.activeTerrace];
                const tx = target.x + 24;
                const ty = target.y + 10;
                d.x += (tx - d.x) * Math.min(1, dt * 6);
                d.y += (ty - d.y) * Math.min(1, dt * 6);
                if (Math.hypot(tx - d.x, ty - d.y) < 18) {
                    target.moisture = Math.min(100, target.moisture + d.amount);
                    continue;
                }
            } else {
                d.vy += 320 * dt;
                d.x += d.vx * dt;
                d.y += d.vy * dt;
            }
            if (d.life > 0 && d.y < CANVAS_H) nextDrops.push(d);
        }
        state.droplets = nextDrops;

        // 3. Terrace moisture decay
        for (let t = 0; t < state.terraces.length; t++) {
            const ter = state.terraces[t];
            ter.moisture = Math.max(0, ter.moisture - state.farm.decay * dt);
            if (ter.moisture <= 0) {
                state.status = 'lost';
                onFarmLose(ter.id);
                return;
            }
        }

        // 4. Harvest countdown
        state.timeLeft = Math.max(0, state.timeLeft - dt);
        if (state.timeLeft <= 0) {
            state.status = 'won';
            onFarmWin();
        }
    }

    function onFarmWin() {
        if (!progress.cleared.includes(state.farm.id)) {
            progress.cleared.push(state.farm.id);
            saveProgress(progress);
        }
        document.getElementById('nw-overlay-title').textContent = 'Farm ' + state.farm.id + ' Harvested';
        document.getElementById('nw-overlay-desc').textContent =
            'All terraced crops remained hydrated through the harvest cycle.';
        document.getElementById('nw-next-btn').classList.toggle('nw-hidden', currentFarmIdx >= FARMS.length - 1);
        document.getElementById('nw-overlay').classList.remove('nw-hidden');
        renderLevelGrid();
    }

    function onFarmLose(terraceId) {
        document.getElementById('nw-overlay-title').textContent = 'Crop Wilted';
        document.getElementById('nw-overlay-desc').textContent =
            'Terrace ' + terraceId + ' dried out. Balance bucket spacing, weir flow, and trough angle.';
        document.getElementById('nw-next-btn').classList.add('nw-hidden');
        document.getElementById('nw-overlay').classList.remove('nw-hidden');
    }

    function updateHud() {
        const rpm = (state.omega * 60) / (Math.PI * 2);
        const activeBuckets = state.slots.filter(function (s) { return s.hasBucket; }).length;
        document.getElementById('nw-rpm').textContent = rpm.toFixed(1);
        document.getElementById('nw-buckets').textContent = activeBuckets + ' / ' + NUM_SLOTS;
        document.getElementById('nw-timer').textContent = state.timeLeft.toFixed(1) + 's';
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // River channel at bottom
        ctx.fillStyle = '#0c4a6e';
        ctx.fillRect(0, 405, CANVAS_W, 95);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 2;
        for (let rx = -60 + state.riverOffset; rx < CANVAS_W; rx += 60) {
            ctx.beginPath();
            ctx.moveTo(rx, 435);
            ctx.lineTo(rx + 32, 435);
            ctx.moveTo(rx + 15, 465);
            ctx.lineTo(rx + 48, 465);
            ctx.stroke();
        }

        // Aqueduct trough near top of wheel
        const tAng = (state.troughAngleDeg * Math.PI) / 180;
        const tx = WHEEL_X + Math.cos(tAng) * (WHEEL_R + 24);
        const ty = WHEEL_Y + Math.sin(tAng) * (WHEEL_R + 24);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(tx - 18, ty - 10);
        ctx.lineTo(tx + 14, ty + 6);
        ctx.lineTo(540, 125);
        ctx.stroke();

        // Noria Wheel spokes & rim
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(WHEEL_X, WHEEL_Y, WHEEL_R, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < NUM_SLOTS; i++) {
            const ang = state.wheelAngle + (i * Math.PI * 2) / NUM_SLOTS;
            const sx = WHEEL_X + Math.cos(ang) * WHEEL_R;
            const sy = WHEEL_Y + Math.sin(ang) * WHEEL_R;

            ctx.strokeStyle = '#78350f';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(WHEEL_X, WHEEL_Y);
            ctx.lineTo(sx, sy);
            ctx.stroke();

            const slot = state.slots[i];
            if (slot.hasBucket) {
                ctx.fillStyle = slot.fill > 0.2 ? '#38bdf8' : '#d97706';
                ctx.strokeStyle = '#fef3c7';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(sx, sy, 11, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            } else {
                ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(sx, sy, 7, 0, Math.PI * 2);
                ctx.stroke();
            }
        }

        // Hub
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.arc(WHEEL_X, WHEEL_Y, 16, 0, Math.PI * 2);
        ctx.fill();

        // Water droplets
        for (let i = 0; i < state.droplets.length; i++) {
            const d = state.droplets[i];
            ctx.fillStyle = d.captured ? '#38bdf8' : '#94a3b8';
            ctx.beginPath();
            ctx.arc(d.x, d.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
        }

        // Terraced hillside crops
        for (let t = 0; t < state.terraces.length; t++) {
            const ter = state.terraces[t];
            const isActive = t === state.activeTerrace;

            ctx.fillStyle = '#1e293b';
            ctx.strokeStyle = isActive ? '#34d399' : '#475569';
            ctx.lineWidth = isActive ? 2.6 : 1.4;
            ctx.beginPath();
            ctx.roundRect(ter.x, ter.y, ter.w, ter.h, 8);
            ctx.fill();
            ctx.stroke();

            const barW = Math.max(0, (ter.w - 16) * (ter.moisture / 100));
            ctx.fillStyle = ter.moisture < 28 ? '#f43f5e' : (ter.moisture < 55 ? '#f59e0b' : '#10b981');
            ctx.fillRect(ter.x + 8, ter.y + 22, barW, 12);

            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 12px ui-sans-serif, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('Terrace ' + ter.id + ' (' + Math.round(ter.moisture) + '%)', ter.x + 10, ter.y + 16);
        }
    }

    function renderLevelGrid() {
        const grid = document.getElementById('nw-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < FARMS.length; i++) {
            const f = FARMS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'nw-level-tile';
            if (i === currentFarmIdx) btn.classList.add('current');
            if (progress.cleared.includes(f.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="nw-level-num">Farm ' + f.id + '</span>' +
                '<span class="nw-level-name">' + f.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadFarm(idx);
                    document.getElementById('nw-levels-modal').classList.add('nw-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    canvas.addEventListener('click', function (ev) {
        if (!state || state.status !== 'playing') return;
        const rect = canvas.getBoundingClientRect();
        const sx = (ev.clientX - rect.left) * (CANVAS_W / rect.width);
        const sy = (ev.clientY - rect.top) * (CANVAS_H / rect.height);

        // Check rim slots
        for (let i = 0; i < NUM_SLOTS; i++) {
            const ang = state.wheelAngle + (i * Math.PI * 2) / NUM_SLOTS;
            const bx = WHEEL_X + Math.cos(ang) * WHEEL_R;
            const by = WHEEL_Y + Math.sin(ang) * WHEEL_R;
            if (Math.hypot(sx - bx, sy - by) <= 20) {
                state.slots[i].hasBucket = !state.slots[i].hasBucket;
                state.slots[i].fill = 0;
                return;
            }
        }

        // Check terraces
        for (let t = 0; t < state.terraces.length; t++) {
            const ter = state.terraces[t];
            if (sx >= ter.x && sx <= ter.x + ter.w && sy >= ter.y && sy <= ter.y + ter.h) {
                state.activeTerrace = t;
                document.getElementById('nw-sluice-val').textContent = 'Terrace ' + (t + 1);
                return;
            }
        }
    });

    document.getElementById('nw-weir').addEventListener('input', function (ev) {
        state.weirFlow = parseFloat(ev.target.value);
        document.getElementById('nw-weir-val').textContent = state.weirFlow.toFixed(2) + 'x';
    });

    document.getElementById('nw-trough').addEventListener('input', function (ev) {
        state.troughAngleDeg = parseFloat(ev.target.value);
        document.getElementById('nw-trough-val').textContent = state.troughAngleDeg + ' deg';
    });

    document.getElementById('nw-sluice-btn').addEventListener('click', function () {
        state.activeTerrace = (state.activeTerrace + 1) % state.terraces.length;
        document.getElementById('nw-sluice-val').textContent = 'Terrace ' + (state.activeTerrace + 1);
    });

    window.addEventListener('keydown', function (ev) {
        if (ev.key === 'a' || ev.key === 'A' || ev.key === 'ArrowLeft') {
            state.troughAngleDeg = Math.max(-110, state.troughAngleDeg - 4);
            document.getElementById('nw-trough').value = String(state.troughAngleDeg);
            document.getElementById('nw-trough-val').textContent = state.troughAngleDeg + ' deg';
        } else if (ev.key === 'd' || ev.key === 'D' || ev.key === 'ArrowRight') {
            state.troughAngleDeg = Math.min(-20, state.troughAngleDeg + 4);
            document.getElementById('nw-trough').value = String(state.troughAngleDeg);
            document.getElementById('nw-trough-val').textContent = state.troughAngleDeg + ' deg';
        } else if (ev.key === 'w' || ev.key === 'W') {
            state.weirFlow = Math.min(1.6, +(state.weirFlow + 0.05).toFixed(2));
            document.getElementById('nw-weir').value = String(state.weirFlow);
            document.getElementById('nw-weir-val').textContent = state.weirFlow.toFixed(2) + 'x';
        } else if (ev.key === 's' || ev.key === 'S') {
            state.weirFlow = Math.max(0.5, +(state.weirFlow - 0.05).toFixed(2));
            document.getElementById('nw-weir').value = String(state.weirFlow);
            document.getElementById('nw-weir-val').textContent = state.weirFlow.toFixed(2) + 'x';
        } else if (ev.key === 'Tab') {
            ev.preventDefault();
            state.activeTerrace = (state.activeTerrace + 1) % state.terraces.length;
            document.getElementById('nw-sluice-val').textContent = 'Terrace ' + (state.activeTerrace + 1);
        } else if (ev.key === ' ') {
            ev.preventDefault();
            paused = !paused;
            document.getElementById('nw-pause-label').textContent = paused ? 'Resume' : 'Pause';
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadFarm(currentFarmIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('nw-help-modal').classList.toggle('nw-hidden');
        }
    });

    document.getElementById('nw-pause-btn').addEventListener('click', function () {
        paused = !paused;
        document.getElementById('nw-pause-label').textContent = paused ? 'Resume' : 'Pause';
    });
    document.getElementById('nw-reset-btn').addEventListener('click', function () { loadFarm(currentFarmIdx); });
    document.getElementById('nw-retry-btn').addEventListener('click', function () { loadFarm(currentFarmIdx); });
    document.getElementById('nw-next-btn').addEventListener('click', function () { loadFarm(currentFarmIdx + 1); });
    document.getElementById('nw-help-btn').addEventListener('click', function () {
        document.getElementById('nw-help-modal').classList.remove('nw-hidden');
    });
    document.getElementById('nw-help-close').addEventListener('click', function () {
        document.getElementById('nw-help-modal').classList.add('nw-hidden');
    });
    document.getElementById('nw-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('nw-levels-modal').classList.remove('nw-hidden');
    });
    document.getElementById('nw-levels-close').addEventListener('click', function () {
        document.getElementById('nw-levels-modal').classList.add('nw-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadFarm(0);
    requestAnimationFrame(frame);
}());
