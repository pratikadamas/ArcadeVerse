(function () {
    'use strict';

    const STORAGE_KEY = 'arcadeverse_minecart_switch_v1';
    const CANVAS_W = 960;
    const CANVAS_H = 500;
    const GRAVITY = 280;

    const NETWORKS = [
        {
            id: 1, name: 'Upper Drift', quota: 6, spawnRate: 3.2,
            nodes: [
                { id: 'in', type: 'entry', x: 80, y: 120 },
                { id: 's1', type: 'switch', x: 420, y: 240, branches: ['gold', 'iron'], branch: 0 },
                { id: 'gold', type: 'smelter', x: 860, y: 150, ore: 'gold', label: 'Gold' },
                { id: 'iron', type: 'smelter', x: 860, y: 370, ore: 'iron', label: 'Iron' }
            ],
            rails: [['in', 's1'], ['s1', 'gold'], ['s1', 'iron']]
        },
        {
            id: 2, name: 'Steep Incline', quota: 8, spawnRate: 2.9,
            nodes: [
                { id: 'in', type: 'entry', x: 80, y: 80 },
                { id: 's1', type: 'switch', x: 440, y: 260, branches: ['gold', 'iron'], branch: 0 },
                { id: 'gold', type: 'smelter', x: 860, y: 140, ore: 'gold', label: 'Gold' },
                { id: 'iron', type: 'smelter', x: 860, y: 400, ore: 'iron', label: 'Iron' }
            ],
            rails: [['in', 's1'], ['s1', 'gold'], ['s1', 'iron']]
        },
        {
            id: 3, name: 'Twin Fork', quota: 9, spawnRate: 2.8,
            nodes: [
                { id: 'in', type: 'entry', x: 80, y: 180 },
                { id: 's1', type: 'switch', x: 320, y: 240, branches: ['s2', 'iron'], branch: 0 },
                { id: 's2', type: 'switch', x: 580, y: 180, branches: ['gold', 'iron2'], branch: 0 },
                { id: 'gold', type: 'smelter', x: 860, y: 110, ore: 'gold', label: 'Gold' },
                { id: 'iron2', type: 'smelter', x: 860, y: 260, ore: 'iron', label: 'Iron' },
                { id: 'iron', type: 'smelter', x: 860, y: 410, ore: 'iron', label: 'Iron' }
            ],
            rails: [['in', 's1'], ['s1', 's2'], ['s1', 'iron'], ['s2', 'gold'], ['s2', 'iron2']]
        },
        {
            id: 4, name: 'Switchback Gorge', quota: 10, spawnRate: 2.7,
            nodes: [
                { id: 'in', type: 'entry', x: 80, y: 90 },
                { id: 's1', type: 'switch', x: 360, y: 210, branches: ['gold', 's2'], branch: 0 },
                { id: 's2', type: 'switch', x: 610, y: 320, branches: ['gold2', 'iron'], branch: 0 },
                { id: 'gold', type: 'smelter', x: 860, y: 120, ore: 'gold', label: 'Gold' },
                { id: 'gold2', type: 'smelter', x: 860, y: 260, ore: 'gold', label: 'Gold' },
                { id: 'iron', type: 'smelter', x: 860, y: 420, ore: 'iron', label: 'Iron' }
            ],
            rails: [['in', 's1'], ['s1', 'gold'], ['s1', 's2'], ['s2', 'gold2'], ['s2', 'iron']]
        },
        { id: 5, name: 'Deep Seam', quota: 10, spawnRate: 2.5 },
        { id: 6, name: 'Granite Chute', quota: 11, spawnRate: 2.5 },
        { id: 7, name: 'Dual Portal', quota: 12, spawnRate: 2.4 },
        { id: 8, name: 'Brake Fade Run', quota: 12, spawnRate: 2.3 },
        { id: 9, name: 'Ironworks Spur', quota: 13, spawnRate: 2.2 },
        { id: 10, name: 'Gold Vein Drop', quota: 14, spawnRate: 2.1 },
        { id: 11, name: 'Abyssal Grade', quota: 15, spawnRate: 2.0 },
        { id: 12, name: 'Grand Foundry', quota: 16, spawnRate: 1.9 }
    ].map(function (net, idx) {
        if (net.nodes) return net;
        const steep = 70 + (idx % 4) * 15;
        return {
            id: net.id,
            name: net.name,
            quota: net.quota,
            spawnRate: net.spawnRate,
            nodes: [
                { id: 'in', type: 'entry', x: 80, y: steep },
                { id: 's1', type: 'switch', x: 330, y: 220, branches: ['s2', 's3'], branch: 0 },
                { id: 's2', type: 'switch', x: 600, y: 150, branches: ['gold', 'iron'], branch: 0 },
                { id: 's3', type: 'switch', x: 600, y: 340, branches: ['gold2', 'iron2'], branch: 1 },
                { id: 'gold', type: 'smelter', x: 860, y: 95, ore: 'gold', label: 'Gold' },
                { id: 'iron', type: 'smelter', x: 860, y: 215, ore: 'iron', label: 'Iron' },
                { id: 'gold2', type: 'smelter', x: 860, y: 325, ore: 'gold', label: 'Gold' },
                { id: 'iron2', type: 'smelter', x: 860, y: 435, ore: 'iron', label: 'Iron' }
            ],
            rails: [['in', 's1'], ['s1', 's2'], ['s1', 's3'], ['s2', 'gold'], ['s2', 'iron'], ['s3', 'gold2'], ['s3', 'iron2']]
        };
    });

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

    const canvas = document.getElementById('ms-canvas');
    const ctx = canvas.getContext('2d');

    let progress = loadProgress();
    let currentIdx = 0;
    let state = null;
    let lastTime = 0;
    let braking = false;

    function createShaftState(net) {
        const nodes = net.nodes.map(function (n) {
            return Object.assign({}, n, { branches: n.branches ? n.branches.slice() : null });
        });
        const nodeMap = {};
        nodes.forEach(function (n) { nodeMap[n.id] = n; });

        return {
            net: net,
            nodes: nodes,
            nodeMap: nodeMap,
            rails: net.rails,
            carts: [],
            delivered: 0,
            spawnTimer: 0.6,
            brakeHeat: 25,
            nextCartId: 1,
            status: 'playing'
        };
    }

    function loadShaft(idx) {
        currentIdx = Math.max(0, Math.min(NETWORKS.length - 1, idx));
        state = createShaftState(NETWORKS[currentIdx]);
        braking = false;

        document.getElementById('ms-stage-title').textContent =
            'Shaft ' + state.net.id + ': ' + state.net.name;
        document.getElementById('ms-overlay').classList.add('ms-hidden');
        updateHud();
        renderLevelGrid();
    }

    function spawnCart() {
        const entry = state.nodeMap.in;
        const firstRail = state.rails.find(function (r) { return r[0] === entry.id; });
        if (!firstRail) return;
        const ore = (state.nextCartId % 2 === 0) ? 'iron' : 'gold';
        state.carts.push({
            id: state.nextCartId++,
            fromId: entry.id,
            toId: firstRail[1],
            prog: 0,
            speed: 85,
            ore: ore
        });
    }

    function toggleSwitch(node) {
        if (!node || node.type !== 'switch' || state.status !== 'playing') return;
        node.branch = (node.branch + 1) % node.branches.length;
    }

    function updateSimulation(dt) {
        if (!state || state.status !== 'playing') return;

        // Brake-shoe thermal fade
        if (braking) {
            state.brakeHeat = Math.min(100, state.brakeHeat + 28 * dt);
        } else {
            state.brakeHeat = Math.max(20, state.brakeHeat - 18 * dt);
        }
        const brakePower = state.brakeHeat > 75 ? 0.35 : 1.0;

        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0 && (state.delivered + state.carts.length) < state.net.quota) {
            state.spawnTimer = state.net.spawnRate;
            spawnCart();
        }

        const remaining = [];
        for (let i = 0; i < state.carts.length; i++) {
            const c = state.carts[i];
            const a = state.nodeMap[c.fromId];
            const b = state.nodeMap[c.toId];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.max(1, Math.hypot(dx, dy));

            // Slope-grade gravitational acceleration
            const accelG = GRAVITY * (dy / len);
            const decelB = braking ? 195 * brakePower : 0;
            c.speed = Math.max(35, Math.min(280, c.speed + (accelG - decelB - c.speed * 0.15) * dt));
            c.prog += (c.speed * dt) / len;

            if (c.prog >= 1.0) {
                if (b.type === 'smelter') {
                    if (b.ore === c.ore) {
                        state.delivered++;
                        if (state.delivered >= state.net.quota) {
                            state.status = 'won';
                            onWin();
                            return;
                        }
                    } else {
                        state.status = 'lost';
                        onLose('Delivered ' + c.ore + ' ore to ' + b.label + ' smelter!');
                        return;
                    }
                    continue;
                } else if (b.type === 'switch') {
                    c.fromId = b.id;
                    c.toId = b.branches[b.branch % b.branches.length];
                    c.prog = 0;
                }
            }
            remaining.push(c);
        }
        state.carts = remaining;

        // Multi-cart collision check
        for (let i = 0; i < state.carts.length; i++) {
            const c1 = state.carts[i];
            const p1 = getCartPos(c1);
            for (let j = i + 1; j < state.carts.length; j++) {
                const c2 = state.carts[j];
                const p2 = getCartPos(c2);
                if (Math.hypot(p1.x - p2.x, p1.y - p2.y) < 18) {
                    state.status = 'lost';
                    onLose('Ore carts collided on the rail!');
                    return;
                }
            }
        }
    }

    function getCartPos(c) {
        const a = state.nodeMap[c.fromId];
        const b = state.nodeMap[c.toId];
        return { x: a.x + (b.x - a.x) * c.prog, y: a.y + (b.y - a.y) * c.prog };
    }

    function onWin() {
        if (!progress.cleared.includes(state.net.id)) {
            progress.cleared.push(state.net.id);
            saveProgress(progress);
        }
        document.getElementById('ms-overlay-title').textContent = 'Shaft ' + state.net.id + ' Cleared';
        document.getElementById('ms-overlay-desc').textContent =
            'All ' + state.net.quota + ' ore carts delivered safely.';
        document.getElementById('ms-next-btn').classList.toggle('ms-hidden', currentIdx >= NETWORKS.length - 1);
        document.getElementById('ms-overlay').classList.remove('ms-hidden');
        renderLevelGrid();
    }

    function onLose(reason) {
        document.getElementById('ms-overlay-title').textContent = 'Derailment / Mismatch';
        document.getElementById('ms-overlay-desc').textContent = reason;
        document.getElementById('ms-next-btn').classList.add('ms-hidden');
        document.getElementById('ms-overlay').classList.remove('ms-hidden');
    }

    function updateHud() {
        document.getElementById('ms-delivered').textContent = state.delivered + ' / ' + state.net.quota;
        document.getElementById('ms-heat').textContent = Math.round(state.brakeHeat) + '%';
        document.getElementById('ms-brake-btn').classList.toggle('active', braking);
    }

    function render() {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // Rails
        for (let i = 0; i < state.rails.length; i++) {
            const a = state.nodeMap[state.rails[i][0]];
            const b = state.nodeMap[state.rails[i][1]];
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        }

        // Nodes
        let swIdx = 0;
        for (let i = 0; i < state.nodes.length; i++) {
            const n = state.nodes[i];
            if (n.type === 'switch') {
                swIdx++;
                const activeTo = state.nodeMap[n.branches[n.branch % n.branches.length]];
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.moveTo(n.x, n.y);
                const ang = Math.atan2(activeTo.y - n.y, activeTo.x - n.x);
                ctx.lineTo(n.x + Math.cos(ang) * 34, n.y + Math.sin(ang) * 34);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(n.x, n.y, 16, 0, Math.PI * 2);
                ctx.fillStyle = '#0f172a';
                ctx.fill();
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 2.4;
                ctx.stroke();

                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 11px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(String(swIdx), n.x, n.y + 4);
            } else if (n.type === 'smelter') {
                ctx.fillStyle = n.ore === 'gold' ? '#78350f' : '#1e293b';
                ctx.strokeStyle = n.ore === 'gold' ? '#fbbf24' : '#94a3b8';
                ctx.lineWidth = 2.4;
                ctx.fillRect(n.x - 36, n.y - 20, 72, 40);
                ctx.strokeRect(n.x - 36, n.y - 20, 72, 40);
                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 12px ui-sans-serif, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(n.label, n.x, n.y + 4);
            }
        }

        // Carts
        for (let i = 0; i < state.carts.length; i++) {
            const c = state.carts[i];
            const pt = getCartPos(c);
            ctx.fillStyle = c.ore === 'gold' ? '#fbbf24' : '#94a3b8';
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 1.6;
            ctx.fillRect(pt.x - 11, pt.y - 8, 22, 16);
            ctx.strokeRect(pt.x - 11, pt.y - 8, 22, 16);
        }
    }

    function renderLevelGrid() {
        const grid = document.getElementById('ms-levels-grid');
        grid.innerHTML = '';
        for (let i = 0; i < NETWORKS.length; i++) {
            const net = NETWORKS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ms-level-tile';
            if (i === currentIdx) btn.classList.add('current');
            if (progress.cleared.includes(net.id)) btn.classList.add('cleared');
            btn.innerHTML =
                '<span class="ms-level-num">Shaft ' + net.id + '</span>' +
                '<span class="ms-level-name">' + net.name + '</span>';
            btn.addEventListener('click', (function (idx) {
                return function () {
                    loadShaft(idx);
                    document.getElementById('ms-levels-modal').classList.add('ms-hidden');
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
        for (let i = 0; i < state.nodes.length; i++) {
            const n = state.nodes[i];
            if (n.type === 'switch' && Math.hypot(sx - n.x, sy - n.y) <= 28) {
                toggleSwitch(n);
                break;
            }
        }
    });

    const brakeBtn = document.getElementById('ms-brake-btn');
    brakeBtn.addEventListener('mousedown', function () { braking = true; });
    brakeBtn.addEventListener('mouseup', function () { braking = false; });
    brakeBtn.addEventListener('mouseleave', function () { braking = false; });

    window.addEventListener('keydown', function (ev) {
        if (ev.key >= '1' && ev.key <= '4') {
            const idx = parseInt(ev.key, 10) - 1;
            const switches = state.nodes.filter(function (n) { return n.type === 'switch'; });
            if (switches[idx]) toggleSwitch(switches[idx]);
        } else if (ev.key === ' ') {
            ev.preventDefault();
            braking = true;
        } else if (ev.key === 'r' || ev.key === 'R') {
            loadShaft(currentIdx);
        } else if (ev.key === 'h' || ev.key === 'H') {
            document.getElementById('ms-help-modal').classList.toggle('ms-hidden');
        }
    });
    window.addEventListener('keyup', function (ev) {
        if (ev.key === ' ') braking = false;
    });

    document.getElementById('ms-reset-btn').addEventListener('click', function () { loadShaft(currentIdx); });
    document.getElementById('ms-retry-btn').addEventListener('click', function () { loadShaft(currentIdx); });
    document.getElementById('ms-next-btn').addEventListener('click', function () { loadShaft(currentIdx + 1); });
    document.getElementById('ms-help-btn').addEventListener('click', function () {
        document.getElementById('ms-help-modal').classList.remove('ms-hidden');
    });
    document.getElementById('ms-help-close').addEventListener('click', function () {
        document.getElementById('ms-help-modal').classList.add('ms-hidden');
    });
    document.getElementById('ms-levels-btn').addEventListener('click', function () {
        renderLevelGrid();
        document.getElementById('ms-levels-modal').classList.remove('ms-hidden');
    });
    document.getElementById('ms-levels-close').addEventListener('click', function () {
        document.getElementById('ms-levels-modal').classList.add('ms-hidden');
    });

    function frame(now) {
        const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        updateSimulation(dt);
        updateHud();
        render();
        requestAnimationFrame(frame);
    }

    loadShaft(0);
    requestAnimationFrame(frame);
}());
