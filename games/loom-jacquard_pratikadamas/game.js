(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_loom_jacquard_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 520;

    function makePattern(size, fn) {
        const grid = [];
        for (let r = 0; r < size; r++) {
            const row = [];
            for (let c = 0; c < size; c++) {
                row.push(fn(r, c, size) ? 1 : 0);
            }
            grid.push(row);
        }
        return grid;
    }

    const COMMISSIONS = [
        {
            id: 1,
            name: 'Plain Tabby',
            size: 6,
            speed: 1.05,
            target: makePattern(6, function (r, c) { return (r + c) % 2 === 0; })
        },
        {
            id: 2,
            name: 'Twin Stripes',
            size: 6,
            speed: 1.15,
            target: makePattern(6, function (r, c) { return c % 2 === 0; })
        },
        {
            id: 3,
            name: 'Chevron Twill',
            size: 6,
            speed: 1.2,
            target: makePattern(6, function (r, c) { return (r + c) % 3 === 0; })
        },
        {
            id: 4,
            name: 'Diamond Medallion',
            size: 8,
            speed: 1.25,
            target: makePattern(8, function (r, c, n) {
                const d = Math.abs(r - (n - 1) / 2) + Math.abs(c - (n - 1) / 2);
                return d <= 3.1 && d >= 1.4;
            })
        },
        {
            id: 5,
            name: 'Herringbone',
            size: 8,
            speed: 1.3,
            target: makePattern(8, function (r, c) {
                return c < 4 ? (r + c) % 2 === 0 : (r - c + 8) % 2 === 0;
            })
        },
        {
            id: 6,
            name: 'Greek Key Border',
            size: 8,
            speed: 1.35,
            target: makePattern(8, function (r, c, n) {
                return r === 0 || r === n - 1 || c === 0 || c === n - 1 || (r >= 2 && r <= 5 && c >= 2 && c <= 5 && (r === 2 || c === 5));
            })
        },
        {
            id: 7,
            name: 'Houndstooth',
            size: 8,
            speed: 1.4,
            target: makePattern(8, function (r, c) {
                return (r % 4 < 2 && c % 4 < 2) || ((r + c) % 4 === 2);
            })
        },
        {
            id: 8,
            name: 'Basketweave',
            size: 8,
            speed: 1.45,
            target: makePattern(8, function (r, c) {
                return (Math.floor(r / 2) + Math.floor(c / 2)) % 2 === 0;
            })
        },
        {
            id: 9,
            name: 'Star Rosette',
            size: 8,
            speed: 1.5,
            target: makePattern(8, function (r, c, n) {
                return r === c || r + c === n - 1 || r === 3 || c === 4;
            })
        },
        {
            id: 10,
            name: 'Lattice Trellis',
            size: 8,
            speed: 1.55,
            target: makePattern(8, function (r, c) {
                return (r + c) % 4 === 0 || (r - c + 8) % 4 === 0;
            })
        },
        {
            id: 11,
            name: 'Crown Crest',
            size: 8,
            speed: 1.6,
            target: makePattern(8, function (r, c) {
                return r === 6 || (r >= 2 && r <= 5 && (c === 1 || c === 3 || c === 4 || c === 6)) || (r === 1 && (c === 1 || c === 6));
            })
        },
        {
            id: 12,
            name: 'Imperial Brocade',
            size: 8,
            speed: 1.65,
            target: makePattern(8, function (r, c, n) {
                const edge = r === 0 || c === 0 || r === n - 1 || c === n - 1;
                const core = (r === 3 || r === 4) && (c === 3 || c === 4);
                return edge || core || (r + c) % 3 === 1;
            })
        }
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

    const canvas = document.getElementById('lj-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let lastTime = 0;

    function createCommissionState(comm) {
        const n = comm.size;
        const card = [];
        const woven = [];
        for (let r = 0; r < n; r++) {
            card.push(new Array(n).fill(0));
            woven.push(null);
        }
        return {
            comm: comm,
            size: n,
            card: card,
            woven: woven,
            activeRow: 0,
            shuttlePos: 0.5,
            shuttleDir: 1,
            beatFeedback: 'Ready',
            status: 'playing'
        };
    }

    function loadCommission(idx) {
        currentIdx = Math.max(0, Math.min(COMMISSIONS.length - 1, idx));
        state = createCommissionState(COMMISSIONS[currentIdx]);

        document.getElementById('lj-stage-title').textContent =
            'Commission ' + state.comm.id + ': ' + state.comm.name;
        document.getElementById('lj-overlay').classList.add('lj-hidden');
        updateHud();
        renderLevelGrid();
    }

    function computeAccuracy() {
        const n = state.size;
        let checked = 0;
        let matched = 0;
        for (let r = 0; r < n; r++) {
            if (!state.woven[r]) continue;
            for (let c = 0; c < n; c++) {
                checked++;
                if (state.woven[r][c] === state.comm.target[r][c]) matched++;
            }
        }
        if (checked === 0) return 100;
        return Math.round((matched / checked) * 100);
    }

    function throwShuttle() {
        if (!state || state.status !== 'playing') return;
        const inSweetSpot = Math.abs(state.shuttlePos - 0.5) <= 0.16;
        state.beatFeedback = inSweetSpot ? 'Clean Shed' : 'Loose Pick';

        state.woven[state.activeRow] = state.card[state.activeRow].slice();
        state.activeRow++;

        if (state.activeRow >= state.size) {
            const acc = computeAccuracy();
            if (acc >= 85) {
                state.status = 'won';
                if (!progress.cleared.includes(state.comm.id)) {
                    progress.cleared.push(state.comm.id);
                    saveProgress(progress);
                }
                document.getElementById('lj-overlay-title').textContent = 'Commission ' + state.comm.id + ' Woven';
                document.getElementById('lj-overlay-desc').textContent =
                    'Motif accuracy: ' + acc + '%. Brocade approved.';
                document.getElementById('lj-next-btn').classList.toggle('lj-hidden', currentIdx >= COMMISSIONS.length - 1);
                document.getElementById('lj-overlay').classList.remove('lj-hidden');
                renderLevelGrid();
            } else {
                state.status = 'lost';
                document.getElementById('lj-overlay-title').textContent = 'Motif Mismatch (' + acc + '%)';
                document.getElementById('lj-overlay-desc').textContent =
                    'Commission requires at least 85% accuracy. Check your punch card holes and reweave.';
                document.getElementById('lj-next-btn').classList.add('lj-hidden');
                document.getElementById('lj-overlay').classList.remove('lj-hidden');
            }
        }
        updateHud();
    }

    function updateHud() {
        document.getElementById('lj-row').textContent =
            Math.min(state.activeRow + 1, state.size) + ' / ' + state.size;
        document.getElementById('lj-match').textContent = computeAccuracy() + '%';
        document.getElementById('lj-beat').textContent = state.beatFeedback;
    }

    function updateSimulation(dt) {
        if (!state || state.status !== 'playing') return;
        state.shuttlePos += state.shuttleDir * state.comm.speed * dt;
        if (state.shuttlePos >= 1) {
            state.shuttlePos = 1;
            state.shuttleDir = -1;
        } else if (state.shuttlePos <= 0) {
            state.shuttlePos = 0;
            state.shuttleDir = 1;
        }
    }

    function drawGridPanel(x0, y0, sizePx, n, gridData, mode) {
        const cell = sizePx / n;
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 2;
        ctx.fillRect(x0 - 8, y0 - 8, sizePx + 16, sizePx + 16);
        ctx.strokeRect(x0 - 8, y0 - 8, sizePx + 16, sizePx + 16);

        for (let r = 0; r < n; r++) {
            const rowData = gridData[r];
            for (let c = 0; c < n; c++) {
                const cx = x0 + c * cell;
                const cy = y0 + r * cell;
                const val = rowData ? rowData[c] : 0;

                if (mode === 'target') {
                    ctx.fillStyle = val ? '#fbbf24' : '#1e293b';
                    ctx.fillRect(cx + 2, cy + 2, cell - 4, cell - 4);
                } else if (mode === 'card') {
                    ctx.fillStyle = val ? '#38bdf8' : '#111827';
                    ctx.fillRect(cx + 2, cy + 2, cell - 4, cell - 4);
                    if (val) {
                        ctx.fillStyle = '#0f172a';
                        ctx.beginPath();
                        ctx.arc(cx + cell * 0.5, cy + cell * 0.5, cell * 0.18, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    if (r === state.activeRow && state.status === 'playing') {
                        ctx.strokeStyle = '#fbbf24';
                        ctx.lineWidth = 2;
                        ctx.strokeRect(cx + 1, cy + 1, cell - 2, cell - 2);
                    }
                } else {
                    // Woven cloth interlaced warp/weft thread preview
                    ctx.fillStyle = '#0b1220';
                    ctx.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);
                    if (rowData) {
                        // Warp vertical strand
                        ctx.fillStyle = val ? '#fbbf24' : '#334155';
                        ctx.fillRect(cx + cell * 0.22, cy + 1, cell * 0.56, cell - 2);
                        // Weft horizontal strand
                        ctx.fillStyle = val ? 'rgba(56, 189, 248, 0.35)' : '#38bdf8';
                        ctx.fillRect(cx + 1, cy + cell * 0.26, cell - 2, cell * 0.48);
                    }
                }
            }
        }
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        const panelSize = 240;
        const y0 = 96;

        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 13px ui-sans-serif, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Target Brocade Motif', 165, 72);
        ctx.fillText('Binary Punch Card (Click)', 480, 72);
        ctx.fillText('Woven Cloth Preview', 795, 72);

        drawGridPanel(45, y0, panelSize, state.size, state.comm.target, 'target');
        drawGridPanel(360, y0, panelSize, state.size, state.card, 'card');
        drawGridPanel(675, y0, panelSize, state.size, state.woven, 'woven');

        // Shuttle-throw rhythm bar at bottom
        const barX = 160;
        const barY = 420;
        const barW = 640;
        const barH = 26;

        ctx.fillStyle = '#111827';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
        ctx.lineWidth = 2;
        ctx.fillRect(barX, barY, barW, barH);
        ctx.strokeRect(barX, barY, barW, barH);

        // Sweet-spot shed zone
        const sweetX = barX + barW * 0.34;
        const sweetW = barW * 0.32;
        ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.fillRect(sweetX, barY + 2, sweetW, barH - 4);

        // Flying shuttle marker
        const sx = barX + state.shuttlePos * barW;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(sx, barY - 6);
        ctx.lineTo(sx + 10, barY + barH * 0.5);
        ctx.lineTo(sx, barY + barH + 6);
        ctx.lineTo(sx - 10, barY + barH * 0.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#94a3b8';
        ctx.font = '12px ui-sans-serif, sans-serif';
        ctx.fillText('Shuttle Shed Timing Bar — Press Space in Green Zone', CANVAS_W * 0.5, barY + 50);
    }

    function renderLevelGrid() {
        const grid = document.getElementById('lj-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < COMMISSIONS.length; i++) {
            const c = COMMISSIONS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lj-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(c.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="lj-level-num">Commission ' + c.id + '</span>' +
                '<span class="lj-level-name">' + c.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadCommission(idx);
                    document.getElementById('lj-levels-modal').classList.add('lj-hidden');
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

        const x0 = 360;
        const y0 = 96;
        const panelSize = 240;
        if (sx >= x0 && sx <= x0 + panelSize && sy >= y0 && sy <= y0 + panelSize) {
            const cell = panelSize / state.size;
            const c = Math.floor((sx - x0) / cell);
            const r = Math.floor((sy - y0) / cell);
            if (r >= 0 && r < state.size && c >= 0 && c < state.size) {
                state.card[r][c] = state.card[r][c] ? 0 : 1;
            }
        }
    });

    window.addEventListener('keydown', function (ev) {
        if (ev.key === ' ') {
            ev.preventDefault();
            throwShuttle();
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadCommission(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('lj-help-modal').classList.toggle('lj-hidden');
        }
    });

    document.getElementById('lj-shuttle-btn').addEventListener('click', throwShuttle);
    document.getElementById('lj-reset-btn').addEventListener('click', function () { loadCommission(currentIdx); });
    document.getElementById('lj-retry-btn').addEventListener('click', function () { loadCommission(currentIdx); });
    document.getElementById('lj-next-btn').addEventListener('click', function () { loadCommission(currentIdx + 1); });
    document.getElementById('lj-help-btn').addEventListener('click', function () {
        document.getElementById('lj-help-modal').classList.remove('lj-hidden');
    });
    document.getElementById('lj-help-close').addEventListener('click', function () {
        document.getElementById('lj-help-modal').classList.add('lj-hidden');
    });
    document.getElementById('lj-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('lj-levels-modal').classList.remove('lj-hidden');
    });
    document.getElementById('lj-levels-close').addEventListener('click', function () {
        document.getElementById('lj-levels-modal').classList.add('lj-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        render();
        requestAnimationFrame(frame);
    }

    loadCommission(0);
    requestAnimationFrame(frame);
}());
