(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeMultipattSearchLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function normalizePatterns(patterns) {
        const seen = new Set();
        const out = [];
        for (let i = 0; i < patterns.length; i++) {
            const p = String(patterns[i]);
            if (p.length > 0 && !seen.has(p)) {
                seen.add(p);
                out.push(p);
            }
        }
        return out;
    }

    function buildAhoCorasick(patterns) {
        const clean = normalizePatterns(patterns);
        const nodes = [{ id: 0, ch: '', parent: -1, depth: 0, children: new Map(), fail: 0, outputs: [] }];

        for (let i = 0; i < clean.length; i++) {
            const pat = clean[i];
            let cur = 0;
            for (let j = 0; j < pat.length; j++) {
                const ch = pat[j];
                if (!nodes[cur].children.has(ch)) {
                    const id = nodes.length;
                    nodes.push({
                        id: id,
                        ch: ch,
                        parent: cur,
                        depth: nodes[cur].depth + 1,
                        children: new Map(),
                        fail: 0,
                        outputs: []
                    });
                    nodes[cur].children.set(ch, id);
                }
                cur = nodes[cur].children.get(ch);
            }
            nodes[cur].outputs.push(pat);
        }

        const queue = [];
        for (const childId of nodes[0].children.values()) {
            nodes[childId].fail = 0;
            queue.push(childId);
        }

        let head = 0;
        while (head < queue.length) {
            const u = queue[head++];
            for (const entry of nodes[u].children.entries()) {
                const ch = entry[0];
                const v = entry[1];
                let f = nodes[u].fail;
                while (f !== 0 && !nodes[f].children.has(ch)) {
                    f = nodes[f].fail;
                }
                if (nodes[f].children.has(ch)) {
                    f = nodes[f].children.get(ch);
                }
                nodes[v].fail = f;
                if (nodes[f].outputs.length > 0) {
                    nodes[v].outputs = nodes[v].outputs.concat(nodes[f].outputs);
                }
                queue.push(v);
            }
        }

        return { nodes: nodes, patterns: clean };
    }

    function searchAhoCorasick(text, patterns) {
        const ac = buildAhoCorasick(patterns);
        const nodes = ac.nodes;
        const matches = [];
        const steps = [];
        let state = 0;

        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            let failJumps = 0;
            while (state !== 0 && !nodes[state].children.has(ch)) {
                state = nodes[state].fail;
                failJumps++;
            }
            if (nodes[state].children.has(ch)) {
                state = nodes[state].children.get(ch);
            }

            const matchedHere = [];
            const outs = nodes[state].outputs;
            for (let k = 0; k < outs.length; k++) {
                const pat = outs[k];
                const idx = i - pat.length + 1;
                matches.push({ pattern: pat, index: idx });
                matchedHere.push({ pattern: pat, index: idx });
            }

            steps.push({
                pos: i,
                char: ch,
                state: state,
                failJumps: failJumps,
                matched: matchedHere
            });
        }

        matches.sort(compareMatches);
        return { matches: matches, steps: steps, automaton: ac };
    }

    function computePolyHash(str, len, base, mod) {
        let h = 0;
        for (let i = 0; i < len; i++) {
            h = (h * base + str.charCodeAt(i)) % mod;
        }
        return h;
    }

    function searchRabinKarp(text, patterns, opts) {
        const options = opts || {};
        const base = options.base || 257;
        const mod = options.mod || 1000000007;
        const clean = normalizePatterns(patterns);

        const byLen = new Map();
        for (let i = 0; i < clean.length; i++) {
            const p = clean[i];
            if (!byLen.has(p.length)) byLen.set(p.length, []);
            byLen.get(p.length).push(p);
        }

        const matches = [];
        const steps = [];
        let collisions = 0;

        for (const entry of byLen.entries()) {
            const len = entry[0];
            const group = entry[1];
            if (len > text.length) continue;

            const buckets = new Map();
            for (let g = 0; g < group.length; g++) {
                const pat = group[g];
                const h = computePolyHash(pat, len, base, mod);
                if (!buckets.has(h)) buckets.set(h, []);
                buckets.get(h).push(pat);
            }

            let highPow = 1;
            for (let i = 0; i < len - 1; i++) {
                highPow = (highPow * base) % mod;
            }

            let winHash = computePolyHash(text, len, base, mod);
            for (let i = 0; i <= text.length - len; i++) {
                const cand = buckets.get(winHash);
                const matchedHere = [];
                let hadCollision = false;

                if (cand) {
                    const slice = text.slice(i, i + len);
                    for (let c = 0; c < cand.length; c++) {
                        if (cand[c] === slice) {
                            matches.push({ pattern: cand[c], index: i });
                            matchedHere.push(cand[c]);
                        } else {
                            collisions++;
                            hadCollision = true;
                        }
                    }
                }

                steps.push({
                    length: len,
                    pos: i,
                    hash: winHash,
                    matched: matchedHere,
                    collision: hadCollision
                });

                if (i < text.length - len) {
                    const outCode = text.charCodeAt(i);
                    const inCode = text.charCodeAt(i + len);
                    winHash = (winHash - (outCode * highPow) % mod + mod) % mod;
                    winHash = (winHash * base + inCode) % mod;
                }
            }
        }

        matches.sort(compareMatches);
        return { matches: matches, collisions: collisions, steps: steps };
    }

    function compareMatches(a, b) {
        if (a.index !== b.index) return a.index - b.index;
        return a.pattern < b.pattern ? -1 : (a.pattern > b.pattern ? 1 : 0);
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let acResult = null;
    let rkResult = null;
    let stepCursor = 0;
    let playTimer = null;

    function runBenchmark(text, patternsRaw, mod) {
        const patterns = patternsRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        acResult = searchAhoCorasick(text, patterns);
        rkResult = searchRabinKarp(text, patterns, { base: 257, mod: mod });
        stepCursor = 0;
    }

    function renderAcTrie(canvas) {
        if (!acResult) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        const nodes = acResult.automaton.nodes;
        const activeStep = acResult.steps[Math.min(stepCursor, Math.max(0, acResult.steps.length - 1))];
        const activeState = activeStep ? activeStep.state : 0;

        // Layout nodes by depth
        const levels = new Map();
        let maxDepth = 1;
        for (let i = 0; i < nodes.length; i++) {
            const d = nodes[i].depth;
            if (d > maxDepth) maxDepth = d;
            if (!levels.has(d)) levels.set(d, []);
            levels.get(d).push(nodes[i]);
        }

        const pos = new Map();
        for (const entry of levels.entries()) {
            const d = entry[0];
            const list = entry[1];
            const y = 26 + (d / Math.max(1, maxDepth)) * (h - 52);
            for (let i = 0; i < list.length; i++) {
                const x = ((i + 1) / (list.length + 1)) * w;
                pos.set(list[i].id, { x: x, y: y });
            }
        }

        // Trie edges
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.4;
        for (let i = 1; i < nodes.length; i++) {
            const p = pos.get(nodes[i].parent);
            const c = pos.get(nodes[i].id);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(c.x, c.y);
            ctx.stroke();
        }

        // Failure links (dashed amber)
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
        ctx.setLineDash([4, 4]);
        for (let i = 1; i < nodes.length; i++) {
            if (nodes[i].fail === 0) continue;
            const a = pos.get(nodes[i].id);
            const b = pos.get(nodes[i].fail);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        }
        ctx.setLineDash([]);

        // Nodes
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const pt = pos.get(n.id);
            const isActive = n.id === activeState;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, isActive ? 13 : 10, 0, Math.PI * 2);
            ctx.fillStyle = isActive ? '#38bdf8' : (n.outputs.length > 0 ? '#10b981' : '#1e293b');
            ctx.fill();
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            ctx.fillStyle = isActive ? '#060a13' : '#f8fafc';
            ctx.font = 'bold 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(n.id === 0 ? '0' : n.ch, pt.x, pt.y + 3);
        }
    }

    function updateUi() {
        if (!modalEl || !acResult || !rkResult) return;
        const acStep = acResult.steps[Math.min(stepCursor, Math.max(0, acResult.steps.length - 1))];
        const rkStep = rkResult.steps[Math.min(stepCursor, Math.max(0, rkResult.steps.length - 1))];

        modalEl.querySelector('#mps-stat-matches').textContent = String(acResult.matches.length);
        modalEl.querySelector('#mps-stat-jumps').textContent = acStep ? String(acStep.failJumps) : '0';
        modalEl.querySelector('#mps-stat-hash').textContent = rkStep ? String(rkStep.hash) : '0';
        modalEl.querySelector('#mps-stat-col').textContent = String(rkResult.collisions);

        renderAcTrie(modalEl.querySelector('#mps-ac-canvas'));
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'mps-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Aho-Corasick vs Rabin-Karp Multi-Pattern Matcher');

        modalEl.innerHTML = [
            '<div class="mps-panel">',
            '  <div class="mps-header">',
            '    <div>',
            '      <h2 class="mps-title">Aho-Corasick vs. Rabin-Karp Multi-Pattern Matcher</h2>',
            '      <p class="mps-subtitle">Failure-link trie transitions vs. polynomial rolling-hash collision tracking</p>',
            '    </div>',
            '    <button type="button" class="mps-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="mps-controls">',
            '    <label class="mps-control">Text <input id="mps-text" type="text" value="ushers_she_sells_seashells"></label>',
            '    <label class="mps-control">Patterns <input id="mps-pats" type="text" value="he,she,his,hers,shell"></label>',
            '    <label class="mps-control">RK Mod',
            '      <select id="mps-mod">',
            '        <option value="1000000007">1000000007 (Low Collision)</option>',
            '        <option value="101">101 (Demo Collisions)</option>',
            '      </select>',
            '    </label>',
            '    <button type="button" id="mps-step" class="mps-btn">Step</button>',
            '    <button type="button" id="mps-play" class="mps-btn mps-btn-accent">Play</button>',
            '    <button type="button" id="mps-reset" class="mps-btn">Reset</button>',
            '  </div>',
            '  <div class="mps-canvas-wrap">',
            '    <canvas id="mps-ac-canvas" width="840" height="260"></canvas>',
            '  </div>',
            '  <div class="mps-stats">',
            '    <span>Total Matches: <strong id="mps-stat-matches">0</strong></span>',
            '    <span>AC Fail Jumps: <strong id="mps-stat-jumps">0</strong></span>',
            '    <span>RK Window Hash: <strong id="mps-stat-hash">0</strong></span>',
            '    <span>RK Collisions: <strong id="mps-stat-col">0</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const textIn = modalEl.querySelector('#mps-text');
        const patsIn = modalEl.querySelector('#mps-pats');
        const modSel = modalEl.querySelector('#mps-mod');
        const stepBtn = modalEl.querySelector('#mps-step');
        const playBtn = modalEl.querySelector('#mps-play');
        const resetBtn = modalEl.querySelector('#mps-reset');
        const closeBtn = modalEl.querySelector('.mps-close');

        function rebuild() {
            runBenchmark(textIn.value, patsIn.value, parseInt(modSel.value, 10));
            updateUi();
        }

        rebuild();

        textIn.addEventListener('input', rebuild);
        patsIn.addEventListener('input', rebuild);
        modSel.addEventListener('change', rebuild);
        resetBtn.addEventListener('click', rebuild);

        stepBtn.addEventListener('click', function () {
            if (!acResult) return;
            stepCursor = (stepCursor + 1) % Math.max(1, acResult.steps.length);
            updateUi();
        });

        playBtn.addEventListener('click', function () {
            if (playTimer) {
                clearInterval(playTimer);
                playTimer = null;
                playBtn.textContent = 'Play';
            } else {
                playBtn.textContent = 'Pause';
                playTimer = setInterval(function () {
                    if (!acResult) return;
                    stepCursor = (stepCursor + 1) % Math.max(1, acResult.steps.length);
                    updateUi();
                }, 260);
            }
        });

        closeBtn.addEventListener('click', closeModal);
    }

    function closeModal() {
        if (playTimer) {
            clearInterval(playTimer);
            playTimer = null;
        }
        if (modalEl) {
            modalEl.style.display = 'none';
        }
    }

    return {
        buildAhoCorasick: buildAhoCorasick,
        searchAhoCorasick: searchAhoCorasick,
        searchRabinKarp: searchRabinKarp,
        openModal: openModal,
        closeModal: closeModal
    };
}));
