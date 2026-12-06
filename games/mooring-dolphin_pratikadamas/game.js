(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_mooring_dolphin_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 480;

    const SHIFTS = [
        { id: 1, name: 'Calm Slack Tide', duration: 22, tideAmp: 0.6, tideFreq: 0.25, wakeInterval: 10, wakeForce: 140, wind: 18 },
        { id: 2, name: 'Harbor Ferry Wake', duration: 24, tideAmp: 0.8, tideFreq: 0.30, wakeInterval: 8.5, wakeForce: 185, wind: 24 },
        { id: 3, name: 'Rising Flood Tide', duration: 25, tideAmp: 1.1, tideFreq: 0.35, wakeInterval: 8.5, wakeForce: 195, wind: 28 },
        { id: 4, name: 'Crosswind Berth', duration: 26, tideAmp: 1.0, tideFreq: 0.32, wakeInterval: 8.0, wakeForce: 210, wind: 42 },
        { id: 5, name: 'Tugboat Wash', duration: 28, tideAmp: 1.2, tideFreq: 0.38, wakeInterval: 7.2, wakeForce: 240, wind: 35 },
        { id: 6, name: 'Ebb Current Pull', duration: 28, tideAmp: 1.35, tideFreq: 0.40, wakeInterval: 7.5, wakeForce: 230, wind: 48 },
        { id: 7, name: 'Container Ship Pass', duration: 30, tideAmp: 1.25, tideFreq: 0.36, wakeInterval: 6.8, wakeForce: 275, wind: 44 },
        { id: 8, name: 'Spring Tide Swell', duration: 30, tideAmp: 1.6, tideFreq: 0.45, wakeInterval: 7.0, wakeForce: 255, wind: 52 },
        { id: 9, name: 'Squall Line Gusts', duration: 32, tideAmp: 1.4, tideFreq: 0.42, wakeInterval: 6.2, wakeForce: 290, wind: 64 },
        { id: 10, name: 'Double Wake Corridor', duration: 34, tideAmp: 1.5, tideFreq: 0.46, wakeInterval: 5.5, wakeForce: 310, wind: 58 },
        { id: 11, name: 'King Tide Surge', duration: 35, tideAmp: 1.8, tideFreq: 0.50, wakeInterval: 5.8, wakeForce: 320, wind: 68 },
        { id: 12, name: 'Gale Force Terminal', duration: 38, tideAmp: 1.9, tideFreq: 0.54, wakeInterval: 5.0, wakeForce: 350, wind: 78 }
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

    const canvas = document.getElementById('md-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentShiftIdx = 0;
    let state = null;
    let paused = false;
    let lastTime = 0;

    function createShiftState(shift) {
        const lines = [
            { id: 'bow', name: '1. Bow Line', shipX: 145, shipY: -22, dockX: 760, dockY: 115, restLen: 155, wraps: 2, tension: 0, snapped: false },
            { id: 'fwdSpring', name: '2. Fwd Spring', shipX: 85, shipY: -30, dockX: 370, dockY: 115, restLen: 185, wraps: 2, tension: 0, snapped: false },
            { id: 'aftSpring', name: '3. Aft Spring', shipX: -85, shipY: -30, dockX: 590, dockY: 115, restLen: 185, wraps: 2, tension: 0, snapped: false },
            { id: 'stern', name: '4. Stern Line', shipX: -145, shipY: -22, dockX: 200, dockY: 115, restLen: 155, wraps: 2, tension: 0, snapped: false }
        ];

        return {
            shift: shift,
            ship: { x: 480, y: 265, angle: 0, vx: 0, vy: 0, omega: 0 },
            lines: lines,
            selectedLine: 0,
            timeElapsed: 0,
            timeLeft: shift.duration,
            tideMeters: 0,
            wakeTimer: shift.wakeInterval,
            wakeWaveX: -120,
            wakeActive: false,
            driftRatio: 0,
            overloadTimer: 0,
            status: 'playing'
        };
    }

    function buildLineCards() {
        const bar = document.getElementById('md-line-bar');
        bar.innerHTML = '';
        for (let i = 0; i < state.lines.length; i++) {
            const ln = state.lines[i];
            const card = document.createElement('div');
            card.className = 'md-line-card' + (i === state.selectedLine ? ' selected' : '') + (ln.snapped ? ' snapped' : '');
            card.innerHTML =
                '<div class="md-line-info">' +
                '  <span class="md-line-name">' + ln.name + '</span>' +
                '  <span class="md-line-meta" id="md-meta-' + i + '">T: 0% | Wraps: ' + ln.wraps + '</span>' +
                '</div>' +
                '<div class="md-line-btns">' +
                '  <button type="button" class="md-mini-btn" data-act="in" data-idx="' + i + '">-</button>' +
                '  <button type="button" class="md-mini-btn" data-act="out" data-idx="' + i + '">+</button>' +
                '  <button type="button" class="md-mini-btn" data-act="wrap" data-idx="' + i + '">W</button>' +
                '</div>';

            card.addEventListener('click', (function (idx) {
                return function (ev) {
                    const btn = ev.target.closest('button');
                    state.selectedLine = idx;
                    if (btn) {
                        const act = btn.getAttribute('data-act');
                        if (act === 'in') adjustLine(idx, -8);
                        else if (act === 'out') adjustLine(idx, 8);
                        else if (act === 'wrap') cycleWrap(idx);
                    }
                    buildLineCards();
                };
            }(i)));
            bar.appendChild(card);
        }
    }

    function adjustLine(idx, delta) {
        const ln = state.lines[idx];
        if (!ln || ln.snapped || state.status !== 'playing') return;
        ln.restLen = Math.max(95, Math.min(280, ln.restLen + delta));
    }

    function cycleWrap(idx) {
        const ln = state.lines[idx];
        if (!ln || ln.snapped || state.status !== 'playing') return;
        ln.wraps = (ln.wraps % 4) + 1;
        buildLineCards();
    }

    function loadShift(idx) {
        currentShiftIdx = Math.max(0, Math.min(SHIFTS.length - 1, idx));
        state = createShiftState(SHIFTS[currentShiftIdx]);
        paused = false;

        document.getElementById('md-shift-title').textContent =
            'Shift ' + state.shift.id + ': ' + state.shift.name;
        document.getElementById('md-overlay').classList.add('md-hidden');
        document.getElementById('md-pause-label').textContent = 'Pause';
        buildLineCards();
        updateHud();
        renderLevelGrid();
    }

    function updateSimulation(dt) {
        if (paused || state.status !== 'playing') return;

        state.timeElapsed += dt;
        const sh = state.shift;
        const ship = state.ship;

        // 1. Tidal range shifts equilibrium berth offset
        state.tideMeters = sh.tideAmp * Math.sin(state.timeElapsed * sh.tideFreq * Math.PI);
        const tidePushY = state.tideMeters * 26;

        // 2. Passing-ship wake surge
        state.wakeTimer -= dt;
        if (state.wakeTimer <= 0) {
            state.wakeTimer = sh.wakeInterval;
            state.wakeActive = true;
            state.wakeWaveX = -60;
            ship.vy += (sh.wakeForce / 140) * 32;
            ship.vx += (Math.sin(state.timeElapsed) * 18);
            ship.omega += Math.cos(state.timeElapsed) * 0.14;
        }
        if (state.wakeActive) {
            state.wakeWaveX += dt * 420;
            if (state.wakeWaveX > CANVAS_W + 120) state.wakeActive = false;
        }

        // 3. Multi-line spring-tension physics + bollard-wrap damping
        let fx = sh.wind * 0.45 * Math.sin(state.timeElapsed * 0.7);
        let fy = sh.wind * 0.8 + tidePushY * 1.6;
        let torque = 0;

        const cosA = Math.cos(ship.angle);
        const sinA = Math.sin(ship.angle);
        let activeLines = 0;

        for (let i = 0; i < state.lines.length; i++) {
            const ln = state.lines[i];
            if (ln.snapped) continue;
            activeLines++;

            const ax = ship.x + ln.shipX * cosA - ln.shipY * sinA;
            const ay = ship.y + ln.shipX * sinA + ln.shipY * cosA;
            const dx = ln.dockX - ax;
            const dy = ln.dockY - ay;
            const dist = Math.max(1, Math.hypot(dx, dy));

            const stretch = Math.max(0, dist - ln.restLen);
            const kSpring = 4.2 + ln.wraps * 0.9;
            const forceMag = stretch * kSpring;
            ln.tension = Math.min(1.2, forceMag / 260);

            if (ln.tension >= 1.0) {
                ln.snapped = true;
                ln.tension = 0;
                buildLineCards();
                continue;
            }

            const nx = dx / dist;
            const ny = dy / dist;
            fx += nx * forceMag;
            fy += ny * forceMag;

            const rx = ax - ship.x;
            const ry = ay - ship.y;
            torque += (rx * ny - ry * nx) * forceMag * 0.00018;

            // Bollard-wrap friction damps relative velocity along the hawser
            const relV = ship.vx * nx + ship.vy * ny;
            const wrapDamp = 0.45 * ln.wraps;
            fx -= nx * relV * wrapDamp;
            fy -= ny * relV * wrapDamp;
        }

        // Hydrodynamic water drag & yaw restoring
        fx -= ship.vx * 1.45;
        fy -= ship.vy * 1.65;
        torque -= ship.omega * 2.2 + ship.angle * 1.8;

        ship.vx += fx * dt * 0.45;
        ship.vy += fy * dt * 0.45;
        ship.omega += torque * dt;

        ship.x += ship.vx * dt;
        ship.y += ship.vy * dt;
        ship.angle += ship.omega * dt;

        // Keep hull from overlapping quay wall (y >= 175)
        if (ship.y < 175) {
            ship.y = 175;
            if (ship.vy < 0) ship.vy *= -0.25;
        }

        // Berth drift check
        const driftDist = Math.hypot(ship.x - 480, ship.y - 265);
        state.driftRatio = Math.min(1, driftDist / 115);

        if (activeLines === 0 || state.driftRatio >= 1.0) {
            state.overloadTimer += dt;
            if (activeLines === 0 || state.overloadTimer >= 1.5) {
                state.status = 'lost';
                onShiftLose(activeLines === 0 ? 'All hawsers snapped under surge load.' : 'Vessel drifted outside safe berth.');
                return;
            }
        } else {
            state.overloadTimer = Math.max(0, state.overloadTimer - dt);
        }

        state.timeLeft = Math.max(0, state.timeLeft - dt);
        if (state.timeLeft <= 0) {
            state.status = 'won';
            onShiftWin();
        }
    }

    function onShiftWin() {
        if (!progress.cleared.includes(state.shift.id)) {
            progress.cleared.push(state.shift.id);
            saveProgress(progress);
        }
        document.getElementById('md-overlay-title').textContent = 'Shift ' + state.shift.id + ' Complete';
        document.getElementById('md-overlay-desc').textContent =
            'Vessel held safely in berth through tidal range and wake surges.';
        document.getElementById('md-next-btn').classList.toggle('md-hidden', currentShiftIdx >= SHIFTS.length - 1);
        document.getElementById('md-overlay').classList.remove('md-hidden');
        renderLevelGrid();
    }

    function onShiftLose(reason) {
        document.getElementById('md-overlay-title').textContent = 'Berth Lost';
        document.getElementById('md-overlay-desc').textContent = reason;
        document.getElementById('md-next-btn').classList.add('md-hidden');
        document.getElementById('md-overlay').classList.remove('md-hidden');
    }

    function updateHud() {
        const sign = state.tideMeters >= 0 ? '+' : '';
        document.getElementById('md-tide').textContent = sign + state.tideMeters.toFixed(2) + ' m';
        document.getElementById('md-wake').textContent = state.wakeTimer.toFixed(1) + 's';
        document.getElementById('md-drift').textContent = Math.round(state.driftRatio * 100) + '%';
        document.getElementById('md-timer').textContent = state.timeLeft.toFixed(1) + 's';

        for (let i = 0; i < state.lines.length; i++) {
            const el = document.getElementById('md-meta-' + i);
            const ln = state.lines[i];
            if (el) {
                el.textContent = ln.snapped
                    ? 'SNAPPED'
                    : ('T: ' + Math.round(ln.tension * 100) + '% | W:' + ln.wraps);
            }
        }
    }

    function render() {
        ctx.fillStyle = '#061529';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Harbor quay / concrete pier at top
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, CANVAS_W, 132);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 132);
        ctx.lineTo(CANVAS_W, 132);
        ctx.stroke();

        // Safe berth target zone
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.strokeRect(310, 210, 340, 110);
        ctx.setLineDash([]);

        // Passing-ship wake wave
        if (state.wakeActive) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(state.wakeWaveX, 140);
            ctx.quadraticCurveTo(state.wakeWaveX + 35, 310, state.wakeWaveX - 15, CANVAS_H);
            ctx.stroke();
        }

        // Draw hawser lines & shore bollards
        const ship = state.ship;
        const cosA = Math.cos(ship.angle);
        const sinA = Math.sin(ship.angle);

        for (let i = 0; i < state.lines.length; i++) {
            const ln = state.lines[i];

            // Shore bollard
            ctx.fillStyle = i === state.selectedLine ? '#38bdf8' : '#94a3b8';
            ctx.beginPath();
            ctx.arc(ln.dockX, ln.dockY, 8, 0, Math.PI * 2);
            ctx.fill();

            if (ln.snapped) continue;

            const ax = ship.x + ln.shipX * cosA - ln.shipY * sinA;
            const ay = ship.y + ln.shipX * sinA + ln.shipY * cosA;

            const color = ln.tension > 0.78 ? '#f43f5e' : (ln.tension > 0.5 ? '#f59e0b' : '#34d399');
            ctx.strokeStyle = color;
            ctx.lineWidth = 2 + ln.wraps * 0.5;
            ctx.beginPath();
            ctx.moveTo(ln.dockX, ln.dockY);
            ctx.lineTo(ax, ay);
            ctx.stroke();
        }

        // Draw vessel hull
        ctx.save();
        ctx.translate(ship.x, ship.y);
        ctx.rotate(ship.angle);

        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-165, -30);
        ctx.lineTo(135, -30);
        ctx.lineTo(185, 0);
        ctx.lineTo(135, 30);
        ctx.lineTo(-165, 30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Bridge superstructure
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-125, -18, 52, 36);
        ctx.strokeRect(-125, -18, 52, 36);
        ctx.restore();
    }

    function renderLevelGrid() {
        const grid = document.getElementById('md-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < SHIFTS.length; i++) {
            const sh = SHIFTS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'md-level-tile';
            if (i === currentShiftIdx) btn.classList.add('current');
            if (progress.cleared.includes(sh.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="md-level-num">Shift ' + sh.id + '</span>' +
                '<span class="md-level-name">' + sh.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadShift(idx);
                    document.getElementById('md-levels-modal').classList.add('md-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    window.addEventListener('keydown', function (ev) {
        if (ev.key >= '1' && ev.key <= '4') {
            state.selectedLine = parseInt(ev.key, 10) - 1;
            buildLineCards();
        } else if (ev.key === 'q' || ev.key === 'Q') {
            adjustLine(state.selectedLine, -8);
        } else if (ev.key === 'e' || ev.key === 'E') {
            adjustLine(state.selectedLine, 8);
        } else if (ev.key === 'w' || ev.key === 'W') {
            cycleWrap(state.selectedLine);
        } else if (ev.key === ' ') {
            ev.preventDefault();
            paused = !paused;
            document.getElementById('md-pause-label').textContent = paused ? 'Resume' : 'Pause';
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadShift(currentShiftIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('md-help-modal').classList.toggle('md-hidden');
        }
    });

    document.getElementById('md-pause-btn').addEventListener('click', function () {
        paused = !paused;
        document.getElementById('md-pause-label').textContent = paused ? 'Resume' : 'Pause';
    });
    document.getElementById('md-reset-btn').addEventListener('click', function () { loadShift(currentShiftIdx); });
    document.getElementById('md-retry-btn').addEventListener('click', function () { loadShift(currentShiftIdx); });
    document.getElementById('md-next-btn').addEventListener('click', function () { loadShift(currentShiftIdx + 1); });
    document.getElementById('md-help-btn').addEventListener('click', function () {
        document.getElementById('md-help-modal').classList.remove('md-hidden');
    });
    document.getElementById('md-help-close').addEventListener('click', function () {
        document.getElementById('md-help-modal').classList.add('md-hidden');
    });
    document.getElementById('md-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('md-levels-modal').classList.remove('md-hidden');
    });
    document.getElementById('md-levels-close').addEventListener('click', function () {
        document.getElementById('md-levels-modal').classList.add('md-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadShift(0);
    requestAnimationFrame(frame);
}());
