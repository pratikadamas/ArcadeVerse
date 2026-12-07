(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_yardarm_signal_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 480;

    const PENNANT_COLORS = ['#ef4444', '#3b82f6', '#eab308', '#10b981', '#f8fafc', '#475569'];

    const MANEUVERS = [
        { name: 'Turn 90 Port', code: [1, 3, 2], formation: 'line', heading: -Math.PI * 0.5 },
        { name: 'Turn 90 Stbd', code: [2, 1, 4], formation: 'line', heading: Math.PI * 0.5 },
        { name: 'Echelon Port', code: [3, 0, 5], formation: 'echelon', heading: -Math.PI * 0.25 },
        { name: 'Echelon Stbd', code: [4, 2, 1], formation: 'echelon', heading: Math.PI * 0.25 },
        { name: 'Close Wedge', code: [5, 3, 0], formation: 'wedge', heading: 0 },
        { name: 'Line Abreast', code: [0, 4, 3], formation: 'abreast', heading: 0 }
    ];

    const MISSIONS = [
        { id: 1, name: 'Line Ahead', haze: 0.12, orders: [0, 1] },
        { id: 2, name: 'Channel Echelon', haze: 0.16, orders: [2, 3] },
        { id: 3, name: 'Wedge Attack', haze: 0.20, orders: [4, 5] },
        { id: 4, name: 'Trafalgar Column', haze: 0.24, orders: [0, 4, 1] },
        { id: 5, name: 'Squall Flanking', haze: 0.28, orders: [2, 5, 3] },
        { id: 6, name: 'Gale Crossing', haze: 0.32, orders: [1, 2, 4] },
        { id: 7, name: 'Reef Evasion', haze: 0.36, orders: [3, 0, 5, 1] },
        { id: 8, name: 'Fog Bank', haze: 0.40, orders: [4, 1, 3, 2] },
        { id: 9, name: 'Double Envelopment', haze: 0.44, orders: [5, 0, 4, 2] },
        { id: 10, name: 'Blockade Runner', haze: 0.48, orders: [2, 4, 1, 5] },
        { id: 11, name: 'Hurricane Turn', haze: 0.52, orders: [3, 5, 0, 2, 4] },
        { id: 12, name: 'Grand Fleet Action', haze: 0.56, orders: [0, 3, 4, 1, 5] }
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

    const canvas = document.getElementById('ys-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let lastTime = 0;

    function createMissionState(mission) {
        return {
            mission: mission,
            halyards: [0, 0, 0],
            orderIdx: 0,
            cohesion: 100,
            formation: 'line',
            heading: 0,
            targetHeading: 0,
            windPhase: 0,
            status: 'playing'
        };
    }

    function loadMission(idx) {
        currentIdx = Math.max(0, Math.min(MISSIONS.length - 1, idx));
        state = createMissionState(MISSIONS[currentIdx]);

        document.getElementById('ys-stage-title').textContent =
            'Dispatch ' + state.mission.id + ': ' + state.mission.name;
        document.getElementById('ys-overlay').classList.add('ys-hidden');
        updateHud();
        renderLevelGrid();
    }

    function cycleHalyard(idx) {
        if (!state || state.status !== 'playing') return;
        state.halyards[idx] = (state.halyards[idx] + 1) % 6;
        updateHud();
    }

    function hoistSignal() {
        if (!state || state.status !== 'playing') return;
        const targetM = MANEUVERS[state.mission.orders[state.orderIdx]];
        const match = state.halyards[0] === targetM.code[0] &&
                      state.halyards[1] === targetM.code[1] &&
                      state.halyards[2] === targetM.code[2];

        if (match) {
            state.formation = targetM.formation;
            state.targetHeading = targetM.heading;
            state.orderIdx++;
            if (state.orderIdx >= state.mission.orders.length) {
                state.status = 'won';
                onWin();
            }
        } else {
            state.cohesion = Math.max(0, state.cohesion - 25);
            if (state.cohesion <= 0) {
                state.status = 'lost';
                onLose();
            }
        }
        updateHud();
    }

    function onWin() {
        if (!progress.cleared.includes(state.mission.id)) {
            progress.cleared.push(state.mission.id);
            saveProgress(progress);
        }
        document.getElementById('ys-overlay-title').textContent = 'Dispatch ' + state.mission.id + ' Executed';
        document.getElementById('ys-overlay-desc').textContent =
            'Fleet completed all formation maneuvers with ' + state.cohesion + '% cohesion.';
        document.getElementById('ys-next-btn').classList.toggle('ys-hidden', currentIdx >= MISSIONS.length - 1);
        document.getElementById('ys-overlay').classList.remove('ys-hidden');
        renderLevelGrid();
    }

    function onLose() {
        document.getElementById('ys-overlay-title').textContent = 'Squadron Disorganized';
        document.getElementById('ys-overlay-desc').textContent =
            'Repeated mis-hoisted signals broke fleet cohesion.';
        document.getElementById('ys-next-btn').classList.add('ys-hidden');
        document.getElementById('ys-overlay').classList.remove('ys-hidden');
    }

    function updateHud() {
        document.getElementById('ys-p0').textContent = String(state.halyards[0]);
        document.getElementById('ys-p1').textContent = String(state.halyards[1]);
        document.getElementById('ys-p2').textContent = String(state.halyards[2]);
        document.getElementById('ys-orders').textContent =
            state.orderIdx + ' / ' + state.mission.orders.length;
        document.getElementById('ys-haze').textContent = Math.round(state.mission.haze * 100) + '%';
        document.getElementById('ys-cohesion').textContent = state.cohesion + '%';

        const curOrder = MANEUVERS[state.mission.orders[Math.min(state.orderIdx, state.mission.orders.length - 1)]];
        document.getElementById('ys-target-name').textContent = curOrder.name;
        document.getElementById('ys-target-code').textContent = curOrder.code.join(' - ');
    }

    function updateSimulation(dt) {
        if (!state) return;
        state.windPhase += dt * 2.5;
        state.heading += (state.targetHeading - state.heading) * Math.min(1, dt * 3.5);
    }

    function render() {
        ctx.fillStyle = '#061529';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Yardarm mast & 3 halyard pennants on left
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(130, 60);
        ctx.lineTo(130, 420);
        ctx.moveTo(55, 130);
        ctx.lineTo(205, 130);
        ctx.stroke();

        const halXs = [70, 130, 190];
        for (let h = 0; h < 3; h++) {
            const hx = halXs[h];
            const val = state.halyards[h];
            const flutter = Math.sin(state.windPhase + h) * 5;
            ctx.fillStyle = PENNANT_COLORS[val];
            ctx.beginPath();
            ctx.moveTo(hx, 145);
            ctx.lineTo(hx + 36, 158 + flutter);
            ctx.lineTo(hx, 174);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = val === 4 ? '#0f172a' : '#f8fafc';
            ctx.font = 'bold 11px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(String(val), hx + 12, 164 + flutter * 0.4);
        }

        // 5-Ship Naval Squadron in tactical formation
        const cx = 610;
        const cy = 240;
        for (let s = -2; s <= 2; s++) {
            let ox = s * 58;
            let oy = 0;
            if (state.formation === 'line') {
                ox = 0;
                oy = s * 48;
            } else if (state.formation === 'echelon') {
                ox = s * 42;
                oy = s * 36;
            } else if (state.formation === 'wedge') {
                ox = Math.abs(s) * 44 - 40;
                oy = s * 44;
            }

            const cosH = Math.cos(state.heading);
            const sinH = Math.sin(state.heading);
            const sx = cx + ox * cosH - oy * sinH;
            const sy = cy + ox * sinH + oy * cosH;

            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(state.heading);
            ctx.fillStyle = s === 0 ? '#fbbf24' : '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(18, 0);
            ctx.lineTo(-14, -9);
            ctx.lineTo(-10, 0);
            ctx.lineTo(-14, 9);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        // Gale wind haze overlay
        ctx.fillStyle = 'rgba(203, 213, 225, ' + (state.mission.haze * 0.35).toFixed(2) + ')';
        ctx.fillRect(260, 0, CANVAS_W - 260, CANVAS_H);
    }

    function renderLevelGrid() {
        const grid = document.getElementById('ys-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < MISSIONS.length; i++) {
            const m = MISSIONS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ys-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(m.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="ys-level-num">Dispatch ' + m.id + '</span>' +
                '<span class="ys-level-name">' + m.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadMission(idx);
                    document.getElementById('ys-levels-modal').classList.add('ys-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    document.getElementById('ys-hal-0').addEventListener('click', function () { cycleHalyard(0); });
    document.getElementById('ys-hal-1').addEventListener('click', function () { cycleHalyard(1); });
    document.getElementById('ys-hal-2').addEventListener('click', function () { cycleHalyard(2); });
    document.getElementById('ys-hoist-btn').addEventListener('click', hoistSignal);

    window.addEventListener('keydown', function (ev) {
        if (ev.key === '1') cycleHalyard(0);
        else if (ev.key === '2') cycleHalyard(1);
        else if (ev.key === '3') cycleHalyard(2);
        else if (ev.key === ' ') { ev.preventDefault(); hoistSignal(); }
        else if (ev.key === 'r' || ev.key === 'R') loadMission(currentIdx);
        else if (ev.key === 'h' || ev.key === 'H') document.getElementById('ys-help-modal').classList.toggle('ys-hidden');
    });

    document.getElementById('ys-reset-btn').addEventListener('click', function () { loadMission(currentIdx); });
    document.getElementById('ys-retry-btn').addEventListener('click', function () { loadMission(currentIdx); });
    document.getElementById('ys-next-btn').addEventListener('click', function () { loadMission(currentIdx + 1); });
    document.getElementById('ys-help-btn').addEventListener('click', function () {
        document.getElementById('ys-help-modal').classList.remove('ys-hidden');
    });
    document.getElementById('ys-help-close').addEventListener('click', function () {
        document.getElementById('ys-help-modal').classList.add('ys-hidden');
    });
    document.getElementById('ys-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('ys-levels-modal').classList.remove('ys-hidden');
    });
    document.getElementById('ys-levels-close').addEventListener('click', function () {
        document.getElementById('ys-levels-modal').classList.add('ys-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        render();
        requestAnimationFrame(frame);
    }

    loadMission(0);
    requestAnimationFrame(frame);
}());
