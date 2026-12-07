(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_xenon_thruster_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 480;
    const BOX_W = 360;
    const BOX_H = 280;

    const SHIFTS = [
        { id: 1, name: 'Equinox Slot', duration: 22, driftEw: 18, driftNs: 14, eclipsePeriod: 14, eclipseDur: 3.5 },
        { id: 2, name: 'Lunar Pull', duration: 24, driftEw: 22, driftNs: 20, eclipsePeriod: 13, eclipseDur: 4.0 },
        { id: 3, name: 'Triaxial Drift', duration: 25, driftEw: 28, driftNs: 18, eclipsePeriod: 12, eclipseDur: 4.5 },
        { id: 4, name: 'Solar Pressure', duration: 26, driftEw: 30, driftNs: 24, eclipsePeriod: 12, eclipseDur: 4.8 },
        { id: 5, name: 'Eclipse Corridor', duration: 28, driftEw: 26, driftNs: 28, eclipsePeriod: 10, eclipseDur: 5.2 },
        { id: 6, name: 'Inclination Node', duration: 28, driftEw: 32, driftNs: 32, eclipsePeriod: 11, eclipseDur: 5.0 },
        { id: 7, name: 'Geopotential Well', duration: 30, driftEw: 38, driftNs: 28, eclipsePeriod: 10.5, eclipseDur: 5.4 },
        { id: 8, name: 'Solstice Tilt', duration: 30, driftEw: 34, driftNs: 38, eclipsePeriod: 10, eclipseDur: 5.6 },
        { id: 9, name: 'Deep Shadow', duration: 32, driftEw: 36, driftNs: 36, eclipsePeriod: 9.0, eclipseDur: 5.8 },
        { id: 10, name: 'Lunisolar Surge', duration: 34, driftEw: 42, driftNs: 40, eclipsePeriod: 9.5, eclipseDur: 5.8 },
        { id: 11, name: 'High-Perturb Slot', duration: 36, driftEw: 46, driftNs: 44, eclipsePeriod: 9.0, eclipseDur: 6.0 },
        { id: 12, name: 'Grand GEO Watch', duration: 38, driftEw: 50, driftNs: 48, eclipsePeriod: 8.5, eclipseDur: 6.2 }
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

    const canvas = document.getElementById('xt-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let paused = false;
    let lastTime = 0;
    const keys = { up: false, down: false, left: false, right: false };

    function createShiftState(shift) {
        return {
            shift: shift,
            ew: 0,
            ns: 0,
            vew: 0,
            vns: 0,
            voltage: 350,
            xenon: 100,
            battery: 100,
            elapsed: 0,
            timeLeft: shift.duration,
            inEclipse: false,
            firing: false,
            status: 'playing'
        };
    }

    function loadShift(idx) {
        currentIdx = Math.max(0, Math.min(SHIFTS.length - 1, idx));
        state = createShiftState(SHIFTS[currentIdx]);
        paused = false;

        document.getElementById('xt-stage-title').textContent =
            'Shift ' + state.shift.id + ': ' + state.shift.name;
        document.getElementById('xt-volt').value = String(state.voltage);
        document.getElementById('xt-overlay').classList.add('xt-hidden');
        document.getElementById('xt-pause-label').textContent = 'Pause';
        updateHud();
        renderLevelGrid();
    }

    function getThrusterPerf(voltage) {
        const isp = Math.round(1200 + (voltage - 200) * 2.1);
        const thrust = 45 + (voltage - 200) * 0.14;
        const powerFactor = Math.pow(voltage / 350, 1.45);
        return { isp: isp, thrust: thrust, powerFactor: powerFactor };
    }

    function updateSimulation(dt) {
        if (paused || state.status !== 'playing') return;

        const sh = state.shift;
        state.elapsed += dt;

        // Eclipse cycle
        const cyclePos = state.elapsed % sh.eclipsePeriod;
        state.inEclipse = cyclePos >= (sh.eclipsePeriod - sh.eclipseDur);

        // Lunar-solar & triaxial drift perturbations
        const axDrift = sh.driftEw * Math.sin(state.elapsed * 0.55 + 0.4);
        const ayDrift = sh.driftNs * Math.cos(state.elapsed * 0.45);

        const perf = getThrusterPerf(state.voltage);
        let tx = 0;
        let ty = 0;
        if (keys.left) tx -= 1;
        if (keys.right) tx += 1;
        if (keys.up) ty -= 1;
        if (keys.down) ty += 1;

        state.firing = (tx !== 0 || ty !== 0) && state.xenon > 0;
        let axThrust = 0;
        let ayThrust = 0;

        if (state.firing) {
            const len = Math.hypot(tx, ty);
            axThrust = (tx / len) * perf.thrust;
            ayThrust = (ty / len) * perf.thrust;

            // Higher Isp burns less Xenon
            const xenonBurn = (10.5 * (1850 / perf.isp)) * dt;
            state.xenon = Math.max(0, state.xenon - xenonBurn);

            // Firing during eclipse drains battery faster
            if (state.inEclipse) {
                state.battery = Math.max(0, state.battery - 14 * perf.powerFactor * dt);
            } else {
                state.battery = Math.min(100, state.battery + (8 - 5 * perf.powerFactor) * dt);
            }
        } else {
            if (state.inEclipse) {
                state.battery = Math.max(0, state.battery - 2.2 * dt);
            } else {
                state.battery = Math.min(100, state.battery + 14 * dt);
            }
        }

        state.vew += (axDrift + axThrust - state.vew * 0.65) * dt;
        state.vns += (ayDrift + ayThrust - state.vns * 0.65) * dt;
        state.ew += state.vew * dt;
        state.ns += state.vns * dt;

        if (Math.abs(state.ew) > BOX_W * 0.5 || Math.abs(state.ns) > BOX_H * 0.5) {
            state.status = 'lost';
            onLose('Satellite drifted outside the geostationary slot-box.');
            return;
        }
        if (state.battery <= 20) {
            state.status = 'lost';
            onLose('Battery exceeded 80% Depth-of-Discharge limit during eclipse.');
            return;
        }

        state.timeLeft = Math.max(0, state.timeLeft - dt);
        if (state.timeLeft <= 0) {
            state.status = 'won';
            onWin();
        }
    }

    function onWin() {
        if (!progress.cleared.includes(state.shift.id)) {
            progress.cleared.push(state.shift.id);
            saveProgress(progress);
        }
        document.getElementById('xt-overlay-title').textContent = 'Shift ' + state.shift.id + ' Complete';
        document.getElementById('xt-overlay-desc').textContent =
            'Held slot-box with ' + Math.round(state.xenon) + '% Xenon remaining.';
        document.getElementById('xt-next-btn').classList.toggle('xt-hidden', currentIdx >= SHIFTS.length - 1);
        document.getElementById('xt-overlay').classList.remove('xt-hidden');
        renderLevelGrid();
    }

    function onLose(reason) {
        document.getElementById('xt-overlay-title').textContent = 'Station-Keeping Lost';
        document.getElementById('xt-overlay-desc').textContent = reason;
        document.getElementById('xt-next-btn').classList.add('xt-hidden');
        document.getElementById('xt-overlay').classList.remove('xt-hidden');
    }

    function updateHud() {
        const perf = getThrusterPerf(state.voltage);
        document.getElementById('xt-xenon').textContent = Math.round(state.xenon) + '%';
        document.getElementById('xt-batt').textContent = Math.round(state.battery) + '%';
        document.getElementById('xt-solar').textContent = state.inEclipse ? 'Eclipse' : 'Sunlit';
        document.getElementById('xt-timer').textContent = state.timeLeft.toFixed(1) + 's';
        document.getElementById('xt-volt-val').textContent = state.voltage + ' V';
        document.getElementById('xt-isp').textContent = perf.isp + ' s';
        document.getElementById('xt-pwr').textContent = perf.powerFactor.toFixed(1) + 'x';
    }

    function render() {
        ctx.fillStyle = state.inEclipse ? '#03050c' : '#060c1a';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        const cx = CANVAS_W * 0.5;
        const cy = CANVAS_H * 0.5;

        // Geostationary slot-box
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(cx - BOX_W * 0.5, cy - BOX_H * 0.5, BOX_W, BOX_H);
        ctx.setLineDash([]);

        // Center crosshairs
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.beginPath();
        ctx.moveTo(cx - BOX_W * 0.5, cy);
        ctx.lineTo(cx + BOX_W * 0.5, cy);
        ctx.moveTo(cx, cy - BOX_H * 0.5);
        ctx.lineTo(cx, cy + BOX_H * 0.5);
        ctx.stroke();

        // Satellite & solar wings
        const sx = cx + state.ew;
        const sy = cy + state.ns;
        ctx.fillStyle = state.inEclipse ? '#334155' : '#0284c7';
        ctx.fillRect(sx - 28, sy - 6, 18, 12);
        ctx.fillRect(sx + 10, sy - 6, 18, 12);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(sx - 8, sy - 8, 16, 16);

        // Hall-thruster cyan ion plume
        if (state.firing) {
            ctx.beginPath();
            ctx.arc(sx, sy, 18, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
            ctx.lineWidth = 3;
            ctx.stroke();
        }
    }

    function renderLevelGrid() {
        const grid = document.getElementById('xt-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < SHIFTS.length; i++) {
            const s = SHIFTS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'xt-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(s.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="xt-level-num">Shift ' + s.id + '</span>' +
                '<span class="xt-level-name">' + s.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadShift(idx);
                    document.getElementById('xt-levels-modal').classList.add('xt-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    function setKey(k, val) {
        if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = val;
        if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = val;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = val;
        if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = val;
    }

    document.getElementById('xt-volt').addEventListener('input', function (ev) {
        state.voltage = parseInt(ev.target.value, 10);
    });

    window.addEventListener('keydown', function (ev) {
        setKey(ev.key, true);
        if (ev.key === 'q' || ev.key === 'Q') {
            state.voltage = Math.max(200, state.voltage - 25);
            document.getElementById('xt-volt').value = String(state.voltage);
        } else if (ev.key === 'e' || ev.key === 'E') {
            state.voltage = Math.min(600, state.voltage + 25);
            document.getElementById('xt-volt').value = String(state.voltage);
        } else if (ev.key === ' ') {
            ev.preventDefault();
            paused = !paused;
            document.getElementById('xt-pause-label').textContent = paused ? 'Resume' : 'Pause';
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadShift(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('xt-help-modal').classList.toggle('xt-hidden');
        }
    });
    window.addEventListener('keyup', function (ev) { setKey(ev.key, false); });

    document.getElementById('xt-pause-btn').addEventListener('click', function () {
        paused = !paused;
        document.getElementById('xt-pause-label').textContent = paused ? 'Resume' : 'Pause';
    });
    document.getElementById('xt-reset-btn').addEventListener('click', function () { loadShift(currentIdx); });
    document.getElementById('xt-retry-btn').addEventListener('click', function () { loadShift(currentIdx); });
    document.getElementById('xt-next-btn').addEventListener('click', function () { loadShift(currentIdx + 1); });
    document.getElementById('xt-help-btn').addEventListener('click', function () {
        document.getElementById('xt-help-modal').classList.remove('xt-hidden');
    });
    document.getElementById('xt-help-close').addEventListener('click', function () {
        document.getElementById('xt-help-modal').classList.add('xt-hidden');
    });
    document.getElementById('xt-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('xt-levels-modal').classList.remove('xt-hidden');
    });
    document.getElementById('xt-levels-close').addEventListener('click', function () {
        document.getElementById('xt-levels-modal').classList.add('xt-hidden');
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
