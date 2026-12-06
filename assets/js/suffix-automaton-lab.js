(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeSuffixAutomatonLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function createSuffixAutomaton(initialText) {
        const sam = {
            states: [{ id: 0, len: 0, link: -1, next: {}, endposCount: 0, isClone: false }],
            last: 0,
            text: ''
        };
        if (initialText) {
            for (let i = 0; i < initialText.length; i++) {
                extendSam(sam, initialText[i]);
            }
        }
        return sam;
    }

    function extendSam(sam, ch) {
        const states = sam.states;
        const cur = states.length;
        states.push({
            id: cur,
            len: states[sam.last].len + 1,
            link: 0,
            next: {},
            endposCount: 1,
            isClone: false
        });

        let p = sam.last;
        while (p !== -1 && states[p].next[ch] === undefined) {
            states[p].next[ch] = cur;
            p = states[p].link;
        }

        if (p === -1) {
            states[cur].link = 0;
        } else {
            const q = states[p].next[ch];
            if (states[p].len + 1 === states[q].len) {
                states[cur].link = q;
            } else {
                const clone = states.length;
                states.push({
                    id: clone,
                    len: states[p].len + 1,
                    link: states[q].link,
                    next: Object.assign({}, states[q].next),
                    endposCount: 0,
                    isClone: true
                });
                while (p !== -1 && states[p].next[ch] === q) {
                    states[p].next[ch] = clone;
                    p = states[p].link;
                }
                states[q].link = clone;
                states[cur].link = clone;
            }
        }

        sam.last = cur;
        sam.text += ch;
        return cur;
    }

    function computeEndposCounts(sam) {
        const counts = sam.states.map(function (s) { return s.isClone ? 0 : 1; });
        counts[0] = 0;
        const order = sam.states.map(function (_, i) { return i; });
        order.sort(function (a, b) { return sam.states[b].len - sam.states[a].len; });

        for (let i = 0; i < order.length; i++) {
            const v = order[i];
            const link = sam.states[v].link;
            if (link >= 0) {
                counts[link] += counts[v];
            }
        }
        return counts;
    }

    function countDistinctSubstrings(sam) {
        let total = 0;
        for (let v = 1; v < sam.states.length; v++) {
            const link = sam.states[v].link;
            total += sam.states[v].len - sam.states[link].len;
        }
        return total;
    }

    function containsSubstring(sam, query) {
        let cur = 0;
        for (let i = 0; i < query.length; i++) {
            const nxt = sam.states[cur].next[query[i]];
            if (nxt === undefined) return false;
            cur = nxt;
        }
        return true;
    }

    // --- Interactive Modal & State-Graph Visualizer ---
    let modalEl = null;
    let sam = null;
    let fullText = 'abcbc';
    let charIdx = 0;
    let hoveredState = -1;
    let showLinks = true;
    let playTimer = null;
    let nodePositions = [];

    function layoutStates(w, h) {
        const states = sam.states;
        const byLen = new Map();
        let maxLen = 1;
        for (let i = 0; i < states.length; i++) {
            const l = states[i].len;
            if (l > maxLen) maxLen = l;
            if (!byLen.has(l)) byLen.set(l, []);
            byLen.get(l).push(states[i]);
        }

        nodePositions = new Array(states.length);
        for (const entry of byLen.entries()) {
            const l = entry[0];
            const list = entry[1];
            const x = 52 + (l / Math.max(1, maxLen)) * (w - 104);
            for (let i = 0; i < list.length; i++) {
                const y = ((i + 1) / (list.length + 1)) * h;
                nodePositions[list[i].id] = { x: x, y: y };
            }
        }
    }

    function renderSamGraph(canvas) {
        if (!sam) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        layoutStates(w, h);
        const states = sam.states;
        const endpos = computeEndposCounts(sam);

        // Draw DFA transition edges
        for (let u = 0; u < states.length; u++) {
            const p = nodePositions[u];
            const entries = Object.entries(states[u].next);
            for (let e = 0; e < entries.length; e++) {
                const ch = entries[e][0];
                const v = entries[e][1];
                const q = nodePositions[v];
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(q.x, q.y);
                ctx.stroke();

                ctx.fillStyle = '#94a3b8';
                ctx.font = '10px ui-monospace, monospace';
                ctx.fillText(ch, (p.x + q.x) * 0.5, (p.y + q.y) * 0.5 - 4);
            }
        }

        // Draw suffix-link tree overlay (dashed amber)
        if (showLinks) {
            ctx.setLineDash([4, 4]);
            for (let v = 1; v < states.length; v++) {
                const link = states[v].link;
                if (link < 0) continue;
                const p = nodePositions[v];
                const q = nodePositions[link];
                const isHover = v === hoveredState;
                ctx.strokeStyle = isHover ? '#fbbf24' : 'rgba(245, 158, 11, 0.35)';
                ctx.lineWidth = isHover ? 2.6 : 1.2;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(q.x, q.y);
                ctx.stroke();
            }
            ctx.setLineDash([]);
        }

        // Draw states
        const hoverLink = hoveredState >= 0 ? states[hoveredState].link : -1;
        for (let v = 0; v < states.length; v++) {
            const pt = nodePositions[v];
            const isHover = v === hoveredState;
            const isParent = v === hoverLink;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, isHover ? 16 : 13, 0, Math.PI * 2);
            ctx.fillStyle = isHover ? '#38bdf8' : (isParent ? '#f59e0b' : (states[v].isClone ? '#7c3aed' : '#1e293b'));
            ctx.fill();
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = isHover || isParent ? 2.2 : 1.2;
            ctx.stroke();

            ctx.fillStyle = isHover || isParent ? '#060a13' : '#f8fafc';
            ctx.font = 'bold 11px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(String(v), pt.x, pt.y + 4);
        }

        if (modalEl) {
            modalEl.querySelector('#sam-stat-states').textContent = String(states.length);
            modalEl.querySelector('#sam-stat-distinct').textContent = String(countDistinctSubstrings(sam));
            if (hoveredState >= 0) {
                const s = states[hoveredState];
                const minLen = s.link >= 0 ? states[s.link].len + 1 : 0;
                modalEl.querySelector('#sam-stat-hover').textContent =
                    'q' + s.id + ' len:[' + minLen + '..' + s.len + '] endpos:' + endpos[s.id];
            } else {
                modalEl.querySelector('#sam-stat-hover').textContent = 'Hover a state';
            }
        }
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'sam-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Suffix Automaton State-Graph Lab');

        modalEl.innerHTML = [
            '<div class="sam-panel">',
            '  <div class="sam-header">',
            '    <div>',
            '      <h2 class="sam-title">Suffix Automaton (SAM) &amp; Distinct-Substring Lab</h2>',
            '      <p class="sam-subtitle">Online O(N) state cloning, suffix-link tree &amp; endpos counts</p>',
            '    </div>',
            '    <button type="button" class="sam-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="sam-controls">',
            '    <label class="sam-control">String <input id="sam-input" type="text" value="abcbc" maxlength="14"></label>',
            '    <button type="button" id="sam-step" class="sam-btn">Step Char</button>',
            '    <button type="button" id="sam-play" class="sam-btn sam-btn-accent">Play</button>',
            '    <button type="button" id="sam-reset" class="sam-btn">Reset</button>',
            '    <label class="sam-toggle"><input id="sam-links" type="checkbox" checked> Suffix Links</label>',
            '  </div>',
            '  <div class="sam-canvas-wrap">',
            '    <canvas id="sam-canvas" width="840" height="300"></canvas>',
            '  </div>',
            '  <div class="sam-stats">',
            '    <span>States: <strong id="sam-stat-states">1</strong></span>',
            '    <span>Distinct Substrings: <strong id="sam-stat-distinct">0</strong></span>',
            '    <span>Inspector: <strong id="sam-stat-hover">Hover a state</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#sam-canvas');
        const input = modalEl.querySelector('#sam-input');
        const stepBtn = modalEl.querySelector('#sam-step');
        const playBtn = modalEl.querySelector('#sam-play');
        const resetBtn = modalEl.querySelector('#sam-reset');
        const linksChk = modalEl.querySelector('#sam-links');

        function resetSam() {
            fullText = input.value || 'abcbc';
            sam = createSuffixAutomaton('');
            charIdx = 0;
            hoveredState = -1;
            renderSamGraph(canvas);
        }

        function stepChar() {
            if (charIdx < fullText.length) {
                extendSam(sam, fullText[charIdx++]);
                renderSamGraph(canvas);
            }
        }

        resetSam();

        input.addEventListener('input', resetSam);
        resetBtn.addEventListener('click', resetSam);
        stepBtn.addEventListener('click', stepChar);
        linksChk.addEventListener('change', function () {
            showLinks = linksChk.checked;
            renderSamGraph(canvas);
        });

        playBtn.addEventListener('click', function () {
            if (playTimer) {
                clearInterval(playTimer);
                playTimer = null;
                playBtn.textContent = 'Play';
            } else {
                playBtn.textContent = 'Pause';
                playTimer = setInterval(function () {
                    if (charIdx >= fullText.length) {
                        clearInterval(playTimer);
                        playTimer = null;
                        playBtn.textContent = 'Play';
                    } else {
                        stepChar();
                    }
                }, 420);
            }
        });

        canvas.addEventListener('mousemove', function (ev) {
            const rect = canvas.getBoundingClientRect();
            const sx = (ev.clientX - rect.left) * (canvas.width / rect.width);
            const sy = (ev.clientY - rect.top) * (canvas.height / rect.height);
            let found = -1;
            for (let i = 0; i < nodePositions.length; i++) {
                const pt = nodePositions[i];
                if (pt && Math.hypot(sx - pt.x, sy - pt.y) <= 18) {
                    found = i;
                    break;
                }
            }
            if (found !== hoveredState) {
                hoveredState = found;
                renderSamGraph(canvas);
            }
        });

        modalEl.querySelector('.sam-close').addEventListener('click', closeModal);
    }

    function closeModal() {
        if (playTimer) {
            clearInterval(playTimer);
            playTimer = null;
        }
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        createSuffixAutomaton: createSuffixAutomaton,
        extendSam: extendSam,
        computeEndposCounts: computeEndposCounts,
        countDistinctSubstrings: countDistinctSubstrings,
        containsSubstring: containsSubstring,
        openModal: openModal,
        closeModal: closeModal
    };
}));
