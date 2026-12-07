(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_oil_rig_derrick_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 480;

    const BOREHOLES = [
        { id: 1, name: 'Shallow Sandstone', targetDepth: 800, baseHardness: 1.0, poreMin: 24, fracMax: 68 },
        { id: 2, name: 'Coastal Siltstone', targetDepth: 1000, baseHardness: 1.1, poreMin: 28, fracMax: 68 },
        { id: 3, name: 'Shale Shelf', targetDepth: 1200, baseHardness: 1.2, poreMin: 32, fracMax: 66 },
        { id: 4, name: 'Limestone Cap', targetDepth: 1450, baseHardness: 1.3, poreMin: 36, fracMax: 70 },
        { id: 5, name: 'Salt Dome Flank', targetDepth: 1650, baseHardness: 1.35, poreMin: 40, fracMax: 72 },
        { id: 6, name: 'Overpressured Shale', targetDepth: 1900, baseHardness: 1.45, poreMin: 46, fracMax: 74 },
        { id: 7, name: 'Dolomite Ridge', targetDepth: 2150, baseHardness: 1.55, poreMin: 48, fracMax: 74 },
        { id: 8, name: 'Gas-Pocket Basin', targetDepth: 2400, baseHardness: 1.6, poreMin: 54, fracMax: 78 },
        { id: 9, name: 'Basalt Intrusion', targetDepth: 2650, baseHardness: 1.75, poreMin: 56, fracMax: 80 },
        { id: 10, name: 'Deep Sour-Gas', targetDepth: 2900, baseHardness: 1.8, poreMin: 62, fracMax: 84 },
        { id: 11, name: 'Granite Basement', targetDepth: 3150, baseHardness: 1.95, poreMin: 64, fracMax: 85 },
        { id: 12, name: 'Ultra-Deep Reservoir', targetDepth: 3400, baseHardness: 2.05, poreMin: 68, fracMax: 88 }
    ];

    function buildStrata(borehole) {
        const layers = [
            { name: 'Alluvial Sand', color: '#78350f', hardness: 0.7 * borehole.baseHardness, pore: borehole.poreMin - 6, frac: borehole.fracMax + 10 },
            { name: 'Marine Shale', color: '#334155', hardness: 1.0 * borehole.baseHardness, pore: borehole.poreMin, frac: borehole.fracMax },
            { name: 'Dense Limestone', color: '#475569', hardness: 1.35 * borehole.baseHardness, pore: borehole.poreMin + 8, frac: borehole.fracMax + 4 },
            { name: 'Gas-Bearing Zone', color: '#1e3a8a', hardness: 1.2 * borehole.baseHardness, pore: borehole.poreMin + 14, frac: borehole.fracMax - 2 }
        ];
        const step = borehole.targetDepth / layers.length;
        return layers.map(function (l, i) {
            return Object.assign({}, l, { top: i * step, bottom: (i + 1) * step });
        });
    }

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

    const canvas = document.getElementById('ord-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let paused = false;
    let lastTime = 0;

    function createBoreholeState(borehole) {
        const strata = buildStrata(borehole);
        return {
            borehole: borehole,
            strata: strata,
            depth: 0,
            wob: 40,
            mudPressure: Math.round((strata[0].pore + strata[0].frac) * 0.5),
            bitTemp: 25,
            kickLevel: 0,
            chokeOpen: false,
            rotAngle: 0,
            status: 'playing'
        };
    }

    function loadBorehole(idx) {
        currentIdx = Math.max(0, Math.min(BOREHOLES.length - 1, idx));
        state = createBoreholeState(BOREHOLES[currentIdx]);
        paused = false;

        document.getElementById('ord-stage-title').textContent =
            'Borehole ' + state.borehole.id + ': ' + state.borehole.name;
        document.getElementById('ord-wob').value = String(state.wob);
        document.getElementById('ord-wob-val').textContent = state.wob + '%';
        document.getElementById('ord-mud').value = String(state.mudPressure);
        document.getElementById('ord-mud-val').textContent = state.mudPressure + ' bar';
        document.getElementById('ord-choke-btn').classList.remove('active');
        document.getElementById('ord-choke-btn').textContent = '[C] Choke: OFF';
        document.getElementById('ord-overlay').classList.add('ord-hidden');
        document.getElementById('ord-pause-label').textContent = 'Pause';
        updateHud();
        renderLevelGrid();
    }

    function getCurrentStratum() {
        for (let i = 0; i < state.strata.length; i++) {
            if (state.depth <= state.strata[i].bottom) return state.strata[i];
        }
        return state.strata[state.strata.length - 1];
    }

    function updateSimulation(dt) {
        if (paused || state.status !== 'playing') return;

        const st = getCurrentStratum();
        state.rotAngle += dt * (2 + state.wob * 0.08);

        // Rate of penetration (ROP)
        const rop = (state.wob * 1.45) / st.hardness;
        state.depth = Math.min(state.borehole.targetDepth, state.depth + rop * dt);

        // Bit-wear temperature: WOB heats, mud circulation cools
        const heatGain = (state.wob * 0.24) * st.hardness;
        const mudCooling = 6.5 + state.mudPressure * 0.14;
        state.bitTemp = Math.max(20, Math.min(105, state.bitTemp + (heatGain - mudCooling) * dt));

        // Mud-weight pressure balancing vs. pore pressure & fracture gradient
        const effectivePressure = state.mudPressure + (state.chokeOpen ? 12 : 0);
        if (effectivePressure < st.pore) {
            state.kickLevel += (st.pore - effectivePressure) * 0.9 * dt;
        } else if (state.chokeOpen && state.kickLevel > 0) {
            state.kickLevel = Math.max(0, state.kickLevel - 16 * dt);
        } else {
            state.kickLevel = Math.max(0, state.kickLevel - 4 * dt);
        }

        if (effectivePressure > st.frac + 4) {
            state.status = 'lost';
            onBoreholeLose('Lost circulation! Mud pressure fractured ' + st.name + ' (>' + st.frac + ' bar).');
            return;
        }
        if (state.kickLevel >= 100) {
            state.status = 'lost';
            onBoreholeLose('Gas kick blowout! Raise Mud Pressure or engage Choke Manifold.');
            return;
        }
        if (state.bitTemp >= 100) {
            state.status = 'lost';
            onBoreholeLose('Drill bit overheated and seized! Reduce Bit Weight (WOB).');
            return;
        }

        if (state.depth >= state.borehole.targetDepth) {
            state.status = 'won';
            onBoreholeWin();
        }
    }

    function onBoreholeWin() {
        if (!progress.cleared.includes(state.borehole.id)) {
            progress.cleared.push(state.borehole.id);
            saveProgress(progress);
        }
        document.getElementById('ord-overlay-title').textContent = 'Borehole ' + state.borehole.id + ' Cased';
        document.getElementById('ord-overlay-desc').textContent =
            'Reached ' + state.borehole.targetDepth + ' m safely without kick or strata fracture.';
        document.getElementById('ord-next-btn').classList.toggle('ord-hidden', currentIdx >= BOREHOLES.length - 1);
        document.getElementById('ord-overlay').classList.remove('ord-hidden');
        renderLevelGrid();
    }

    function onBoreholeLose(reason) {
        document.getElementById('ord-overlay-title').textContent = 'Drilling Halted';
        document.getElementById('ord-overlay-desc').textContent = reason;
        document.getElementById('ord-next-btn').classList.add('ord-hidden');
        document.getElementById('ord-overlay').classList.remove('ord-hidden');
    }

    function updateHud() {
        const st = getCurrentStratum();
        document.getElementById('ord-depth').textContent =
            Math.round(state.depth) + ' / ' + state.borehole.targetDepth + ' m';
        document.getElementById('ord-temp').textContent = Math.round(state.bitTemp) + '%';
        document.getElementById('ord-kick').textContent = Math.round(state.kickLevel) + '%';
        document.getElementById('ord-window').textContent = st.pore + ' - ' + st.frac + ' bar';
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        const surfaceY = 105;
        const subH = CANVAS_H - surfaceY;

        // Draw geological strata
        for (let i = 0; i < state.strata.length; i++) {
            const st = state.strata[i];
            const y0 = surfaceY + (st.top / state.borehole.targetDepth) * subH;
            const y1 = surfaceY + (st.bottom / state.borehole.targetDepth) * subH;
            ctx.fillStyle = st.color;
            ctx.fillRect(0, y0, CANVAS_W, y1 - y0);

            ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
            ctx.font = 'bold 12px ui-sans-serif, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(st.name + ' [' + st.pore + '-' + st.frac + ' bar]', 24, y0 + 22);
        }

        // Derrick tower on surface
        const rigX = CANVAS_W * 0.5;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(rigX - 28, surfaceY);
        ctx.lineTo(rigX, 18);
        ctx.lineTo(rigX + 28, surfaceY);
        ctx.stroke();

        // Borehole casing & drill string
        const bitY = surfaceY + (state.depth / state.borehole.targetDepth) * (subH - 14);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(rigX - 18, surfaceY, 36, bitY - surfaceY + 8);

        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(rigX, 42);
        ctx.lineTo(rigX, bitY);
        ctx.stroke();

        // Rotating drill bit
        ctx.save();
        ctx.translate(rigX, bitY);
        ctx.fillStyle = state.bitTemp > 75 ? '#f43f5e' : '#38bdf8';
        const toothW = 14 + Math.sin(state.rotAngle) * 3;
        ctx.beginPath();
        ctx.moveTo(-toothW, -6);
        ctx.lineTo(toothW, -6);
        ctx.lineTo(0, 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function renderLevelGrid() {
        const grid = document.getElementById('ord-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < BOREHOLES.length; i++) {
            const b = BOREHOLES[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ord-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(b.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="ord-level-num">Borehole ' + b.id + '</span>' +
                '<span class="ord-level-name">' + b.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadBorehole(idx);
                    document.getElementById('ord-levels-modal').classList.add('ord-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    document.getElementById('ord-wob').addEventListener('input', function (ev) {
        state.wob = parseFloat(ev.target.value);
        document.getElementById('ord-wob-val').textContent = state.wob + '%';
    });
    document.getElementById('ord-mud').addEventListener('input', function (ev) {
        state.mudPressure = parseFloat(ev.target.value);
        document.getElementById('ord-mud-val').textContent = state.mudPressure + ' bar';
    });
    document.getElementById('ord-choke-btn').addEventListener('click', function () {
        state.chokeOpen = !state.chokeOpen;
        const btn = document.getElementById('ord-choke-btn');
        btn.classList.toggle('active', state.chokeOpen);
        btn.textContent = '[C] Choke: ' + (state.chokeOpen ? 'ON' : 'OFF');
    });

    window.addEventListener('keydown', function (ev) {
        if (ev.key === 'w' || ev.key === 'W') {
            state.wob = Math.min(100, state.wob + 4);
            document.getElementById('ord-wob').value = String(state.wob);
            document.getElementById('ord-wob-val').textContent = state.wob + '%';
        } else if (ev.key === 's' || ev.key === 'S') {
            state.wob = Math.max(0, state.wob - 4);
            document.getElementById('ord-wob').value = String(state.wob);
            document.getElementById('ord-wob-val').textContent = state.wob + '%';
        } else if (ev.key === 'd' || ev.key === 'D') {
            state.mudPressure = Math.min(120, state.mudPressure + 4);
            document.getElementById('ord-mud').value = String(state.mudPressure);
            document.getElementById('ord-mud-val').textContent = state.mudPressure + ' bar';
        } else if (ev.key === 'a' || ev.key === 'A') {
            state.mudPressure = Math.max(10, state.mudPressure - 4);
            document.getElementById('ord-mud').value = String(state.mudPressure);
            document.getElementById('ord-mud-val').textContent = state.mudPressure + ' bar';
        } else if (ev.key === 'c' || ev.key === 'C') {
            document.getElementById('ord-choke-btn').click();
        } else if (ev.key === ' ') {
            ev.preventDefault();
            paused = !paused;
            document.getElementById('ord-pause-label').textContent = paused ? 'Resume' : 'Pause';
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadBorehole(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('ord-help-modal').classList.toggle('ord-hidden');
        }
    });

    document.getElementById('ord-pause-btn').addEventListener('click', function () {
        paused = !paused;
        document.getElementById('ord-pause-label').textContent = paused ? 'Resume' : 'Pause';
    });
    document.getElementById('ord-reset-btn').addEventListener('click', function () { loadBorehole(currentIdx); });
    document.getElementById('ord-retry-btn').addEventListener('click', function () { loadBorehole(currentIdx); });
    document.getElementById('ord-next-btn').addEventListener('click', function () { loadBorehole(currentIdx + 1); });
    document.getElementById('ord-help-btn').addEventListener('click', function () {
        document.getElementById('ord-help-modal').classList.remove('ord-hidden');
    });
    document.getElementById('ord-help-close').addEventListener('click', function () {
        document.getElementById('ord-help-modal').classList.add('ord-hidden');
    });
    document.getElementById('ord-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('ord-levels-modal').classList.remove('ord-hidden');
    });
    document.getElementById('ord-levels-close').addEventListener('click', function () {
        document.getElementById('ord-levels-modal').classList.add('ord-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadBorehole(0);
    requestAnimationFrame(frame);
}());
