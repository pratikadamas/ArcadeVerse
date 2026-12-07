(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_tidal_lock_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 520;
    const CX = CANVAS_W * 0.5;
    const CY = CANVAS_H * 0.5;
    const G = 42000;

    const CHALLENGES = [
        { id: 1, name: 'Twin Dawn', binSep: 120, binSpeed: 0.25, mA: 12, mB: 10, targetFuel: 55, debris: 0, sx: 140, sy: 180, vx: 65, vy: 110, gx: 820, gy: 360 },
        { id: 2, name: 'Lagrange Skim', binSep: 135, binSpeed: 0.30, mA: 14, mB: 10, targetFuel: 60, debris: 2, sx: 130, sy: 380, vx: 75, vy: -95, gx: 830, gy: 150 },
        { id: 3, name: 'Atmosphere Dip', binSep: 145, binSpeed: 0.35, mA: 15, mB: 12, targetFuel: 65, debris: 3, sx: 120, sy: 260, vx: 80, vy: 85, gx: 840, gy: 260 },
        { id: 4, name: 'Retrograde Sling', binSep: 150, binSpeed: -0.38, mA: 16, mB: 12, targetFuel: 68, debris: 4, sx: 830, sy: 130, vx: -85, vy: 90, gx: 140, gy: 390 },
        { id: 5, name: 'Debris Corridor', binSep: 155, binSpeed: 0.42, mA: 16, mB: 14, targetFuel: 70, debris: 5, sx: 120, sy: 120, vx: 90, vy: 70, gx: 830, gy: 400 },
        { id: 6, name: 'Asymmetric Binary', binSep: 160, binSpeed: 0.45, mA: 22, mB: 9, targetFuel: 72, debris: 5, sx: 140, sy: 410, vx: 75, vy: -105, gx: 810, gy: 120 },
        { id: 7, name: 'Figure-Eight Pass', binSep: 165, binSpeed: 0.48, mA: 18, mB: 18, targetFuel: 75, debris: 6, sx: 110, sy: 260, vx: 95, vy: -60, gx: 850, gy: 260 },
        { id: 8, name: 'Fast Periapsis', binSep: 170, binSpeed: -0.52, mA: 20, mB: 15, targetFuel: 78, debris: 6, sx: 840, sy: 390, vx: -95, vy: -80, gx: 130, gy: 130 },
        { id: 9, name: 'Ringed Giants', binSep: 175, binSpeed: 0.55, mA: 22, mB: 18, targetFuel: 80, debris: 7, sx: 130, sy: 150, vx: 88, vy: 95, gx: 830, gy: 380 },
        { id: 10, name: 'Roche Limit', binSep: 140, binSpeed: 0.62, mA: 24, mB: 20, targetFuel: 82, debris: 8, sx: 120, sy: 370, vx: 95, vy: -90, gx: 840, gy: 140 },
        { id: 11, name: 'Twin Pulsar Drag', binSep: 180, binSpeed: -0.66, mA: 25, mB: 22, targetFuel: 85, debris: 9, sx: 820, sy: 150, vx: -95, vy: 95, gx: 130, gy: 390 },
        { id: 12, name: 'Grand Slingshot', binSep: 185, binSpeed: 0.72, mA: 26, mB: 24, targetFuel: 88, debris: 10, sx: 115, sy: 260, vx: 105, vy: 85, gx: 845, gy: 260 }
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

    const canvas = document.getElementById('tlk-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let paused = false;
    let lastTime = 0;
    const keys = { up: false, down: false, left: false, right: false };

    function getBinaryPlanets(ch, binAngle) {
        const half = ch.binSep * 0.5;
        const c = Math.cos(binAngle);
        const s = Math.sin(binAngle);
        return [
            { x: CX + c * half, y: CY + s * half, mass: ch.mA, r: 28, scoopR: 54, color: '#38bdf8' },
            { x: CX - c * half, y: CY - s * half, mass: ch.mB, r: 24, scoopR: 48, color: '#fbbf24' }
        ];
    }

    function computeGravityAccel(x, y, planets) {
        let ax = 0;
        let ay = 0;
        for (let i = 0; i < planets.length; i++) {
            const p = planets[i];
            const dx = p.x - x;
            const dy = p.y - y;
            const r2 = Math.max(400, dx * dx + dy * dy);
            const invR = 1 / Math.sqrt(r2);
            const f = (G * p.mass) / r2;
            ax += f * dx * invR;
            ay += f * dy * invR;
        }
        return { ax: ax, ay: ay };
    }

    function createChallengeState(ch) {
        const debris = [];
        for (let i = 0; i < ch.debris; i++) {
            const ang = (i / Math.max(1, ch.debris)) * Math.PI * 2;
            const rad = 215 + (i % 2) * 38;
            debris.push({
                x: CX + Math.cos(ang) * rad,
                y: CY + Math.sin(ang) * (rad * 0.72),
                r: 10
            });
        }

        return {
            ch: ch,
            ship: { x: ch.sx, y: ch.sy, vx: ch.vx, vy: ch.vy },
            fuel: 30,
            binAngle: 0,
            debris: debris,
            scooping: false,
            trail: [],
            status: 'playing'
        };
    }

    function loadChallenge(idx) {
        currentIdx = Math.max(0, Math.min(CHALLENGES.length - 1, idx));
        state = createChallengeState(CHALLENGES[currentIdx]);
        paused = false;

        document.getElementById('tlk-stage-title').textContent =
            'Challenge ' + state.ch.id + ': ' + state.ch.name;
        document.getElementById('tlk-overlay').classList.add('tlk-hidden');
        document.getElementById('tlk-pause-label').textContent = 'Pause';
        updateHud();
        renderLevelGrid();
    }

    function updateSimulation(dt) {
        if (paused || state.status !== 'playing') return;

        const ch = state.ch;
        const ship = state.ship;

        const planets0 = getBinaryPlanets(ch, state.binAngle);
        const a0 = computeGravityAccel(ship.x, ship.y, planets0);

        // Thruster input
        let tx = 0;
        let ty = 0;
        if (keys.left) tx -= 1;
        if (keys.right) tx += 1;
        if (keys.up) ty -= 1;
        if (keys.down) ty += 1;
        if ((tx !== 0 || ty !== 0) && state.fuel > 0) {
            const tLen = Math.hypot(tx, ty);
            const thrust = 145;
            a0.ax += (tx / tLen) * thrust;
            a0.ay += (ty / tLen) * thrust;
            state.fuel = Math.max(0, state.fuel - 8.5 * dt);
        }

        // Velocity-Verlet position update
        ship.x += ship.vx * dt + 0.5 * a0.ax * dt * dt;
        ship.y += ship.vy * dt + 0.5 * a0.ay * dt * dt;

        state.binAngle += ch.binSpeed * dt;
        const planets1 = getBinaryPlanets(ch, state.binAngle);
        const a1 = computeGravityAccel(ship.x, ship.y, planets1);

        // Velocity-Verlet velocity update
        ship.vx += 0.5 * (a0.ax + a1.ax) * dt;
        ship.vy += 0.5 * (a0.ay + a1.ay) * dt;

        // Atmospheric aerobraking & fuel-scoop zones
        state.scooping = false;
        for (let i = 0; i < planets1.length; i++) {
            const p = planets1[i];
            const d = Math.hypot(ship.x - p.x, ship.y - p.y);
            if (d <= p.r + 5) {
                state.status = 'lost';
                onLose('Spacecraft impacted planetary surface.');
                return;
            }
            if (d <= p.scoopR) {
                state.scooping = true;
                state.fuel = Math.min(100, state.fuel + 26 * dt);
                ship.vx *= (1 - 0.18 * dt);
                ship.vy *= (1 - 0.18 * dt);
            }
        }

        // Debris collision
        for (let i = 0; i < state.debris.length; i++) {
            const db = state.debris[i];
            if (Math.hypot(ship.x - db.x, ship.y - db.y) <= db.r + 6) {
                state.status = 'lost';
                onLose('Spacecraft struck orbital debris.');
                return;
            }
        }

        // Out-of-bounds
        if (ship.x < -80 || ship.x > CANVAS_W + 80 || ship.y < -80 || ship.y > CANVAS_H + 80) {
            state.status = 'lost';
            onLose('Spacecraft drifted into deep space.');
            return;
        }

        // Extraction Beacon check
        if (Math.hypot(ship.x - ch.gx, ship.y - ch.gy) <= 26) {
            if (state.fuel >= ch.targetFuel) {
                state.status = 'won';
                onWin();
            } else {
                state.status = 'lost';
                onLose('Reached beacon with ' + Math.round(state.fuel) + '% fuel (need ' + ch.targetFuel + '%).');
            }
        }

        state.trail.push({ x: ship.x, y: ship.y });
        if (state.trail.length > 75) state.trail.shift();
    }

    function computePreviewArc() {
        const ch = state.ch;
        let px = state.ship.x;
        let py = state.ship.y;
        let pvx = state.ship.vx;
        let pvy = state.ship.vy;
        let pBin = state.binAngle;
        const stepDt = 0.032;
        const pts = [];
        let minDist = Infinity;
        let maxDist = -1;
        let pe = null;
        let ap = null;

        for (let s = 0; s < 90; s++) {
            const pl0 = getBinaryPlanets(ch, pBin);
            const a0 = computeGravityAccel(px, py, pl0);
            px += pvx * stepDt + 0.5 * a0.ax * stepDt * stepDt;
            py += pvy * stepDt + 0.5 * a0.ay * stepDt * stepDt;
            pBin += ch.binSpeed * stepDt;
            const pl1 = getBinaryPlanets(ch, pBin);
            const a1 = computeGravityAccel(px, py, pl1);
            pvx += 0.5 * (a0.ax + a1.ax) * stepDt;
            pvy += 0.5 * (a0.ay + a1.ay) * stepDt;

            pts.push({ x: px, y: py });
            const dCenter = Math.min(
                Math.hypot(px - pl1[0].x, py - pl1[0].y),
                Math.hypot(px - pl1[1].x, py - pl1[1].y)
            );
            if (dCenter < minDist) {
                minDist = dCenter;
                pe = { x: px, y: py };
            }
            if (dCenter > maxDist) {
                maxDist = dCenter;
                ap = { x: px, y: py };
            }
        }
        return { pts: pts, pe: pe, ap: ap };
    }

    function onWin() {
        if (!progress.cleared.includes(state.ch.id)) {
            progress.cleared.push(state.ch.id);
            saveProgress(progress);
        }
        document.getElementById('tlk-overlay-title').textContent = 'Challenge ' + state.ch.id + ' Complete';
        document.getElementById('tlk-overlay-desc').textContent =
            'Extracted with ' + Math.round(state.fuel) + '% fuel.';
        document.getElementById('tlk-next-btn').classList.toggle('tlk-hidden', currentIdx >= CHALLENGES.length - 1);
        document.getElementById('tlk-overlay').classList.remove('tlk-hidden');
        renderLevelGrid();
    }

    function onLose(reason) {
        document.getElementById('tlk-overlay-title').textContent = 'Mission Failed';
        document.getElementById('tlk-overlay-desc').textContent = reason;
        document.getElementById('tlk-next-btn').classList.add('tlk-hidden');
        document.getElementById('tlk-overlay').classList.remove('tlk-hidden');
    }

    function updateHud() {
        const speed = Math.round(Math.hypot(state.ship.vx, state.ship.vy));
        document.getElementById('tlk-fuel').textContent =
            Math.round(state.fuel) + ' / ' + state.ch.targetFuel + '%';
        document.getElementById('tlk-speed').textContent = String(speed);
        document.getElementById('tlk-scoop').textContent = state.scooping ? 'Scooping' : 'Idle';
    }

    function render() {
        ctx.fillStyle = '#040711';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        const planets = getBinaryPlanets(state.ch, state.binAngle);

        // Apoapsis / Periapsis Velocity-Verlet preview arc
        const preview = computePreviewArc();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.setLineDash([4, 5]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < preview.pts.length; i++) {
            const pt = preview.pts[i];
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        if (preview.pe) {
            ctx.fillStyle = '#38bdf8';
            ctx.font = 'bold 10px ui-monospace, monospace';
            ctx.fillText('Pe', preview.pe.x + 6, preview.pe.y - 4);
        }
        if (preview.ap) {
            ctx.fillStyle = '#fbbf24';
            ctx.fillText('Ap', preview.ap.x + 6, preview.ap.y - 4);
        }

        // Binary planets & atmospheric fuel-scoop rings
        for (let i = 0; i < planets.length; i++) {
            const p = planets[i];
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.scoopR, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();
        }

        // Debris belt
        for (let i = 0; i < state.debris.length; i++) {
            const db = state.debris[i];
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(db.x, db.y, db.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Extraction Beacon
        const ready = state.fuel >= state.ch.targetFuel;
        ctx.strokeStyle = ready ? '#34d399' : '#64748b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(state.ch.gx, state.ch.gy, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = ready ? 'rgba(52, 211, 153, 0.2)' : 'rgba(100, 116, 139, 0.12)';
        ctx.fill();

        // Trail & Spacecraft
        ctx.beginPath();
        for (let i = 0; i < state.trail.length; i++) {
            const t = state.trail[i];
            if (i === 0) ctx.moveTo(t.x, t.y);
            else ctx.lineTo(t.x, t.y);
        }
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(state.ship.x, state.ship.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
    }

    function renderLevelGrid() {
        const grid = document.getElementById('tlk-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < CHALLENGES.length; i++) {
            const c = CHALLENGES[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tlk-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(c.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="tlk-level-num">Challenge ' + c.id + '</span>' +
                '<span class="tlk-level-name">' + c.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadChallenge(idx);
                    document.getElementById('tlk-levels-modal').classList.add('tlk-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    function setKey(code, val) {
        if (code === 'ArrowUp' || code === 'w' || code === 'W') keys.up = val;
        if (code === 'ArrowDown' || code === 's' || code === 'S') keys.down = val;
        if (code === 'ArrowLeft' || code === 'a' || code === 'A') keys.left = val;
        if (code === 'ArrowRight' || code === 'd' || code === 'D') keys.right = val;
    }

    window.addEventListener('keydown', function (ev) {
        setKey(ev.key, true);
        if (ev.key === ' ') {
            ev.preventDefault();
            paused = !paused;
            document.getElementById('tlk-pause-label').textContent = paused ? 'Resume' : 'Pause';
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadChallenge(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('tlk-help-modal').classList.toggle('tlk-hidden');
        }
    });
    window.addEventListener('keyup', function (ev) { setKey(ev.key, false); });

    document.querySelectorAll('.tlk-pad-btn').forEach(function (btn) {
        const dir = btn.getAttribute('data-dir');
        btn.addEventListener('mousedown', function () { keys[dir] = true; });
        btn.addEventListener('mouseup', function () { keys[dir] = false; });
        btn.addEventListener('mouseleave', function () { keys[dir] = false; });
        btn.addEventListener('touchstart', function (ev) { ev.preventDefault(); keys[dir] = true; });
        btn.addEventListener('touchend', function () { keys[dir] = false; });
    });

    document.getElementById('tlk-pause-btn').addEventListener('click', function () {
        paused = !paused;
        document.getElementById('tlk-pause-label').textContent = paused ? 'Resume' : 'Pause';
    });
    document.getElementById('tlk-reset-btn').addEventListener('click', function () { loadChallenge(currentIdx); });
    document.getElementById('tlk-retry-btn').addEventListener('click', function () { loadChallenge(currentIdx); });
    document.getElementById('tlk-next-btn').addEventListener('click', function () { loadChallenge(currentIdx + 1); });
    document.getElementById('tlk-help-btn').addEventListener('click', function () {
        document.getElementById('tlk-help-modal').classList.remove('tlk-hidden');
    });
    document.getElementById('tlk-help-close').addEventListener('click', function () {
        document.getElementById('tlk-help-modal').classList.add('tlk-hidden');
    });
    document.getElementById('tlk-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('tlk-levels-modal').classList.remove('tlk-hidden');
    });
    document.getElementById('tlk-levels-close').addEventListener('click', function () {
        document.getElementById('tlk-levels-modal').classList.add('tlk-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.04, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadChallenge(0);
    requestAnimationFrame(frame);
}());
