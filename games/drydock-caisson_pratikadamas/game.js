(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_drydock_caisson_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 480;
    const FLOOR_Y = 390;
    const NUM_BLOCKS = 7;

    const DOCKINGS = [
        { id: 1, name: 'Coastal Cutter', hullWeight: 180, initListDeg: -5.5, minBlocks: 2, pumpRate: 12 },
        { id: 2, name: 'Harbor Tug', hullWeight: 220, initListDeg: 7.0, minBlocks: 3, pumpRate: 12 },
        { id: 3, name: 'Research Schooner', hullWeight: 260, initListDeg: -8.5, minBlocks: 3, pumpRate: 11 },
        { id: 4, name: 'Timber Barge', hullWeight: 300, initListDeg: 9.0, minBlocks: 4, pumpRate: 11 },
        { id: 5, name: 'Patrol Corvette', hullWeight: 330, initListDeg: -10.5, minBlocks: 4, pumpRate: 10 },
        { id: 6, name: 'Icebreaker Bow', hullWeight: 370, initListDeg: 11.0, minBlocks: 4, pumpRate: 10 },
        { id: 7, name: 'Cargo Feeder', hullWeight: 410, initListDeg: -11.5, minBlocks: 5, pumpRate: 10 },
        { id: 8, name: 'Dredger Hull', hullWeight: 440, initListDeg: 12.0, minBlocks: 5, pumpRate: 9.5 },
        { id: 9, name: 'Frigate Refit', hullWeight: 480, initListDeg: -12.5, minBlocks: 5, pumpRate: 9.5 },
        { id: 10, name: 'Ore Carrier', hullWeight: 520, initListDeg: 13.0, minBlocks: 6, pumpRate: 9.0 },
        { id: 11, name: 'Heavy Cruiser', hullWeight: 560, initListDeg: -13.5, minBlocks: 6, pumpRate: 9.0 },
        { id: 12, name: 'Dreadnought Refit', hullWeight: 610, initListDeg: 14.0, minBlocks: 7, pumpRate: 8.5 }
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

    const canvas = document.getElementById('dc-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let lastTime = 0;

    function createDockingState(dock) {
        const blocks = [];
        const startX = 250;
        const stepX = 76;
        for (let i = 0; i < NUM_BLOCKS; i++) {
            blocks.push({
                idx: i,
                x: startX + i * stepX,
                placed: i === 2 || i === 4,
                loadRatio: 0
            });
        }

        return {
            dock: dock,
            waterLevel: 100,
            listDeg: dock.initListDeg,
            ballastTrim: 0,
            pumpPort: false,
            pumpMain: false,
            pumpStbd: false,
            blocks: blocks,
            maxBlockLoad: 0,
            status: 'playing'
        };
    }

    function loadDocking(idx) {
        currentIdx = Math.max(0, Math.min(DOCKINGS.length - 1, idx));
        state = createDockingState(DOCKINGS[currentIdx]);

        document.getElementById('dc-stage-title').textContent =
            'Docking ' + state.dock.id + ': ' + state.dock.name;
        document.getElementById('dc-overlay').classList.add('dc-hidden');
        syncPumpButtons();
        updateHud();
        renderLevelGrid();
    }

    function syncPumpButtons() {
        document.getElementById('dc-pump-port').classList.toggle('active', state.pumpPort);
        document.getElementById('dc-pump-main').classList.toggle('active', state.pumpMain);
        document.getElementById('dc-pump-stbd').classList.toggle('active', state.pumpStbd);
    }

    function updateSimulation(dt) {
        if (!state || state.status !== 'playing') return;

        // Ballast trim pumps adjust metacentric list angle
        if (state.pumpPort) state.ballastTrim += 4.8 * dt;
        if (state.pumpStbd) state.ballastTrim -= 4.8 * dt;

        const targetList = state.dock.initListDeg + state.ballastTrim;
        state.listDeg += (targetList - state.listDeg) * Math.min(1, dt * 4);

        // Main dewatering pump lowers caisson water level
        if (state.pumpMain && state.waterLevel > 0) {
            state.waterLevel = Math.max(0, state.waterLevel - state.dock.pumpRate * dt);
        }

        // Hydrostatic buoyancy-to-keel-block load transfer
        const buoyancyFactor = Math.min(1, state.waterLevel / 55);
        const keelWeight = state.dock.hullWeight * (1 - buoyancyFactor);
        const activeBlocks = state.blocks.filter(function (b) { return b.placed; });

        let maxLoad = 0;
        for (let i = 0; i < state.blocks.length; i++) {
            const b = state.blocks[i];
            if (!b.placed || keelWeight <= 0) {
                b.loadRatio = 0;
                continue;
            }
            const offsetNorm = (b.x - 478) / 230;
            const listBias = 1 + offsetNorm * (state.listDeg / 12);
            const perBlockLoad = (keelWeight / Math.max(1, activeBlocks.length)) * Math.max(0.2, listBias);
            b.loadRatio = perBlockLoad / 95;
            if (b.loadRatio > maxLoad) maxLoad = b.loadRatio;
        }
        state.maxBlockLoad = maxLoad;

        // Check block overload or excessive list on touchdown
        if (state.waterLevel < 35 && activeBlocks.length === 0) {
            state.status = 'lost';
            onDockingLose('No keel-crib blocks placed beneath the hull!');
            return;
        }
        if (maxLoad > 1.05) {
            state.status = 'lost';
            onDockingLose('Keel-crib block crushed (>105% load). Place more blocks or trim list.');
            return;
        }

        if (state.waterLevel <= 0) {
            if (Math.abs(state.listDeg) <= 3.5) {
                state.status = 'won';
                onDockingWin();
            } else {
                state.status = 'lost';
                onDockingLose('Hull settled with excessive list (' + state.listDeg.toFixed(1) + ' deg). Trim ballast before dewatering.');
            }
        }
    }

    function onDockingWin() {
        if (!progress.cleared.includes(state.dock.id)) {
            progress.cleared.push(state.dock.id);
            saveProgress(progress);
        }
        document.getElementById('dc-overlay-title').textContent = 'Docking ' + state.dock.id + ' Complete';
        document.getElementById('dc-overlay-desc').textContent =
            'Hull settled upright (' + state.listDeg.toFixed(1) + ' deg) on keel-crib blocks.';
        document.getElementById('dc-next-btn').classList.toggle('dc-hidden', currentIdx >= DOCKINGS.length - 1);
        document.getElementById('dc-overlay').classList.remove('dc-hidden');
        renderLevelGrid();
    }

    function onDockingLose(reason) {
        document.getElementById('dc-overlay-title').textContent = 'Docking Failed';
        document.getElementById('dc-overlay-desc').textContent = reason;
        document.getElementById('dc-next-btn').classList.add('dc-hidden');
        document.getElementById('dc-overlay').classList.remove('dc-hidden');
    }

    function updateHud() {
        document.getElementById('dc-water').textContent = Math.round(state.waterLevel) + '%';
        document.getElementById('dc-list').textContent = state.listDeg.toFixed(1) + ' deg';
        document.getElementById('dc-load').textContent = Math.round(state.maxBlockLoad * 100) + '%';
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Drydock concrete walls & floor
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(90, 90, 36, FLOOR_Y - 90);
        ctx.fillRect(CANVAS_W - 126, 90, 36, FLOOR_Y - 90);
        ctx.fillRect(90, FLOOR_Y, CANVAS_W - 180, 46);

        // Caisson water level
        if (state.waterLevel > 0) {
            const waterH = (state.waterLevel / 100) * 245;
            ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
            ctx.fillRect(126, FLOOR_Y - waterH, CANVAS_W - 252, waterH);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(126, FLOOR_Y - waterH);
            ctx.lineTo(CANVAS_W - 126, FLOOR_Y - waterH);
            ctx.stroke();
        }

        // Keel-crib blocks (7 floor slots)
        for (let i = 0; i < state.blocks.length; i++) {
            const b = state.blocks[i];
            if (b.placed) {
                const color = b.loadRatio > 0.85 ? '#f43f5e' : (b.loadRatio > 0.55 ? '#f59e0b' : '#34d399');
                ctx.fillStyle = '#334155';
                ctx.strokeStyle = color;
                ctx.lineWidth = 2.4;
                ctx.fillRect(b.x - 22, FLOOR_Y - 34, 44, 34);
                ctx.strokeRect(b.x - 22, FLOOR_Y - 34, 44, 34);

                ctx.fillStyle = color;
                ctx.font = 'bold 10px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(Math.round(b.loadRatio * 100) + '%', b.x, FLOOR_Y - 13);
            } else {
                ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
                ctx.setLineDash([4, 4]);
                ctx.lineWidth = 1.5;
                ctx.strokeRect(b.x - 22, FLOOR_Y - 34, 44, 34);
                ctx.setLineDash([]);
            }
        }

        // Ship hull cross-section settling onto keel blocks
        const hullY = FLOOR_Y - 34 - (state.waterLevel / 100) * 145;
        ctx.save();
        ctx.translate(480, hullY - 54);
        ctx.rotate((state.listDeg * Math.PI) / 180);

        ctx.fillStyle = '#334155';
        ctx.strokeStyle = Math.abs(state.listDeg) <= 3.5 ? '#34d399' : '#fbbf24';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-250, -52);
        ctx.lineTo(250, -52);
        ctx.lineTo(215, 42);
        ctx.lineTo(0, 54);
        ctx.lineTo(-215, 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Superstructure
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-70, -98, 140, 46);
        ctx.strokeRect(-70, -98, 140, 46);
        ctx.restore();
    }

    function renderLevelGrid() {
        const grid = document.getElementById('dc-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < DOCKINGS.length; i++) {
            const d = DOCKINGS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dc-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(d.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="dc-level-num">Docking ' + d.id + '</span>' +
                '<span class="dc-level-name">' + d.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadDocking(idx);
                    document.getElementById('dc-levels-modal').classList.add('dc-hidden');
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

        if (sy >= FLOOR_Y - 50 && sy <= FLOOR_Y + 12) {
            for (let i = 0; i < state.blocks.length; i++) {
                const b = state.blocks[i];
                if (Math.abs(sx - b.x) <= 28) {
                    b.placed = !b.placed;
                    return;
                }
            }
        }
    });

    document.getElementById('dc-pump-port').addEventListener('click', function () {
        state.pumpPort = !state.pumpPort;
        if (state.pumpPort) state.pumpStbd = false;
        syncPumpButtons();
    });
    document.getElementById('dc-pump-main').addEventListener('click', function () {
        state.pumpMain = !state.pumpMain;
        syncPumpButtons();
    });
    document.getElementById('dc-pump-stbd').addEventListener('click', function () {
        state.pumpStbd = !state.pumpStbd;
        if (state.pumpStbd) state.pumpPort = false;
        syncPumpButtons();
    });

    window.addEventListener('keydown', function (ev) {
        if (ev.key === '1') {
            state.pumpPort = !state.pumpPort;
            if (state.pumpPort) state.pumpStbd = false;
            syncPumpButtons();
        } else if (ev.key === '2') {
            state.pumpMain = !state.pumpMain;
            syncPumpButtons();
        } else if (ev.key === '3') {
            state.pumpStbd = !state.pumpStbd;
            if (state.pumpStbd) state.pumpPort = false;
            syncPumpButtons();
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadDocking(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('dc-help-modal').classList.toggle('dc-hidden');
        }
    });

    document.getElementById('dc-reset-btn').addEventListener('click', function () { loadDocking(currentIdx); });
    document.getElementById('dc-retry-btn').addEventListener('click', function () { loadDocking(currentIdx); });
    document.getElementById('dc-next-btn').addEventListener('click', function () { loadDocking(currentIdx + 1); });
    document.getElementById('dc-help-btn').addEventListener('click', function () {
        document.getElementById('dc-help-modal').classList.remove('dc-hidden');
    });
    document.getElementById('dc-help-close').addEventListener('click', function () {
        document.getElementById('dc-help-modal').classList.add('dc-hidden');
    });
    document.getElementById('dc-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('dc-levels-modal').classList.remove('dc-hidden');
    });
    document.getElementById('dc-levels-close').addEventListener('click', function () {
        document.getElementById('dc-levels-modal').classList.add('dc-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadDocking(0);
    requestAnimationFrame(frame);
}());
