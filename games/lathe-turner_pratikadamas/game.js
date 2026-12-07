(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_lathe_turner_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 480;
    const SLICES = 64;
    const BLANK_X0 = 150;
    const BLANK_W = 660;
    const AXIS_Y = 235;
    const MAX_R = 96;

    function buildProfile(fn) {
        const arr = new Float32Array(SLICES);
        for (let i = 0; i < SLICES; i++) {
            const u = i / (SLICES - 1);
            arr[i] = Math.max(18, Math.min(MAX_R - 4, fn(u)));
        }
        return arr;
    }

    const BLUEPRINTS = [
        { id: 1, name: 'Tapered Dowel', target: buildProfile(function (u) { return 84 - u * 36; }) },
        { id: 2, name: 'Classic Baluster', target: buildProfile(function (u) { return 58 + 24 * Math.sin(u * Math.PI * 2); }) },
        { id: 3, name: 'Urn Finial', target: buildProfile(function (u) { return 42 + 40 * Math.sin(u * Math.PI) * (1 - 0.3 * u); }) },
        { id: 4, name: 'Twin Bead', target: buildProfile(function (u) { return 52 + 26 * Math.abs(Math.sin(u * Math.PI * 2)); }) },
        { id: 5, name: 'Cove & Fillet', target: buildProfile(function (u) { return 76 - 34 * Math.sin(u * Math.PI); }) },
        { id: 6, name: 'Chess Pawn', target: buildProfile(function (u) { return u < 0.25 ? 78 : (u > 0.72 ? 56 * Math.sin((u - 0.72) / 0.28 * Math.PI) + 22 : 34 + 14 * (1 - u)); }) },
        { id: 7, name: 'Goblet Stem', target: buildProfile(function (u) { return u < 0.3 ? 68 - u * 110 : (u > 0.65 ? 36 + (u - 0.65) * 140 : 32); }) },
        { id: 8, name: 'Pagoda Spire', target: buildProfile(function (u) { return 82 * (1 - u * 0.65) + 12 * Math.sin(u * Math.PI * 5); }) },
        { id: 9, name: 'Acorn Newel', target: buildProfile(function (u) { return 46 + 34 * Math.sin(u * Math.PI * 1.5); }) },
        { id: 10, name: 'Flute Column', target: buildProfile(function (u) { return 64 + 16 * Math.cos(u * Math.PI * 6); }) },
        { id: 11, name: 'Crown Scepter', target: buildProfile(function (u) { return 48 + 28 * Math.sin(u * Math.PI * 3) + 10 * Math.cos(u * Math.PI * 6); }) },
        { id: 12, name: 'Master Chalice', target: buildProfile(function (u) { return 36 + 38 * Math.pow(Math.sin(u * Math.PI * 2.5), 2); }) }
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

    const canvas = document.getElementById('lt-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let lastTime = 0;
    let pointerDown = false;
    let pointerX = CANVAS_W * 0.5;
    let pointerY = AXIS_Y + MAX_R + 20;

    function createBlueprintState(bp) {
        const wood = new Float32Array(SLICES);
        wood.fill(MAX_R);
        return {
            bp: bp,
            wood: wood,
            chisel: 'gouge',
            rpm: 1400,
            spinPhase: 0,
            catches: 0,
            kickback: 0,
            particles: [],
            status: 'playing'
        };
    }

    function loadBlueprint(idx) {
        currentIdx = Math.max(0, Math.min(BLUEPRINTS.length - 1, idx));
        state = createBlueprintState(BLUEPRINTS[currentIdx]);

        document.getElementById('lt-stage-title').textContent =
            'Blueprint ' + state.bp.id + ': ' + state.bp.name;
        document.getElementById('lt-rpm').value = String(state.rpm);
        document.getElementById('lt-rpm-val').textContent = state.rpm + ' RPM';
        document.getElementById('lt-overlay').classList.add('lt-hidden');
        syncChiselButtons();
        updateHud();
        renderLevelGrid();
    }

    function syncChiselButtons() {
        document.getElementById('lt-gouge-btn').classList.toggle('active', state.chisel === 'gouge');
        document.getElementById('lt-skew-btn').classList.toggle('active', state.chisel === 'skew');
    }

    function computeAccuracy() {
        let errSum = 0;
        for (let i = 0; i < SLICES; i++) {
            errSum += Math.abs(state.wood[i] - state.bp.target[i]);
        }
        const avgErr = errSum / SLICES;
        return Math.max(0, Math.round(100 - avgErr * 1.45 - state.catches * 2));
    }

    function spawnShavings(x, y, isSpark) {
        const count = isSpark ? 8 : 3;
        for (let i = 0; i < count; i++) {
            state.particles.push({
                x: x,
                y: y,
                vx: (Math.random() - 0.5) * 140,
                vy: (isSpark ? -140 : 60) + Math.random() * 120,
                life: 0.65,
                color: isSpark ? '#f43f5e' : '#fbbf24'
            });
        }
    }

    function updateSimulation(dt) {
        if (!state || state.status !== 'playing') return;

        state.spinPhase += dt * (state.rpm / 60) * 0.4;
        if (state.kickback > 0) state.kickback = Math.max(0, state.kickback - dt);

        // Carve wood when pointer is pressed
        if (pointerDown && state.kickback <= 0) {
            const sliceW = BLANK_W / SLICES;
            const centerSlice = Math.floor((pointerX - BLANK_X0) / sliceW);
            const toolRadius = Math.abs(pointerY - AXIS_Y);

            if (centerSlice >= 0 && centerSlice < SLICES && toolRadius < MAX_R + 8) {
                const halfSpan = state.chisel === 'gouge' ? 2 : 1;
                const cutRate = (state.rpm / 1400) * (state.chisel === 'gouge' ? 48 : 34) * dt;
                const catchLimit = 14 + (state.rpm / 2400) * 10;

                for (let s = centerSlice - halfSpan; s <= centerSlice + halfSpan; s++) {
                    if (s < 0 || s >= SLICES) continue;
                    const diff = state.wood[s] - toolRadius;
                    if (diff > catchLimit) {
                        state.catches++;
                        state.kickback = 0.45;
                        spawnShavings(BLANK_X0 + s * sliceW, AXIS_Y + state.wood[s], true);
                        break;
                    }
                    if (diff > 0) {
                        state.wood[s] = Math.max(10, state.wood[s] - Math.min(diff, cutRate));
                        if (Math.random() < 0.45) {
                            spawnShavings(BLANK_X0 + s * sliceW, AXIS_Y + state.wood[s], false);
                        }
                    }
                }
            }
        }

        // Update wood-shaving particles
        const nextP = [];
        for (let i = 0; i < state.particles.length; i++) {
            const p = state.particles[i];
            p.life -= dt;
            p.vy += 320 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life > 0 && p.y < CANVAS_H) nextP.push(p);
        }
        state.particles = nextP;
    }

    function finishTurning() {
        if (!state || state.status !== 'playing') return;
        const acc = computeAccuracy();
        if (acc >= 85) {
            state.status = 'won';
            if (!progress.cleared.includes(state.bp.id)) {
                progress.cleared.push(state.bp.id);
                saveProgress(progress);
            }
            document.getElementById('lt-overlay-title').textContent = 'Blueprint ' + state.bp.id + ' Approved';
            document.getElementById('lt-overlay-desc').textContent =
                'Profile accuracy: ' + acc + '% (' + state.catches + ' catches).';
            document.getElementById('lt-next-btn').classList.toggle('lt-hidden', currentIdx >= BLUEPRINTS.length - 1);
            document.getElementById('lt-overlay').classList.remove('lt-hidden');
            renderLevelGrid();
        } else {
            state.status = 'lost';
            document.getElementById('lt-overlay-title').textContent = 'Profile Rejected (' + acc + '%)';
            document.getElementById('lt-overlay-desc').textContent =
                'Needs at least 85% accuracy to pass inspection.';
            document.getElementById('lt-next-btn').classList.add('lt-hidden');
            document.getElementById('lt-overlay').classList.remove('lt-hidden');
        }
    }

    function updateHud() {
        document.getElementById('lt-acc').textContent = computeAccuracy() + '%';
        document.getElementById('lt-catches').textContent = String(state.catches);
        document.getElementById('lt-rpm-hud').textContent = String(state.rpm);
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Lathe headstock & tailstock
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(70, AXIS_Y - 56, 80, 112);
        ctx.fillRect(BLANK_X0 + BLANK_W, AXIS_Y - 40, 60, 80);

        const sliceW = BLANK_W / SLICES;

        // Spinning hardwood blank
        for (let i = 0; i < SLICES; i++) {
            const r = state.wood[i];
            const x = BLANK_X0 + i * sliceW;
            const grain = Math.sin(state.spinPhase + i * 0.4) * 14;
            ctx.fillStyle = 'rgb(' + Math.round(145 + grain) + ',' + Math.round(88 + grain * 0.5) + ',42)';
            ctx.fillRect(x, AXIS_Y - r, Math.ceil(sliceW), r * 2);
        }

        // Cyan target blueprint outline
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < SLICES; i++) {
            const x = BLANK_X0 + (i + 0.5) * sliceW;
            const y = AXIS_Y - state.bp.target[i];
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.beginPath();
        for (let i = 0; i < SLICES; i++) {
            const x = BLANK_X0 + (i + 0.5) * sliceW;
            const y = AXIS_Y + state.bp.target[i];
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Chisel toolhead
        const kickOffset = state.kickback > 0 ? 28 : 0;
        ctx.fillStyle = state.kickback > 0 ? '#f43f5e' : '#cbd5e1';
        ctx.fillRect(pointerX - (state.chisel === 'gouge' ? 12 : 5), pointerY + kickOffset, state.chisel === 'gouge' ? 24 : 10, 48);

        // Shaving particles
        for (let i = 0; i < state.particles.length; i++) {
            const p = state.particles[i];
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x, p.y, 4, 4);
        }
    }

    function renderLevelGrid() {
        const grid = document.getElementById('lt-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < BLUEPRINTS.length; i++) {
            const b = BLUEPRINTS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lt-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(b.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="lt-level-num">Blueprint ' + b.id + '</span>' +
                '<span class="lt-level-name">' + b.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadBlueprint(idx);
                    document.getElementById('lt-levels-modal').classList.add('lt-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    function updatePointer(ev) {
        const rect = canvas.getBoundingClientRect();
        pointerX = (ev.clientX - rect.left) * (CANVAS_W / rect.width);
        pointerY = (ev.clientY - rect.top) * (CANVAS_H / rect.height);
    }

    canvas.addEventListener('mousedown', function (ev) { pointerDown = true; updatePointer(ev); });
    canvas.addEventListener('mousemove', updatePointer);
    window.addEventListener('mouseup', function () { pointerDown = false; });

    document.getElementById('lt-gouge-btn').addEventListener('click', function () { state.chisel = 'gouge'; syncChiselButtons(); });
    document.getElementById('lt-skew-btn').addEventListener('click', function () { state.chisel = 'skew'; syncChiselButtons(); });
    document.getElementById('lt-rpm').addEventListener('input', function (ev) {
        state.rpm = parseInt(ev.target.value, 10);
        document.getElementById('lt-rpm-val').textContent = state.rpm + ' RPM';
    });

    window.addEventListener('keydown', function (ev) {
        if (ev.key === '1') { state.chisel = 'gouge'; syncChiselButtons(); }
        else if (ev.key === '2') { state.chisel = 'skew'; syncChiselButtons(); }
        else if (ev.key === 'w' || ev.key === 'W') {
            state.rpm = Math.min(2400, state.rpm + 100);
            document.getElementById('lt-rpm').value = String(state.rpm);
            document.getElementById('lt-rpm-val').textContent = state.rpm + ' RPM';
        } else if (ev.key === 's' || ev.key === 'S') {
            state.rpm = Math.max(600, state.rpm - 100);
            document.getElementById('lt-rpm').value = String(state.rpm);
            document.getElementById('lt-rpm-val').textContent = state.rpm + ' RPM';
        } else if (ev.key === ' ') {
            ev.preventDefault();
            finishTurning();
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadBlueprint(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('lt-help-modal').classList.toggle('lt-hidden');
        }
    });

    document.getElementById('lt-finish-btn').addEventListener('click', finishTurning);
    document.getElementById('lt-reset-btn').addEventListener('click', function () { loadBlueprint(currentIdx); });
    document.getElementById('lt-retry-btn').addEventListener('click', function () { loadBlueprint(currentIdx); });
    document.getElementById('lt-next-btn').addEventListener('click', function () { loadBlueprint(currentIdx + 1); });
    document.getElementById('lt-help-btn').addEventListener('click', function () {
        document.getElementById('lt-help-modal').classList.remove('lt-hidden');
    });
    document.getElementById('lt-help-close').addEventListener('click', function () {
        document.getElementById('lt-help-modal').classList.add('lt-hidden');
    });
    document.getElementById('lt-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('lt-levels-modal').classList.remove('lt-hidden');
    });
    document.getElementById('lt-levels-close').addEventListener('click', function () {
        document.getElementById('lt-levels-modal').classList.add('lt-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadBlueprint(0);
    requestAnimationFrame(frame);
}());
