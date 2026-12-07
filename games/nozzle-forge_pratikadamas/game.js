(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_nozzle_forge_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 480;
    const CX = CANVAS_W * 0.5;
    const CY = CANVAS_H * 0.5;

    function polyPoints(vertices, samplesPerEdge) {
        const pts = [];
        for (let i = 0; i < vertices.length; i++) {
            const a = vertices[i];
            const b = vertices[(i + 1) % vertices.length];
            for (let s = 0; s < samplesPerEdge; s++) {
                const t = s / samplesPerEdge;
                pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
            }
        }
        return pts;
    }

    function circlePoints(r, count) {
        const pts = [];
        for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2;
            pts.push({ x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r });
        }
        return pts;
    }

    function starPoints(rOut, rIn, spikes) {
        const verts = [];
        for (let i = 0; i < spikes * 2; i++) {
            const a = (i / (spikes * 2)) * Math.PI * 2;
            const r = i % 2 === 0 ? rOut : rIn;
            verts.push({ x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r });
        }
        return polyPoints(verts, 5);
    }

    const TEMPLATES = [
        { id: 1, name: 'Gusset Plate', pts: polyPoints([{ x: 300, y: 120 }, { x: 660, y: 120 }, { x: 660, y: 360 }, { x: 300, y: 360 }], 14) },
        { id: 2, name: 'Flange Ring', pts: circlePoints(145, 56) },
        { id: 3, name: 'Hex Bracket', pts: circlePoints(150, 6).length ? polyPoints([0, 1, 2, 3, 4, 5].map(function (i) { const a = (i * Math.PI) / 3; return { x: CX + Math.cos(a) * 155, y: CY + Math.sin(a) * 155 }; }), 10) : [] },
        { id: 4, name: 'L-Angle Brace', pts: polyPoints([{ x: 310, y: 100 }, { x: 430, y: 100 }, { x: 430, y: 270 }, { x: 650, y: 270 }, { x: 650, y: 380 }, { x: 310, y: 380 }], 10) },
        { id: 5, name: 'Star Impeller', pts: starPoints(165, 95, 5) },
        { id: 6, name: 'Diamond Cam', pts: polyPoints([{ x: CX, y: 80 }, { x: 680, y: CY }, { x: CX, y: 400 }, { x: 280, y: CY }], 14) },
        { id: 7, name: 'Truss Link', pts: polyPoints([{ x: 240, y: 175 }, { x: 720, y: 175 }, { x: 760, y: CY }, { x: 720, y: 305 }, { x: 240, y: 305 }, { x: 200, y: CY }], 10) },
        { id: 8, name: 'Cross Spider', pts: starPoints(170, 75, 4) },
        { id: 9, name: 'Gear Blank', pts: starPoints(165, 130, 8) },
        { id: 10, name: 'Turbine Lobe', pts: starPoints(170, 110, 6) },
        { id: 11, name: 'Sprocket Hub', pts: starPoints(175, 135, 10) },
        { id: 12, name: 'Titanium Bulkhead', pts: polyPoints([{ x: 260, y: 110 }, { x: 700, y: 110 }, { x: 740, y: 190 }, { x: 640, y: 370 }, { x: 320, y: 370 }, { x: 220, y: 190 }], 10) }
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

    const canvas = document.getElementById('nf-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let lastTime = 0;
    let cutting = false;
    let nozzleX = CX;
    let nozzleY = CY;

    function createPartState(tpl) {
        return {
            tpl: tpl,
            covered: new Uint8Array(tpl.pts.length),
            lagX: tpl.pts[0].x,
            lagY: tpl.pts[0].y,
            kerfTrail: [],
            sparks: [],
            feed: 100,
            garnet: 100,
            lagDist: 0,
            kerfErrSum: 0,
            kerfSamples: 0,
            status: 'playing'
        };
    }

    function loadTemplate(idx) {
        currentIdx = Math.max(0, Math.min(TEMPLATES.length - 1, idx));
        state = createPartState(TEMPLATES[currentIdx]);
        cutting = false;

        document.getElementById('nf-stage-title').textContent =
            'Part ' + state.tpl.id + ': ' + state.tpl.name;
        document.getElementById('nf-feed').value = String(state.feed);
        document.getElementById('nf-feed-val').textContent = state.feed + '%';
        document.getElementById('nf-overlay').classList.add('nf-hidden');
        updateHud();
        renderLevelGrid();
    }

    function computeProgressPct() {
        let count = 0;
        for (let i = 0; i < state.covered.length; i++) {
            if (state.covered[i]) count++;
        }
        return Math.round((count / state.covered.length) * 100);
    }

    function computeAccuracyPct() {
        if (state.kerfSamples === 0) return 100;
        const avgErr = state.kerfErrSum / state.kerfSamples;
        return Math.max(0, Math.round(100 - avgErr * 2.2));
    }

    function updateSimulation(dt) {
        if (!state || state.status !== 'playing') return;

        // Stream-lag curvature physics: bottom kerf follows nozzle with speed/feed-dependent lag
        const followRate = (state.feed / 100) * 10.5;
        state.lagX += (nozzleX - state.lagX) * Math.min(1, dt * followRate);
        state.lagY += (nozzleY - state.lagY) * Math.min(1, dt * followRate);
        state.lagDist = Math.hypot(nozzleX - state.lagX, nozzleY - state.lagY);

        if (cutting && state.garnet > 0) {
            state.garnet = Math.max(0, state.garnet - (state.feed / 100) * 3.8 * dt);
            state.kerfTrail.push({ x: state.lagX, y: state.lagY });
            if (state.kerfTrail.length > 400) state.kerfTrail.shift();

            // Mark covered template points & accumulate kerf accuracy
            let minDist = Infinity;
            for (let i = 0; i < state.tpl.pts.length; i++) {
                const pt = state.tpl.pts[i];
                const d = Math.hypot(state.lagX - pt.x, state.lagY - pt.y);
                if (d < minDist) minDist = d;
                if (d <= 20) state.covered[i] = 1;
            }
            state.kerfErrSum += Math.max(0, minDist - 6);
            state.kerfSamples++;

            // Water spray & garnet sparks
            for (let s = 0; s < 3; s++) {
                state.sparks.push({
                    x: state.lagX,
                    y: state.lagY,
                    vx: (Math.random() - 0.5) * 160,
                    vy: (Math.random() - 0.5) * 160,
                    life: 0.35,
                    color: s === 0 ? '#38bdf8' : '#fbbf24'
                });
            }
        }

        const nextS = [];
        for (let i = 0; i < state.sparks.length; i++) {
            const sp = state.sparks[i];
            sp.life -= dt;
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            if (sp.life > 0) nextS.push(sp);
        }
        state.sparks = nextS;
    }

    function inspectCut() {
        if (!state || state.status !== 'playing') return;
        const prog = computeProgressPct();
        const acc = computeAccuracyPct();
        if (prog >= 85 && acc >= 80) {
            state.status = 'won';
            if (!progress.cleared.includes(state.tpl.id)) {
                progress.cleared.push(state.tpl.id);
                saveProgress(progress);
            }
            document.getElementById('nf-overlay-title').textContent = 'Part ' + state.tpl.id + ' Approved';
            document.getElementById('nf-overlay-desc').textContent =
                'Cut Progress: ' + prog + '% | Kerf Accuracy: ' + acc + '%.';
            document.getElementById('nf-next-btn').classList.toggle('nf-hidden', currentIdx >= TEMPLATES.length - 1);
            document.getElementById('nf-overlay').classList.remove('nf-hidden');
            renderLevelGrid();
        } else {
            state.status = 'lost';
            document.getElementById('nf-overlay-title').textContent = 'Out of Tolerance';
            document.getElementById('nf-overlay-desc').textContent =
                'Progress ' + prog + '% (need 85%), Accuracy ' + acc + '% (need 80%).';
            document.getElementById('nf-next-btn').classList.add('nf-hidden');
            document.getElementById('nf-overlay').classList.remove('nf-hidden');
        }
    }

    function updateHud() {
        document.getElementById('nf-prog').textContent = computeProgressPct() + '%';
        document.getElementById('nf-acc').textContent = computeAccuracyPct() + '%';
        document.getElementById('nf-garnet').textContent = Math.round(state.garnet) + '%';
        document.getElementById('nf-lag').textContent = state.lagDist.toFixed(1) + ' px';
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Brushed titanium/steel plate
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.fillRect(140, 50, 680, 380);
        ctx.strokeRect(140, 50, 680, 380);

        // Target template outline
        const pts = state.tpl.pts;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
            if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
            else ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);

        // Cut kerf trail
        ctx.fillStyle = '#020617';
        for (let i = 0; i < state.kerfTrail.length; i++) {
            const k = state.kerfTrail[i];
            ctx.beginPath();
            ctx.arc(k.x, k.y, 4, 0, Math.PI * 2);
            ctx.fill();
        }

        // Stream-lag vector between nozzle and bottom kerf
        if (cutting) {
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(nozzleX, nozzleY);
            ctx.lineTo(state.lagX, state.lagY);
            ctx.stroke();
        }

        // Nozzle head
        ctx.beginPath();
        ctx.arc(nozzleX, nozzleY, 8, 0, Math.PI * 2);
        ctx.fillStyle = cutting ? '#38bdf8' : '#94a3b8';
        ctx.fill();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Sparks & water spray
        for (let i = 0; i < state.sparks.length; i++) {
            const sp = state.sparks[i];
            ctx.fillStyle = sp.color;
            ctx.fillRect(sp.x, sp.y, 3, 3);
        }
    }

    function renderLevelGrid() {
        const grid = document.getElementById('nf-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < TEMPLATES.length; i++) {
            const t = TEMPLATES[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'nf-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(t.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="nf-level-num">Part ' + t.id + '</span>' +
                '<span class="nf-level-name">' + t.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadTemplate(idx);
                    document.getElementById('nf-levels-modal').classList.add('nf-hidden');
                };
            }(i)));
            grid.appendChild(btn);
        }
    }

    function updatePointer(ev) {
        const rect = canvas.getBoundingClientRect();
        nozzleX = (ev.clientX - rect.left) * (CANVAS_W / rect.width);
        nozzleY = (ev.clientY - rect.top) * (CANVAS_H / rect.height);
    }

    canvas.addEventListener('mousedown', function (ev) { cutting = true; updatePointer(ev); state.lagX = nozzleX; state.lagY = nozzleY; });
    canvas.addEventListener('mousemove', updatePointer);
    window.addEventListener('mouseup', function () { cutting = false; });

    document.getElementById('nf-feed').addEventListener('input', function (ev) {
        state.feed = parseInt(ev.target.value, 10);
        document.getElementById('nf-feed-val').textContent = state.feed + '%';
    });
    document.getElementById('nf-finish-btn').addEventListener('click', inspectCut);

    window.addEventListener('keydown', function (ev) {
        if (ev.key === 'w' || ev.key === 'W') {
            state.feed = Math.min(150, state.feed + 10);
            document.getElementById('nf-feed').value = String(state.feed);
            document.getElementById('nf-feed-val').textContent = state.feed + '%';
        } else if (ev.key === 's' || ev.key === 'S') {
            state.feed = Math.max(50, state.feed - 10);
            document.getElementById('nf-feed').value = String(state.feed);
            document.getElementById('nf-feed-val').textContent = state.feed + '%';
        } else if (ev.key === ' ') {
            ev.preventDefault();
            inspectCut();
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadTemplate(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('nf-help-modal').classList.toggle('nf-hidden');
        }
    });

    document.getElementById('nf-reset-btn').addEventListener('click', function () { loadTemplate(currentIdx); });
    document.getElementById('nf-retry-btn').addEventListener('click', function () { loadTemplate(currentIdx); });
    document.getElementById('nf-next-btn').addEventListener('click', function () { loadTemplate(currentIdx + 1); });
    document.getElementById('nf-help-btn').addEventListener('click', function () {
        document.getElementById('nf-help-modal').classList.remove('nf-hidden');
    });
    document.getElementById('nf-help-close').addEventListener('click', function () {
        document.getElementById('nf-help-modal').classList.add('nf-hidden');
    });
    document.getElementById('nf-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('nf-levels-modal').classList.remove('nf-hidden');
    });
    document.getElementById('nf-levels-close').addEventListener('click', function () {
        document.getElementById('nf-levels-modal').classList.add('nf-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadTemplate(0);
    requestAnimationFrame(frame);
}());
