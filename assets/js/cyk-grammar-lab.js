(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeCykGrammarLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function isNonTerminal(sym, rules) {
        return Object.prototype.hasOwnProperty.call(rules, sym);
    }

    function isCnfGrammar(rules) {
        const keys = Object.keys(rules);
        for (let i = 0; i < keys.length; i++) {
            const prods = rules[keys[i]];
            for (let j = 0; j < prods.length; j++) {
                const rhs = prods[j];
                if (rhs.length === 1) {
                    if (isNonTerminal(rhs[0], rules)) return false;
                } else if (rhs.length === 2) {
                    if (!isNonTerminal(rhs[0], rules) || !isNonTerminal(rhs[1], rules)) return false;
                } else {
                    return false;
                }
            }
        }
        return true;
    }

    function convertCfgToCnf(startSymbol, rawRules) {
        const cnf = {};
        const keys = Object.keys(rawRules);
        for (let i = 0; i < keys.length; i++) {
            cnf[keys[i]] = [];
        }

        // 1. Eliminate unit productions A -> B via BFS closure
        for (let i = 0; i < keys.length; i++) {
            const A = keys[i];
            const visited = new Set([A]);
            const queue = [A];
            while (queue.length > 0) {
                const cur = queue.shift();
                const prods = rawRules[cur] || [];
                for (let p = 0; p < prods.length; p++) {
                    const rhs = prods[p];
                    if (rhs.length === 1 && isNonTerminal(rhs[0], rawRules)) {
                        if (!visited.has(rhs[0])) {
                            visited.add(rhs[0]);
                            queue.push(rhs[0]);
                        }
                    } else {
                        cnf[A].push(rhs.slice());
                    }
                }
            }
        }

        // 2. Replace terminals in mixed/long productions and binarize
        let termCounter = 1;
        let binCounter = 1;
        const termMap = new Map();

        function getTermNonTerminal(t) {
            if (termMap.has(t)) return termMap.get(t);
            const nt = 'T_' + (termCounter++);
            termMap.set(t, nt);
            cnf[nt] = [[t]];
            return nt;
        }

        const origKeys = Object.keys(cnf);
        for (let i = 0; i < origKeys.length; i++) {
            const A = origKeys[i];
            const updated = [];
            const prods = cnf[A];
            for (let p = 0; p < prods.length; p++) {
                let rhs = prods[p].slice();
                if (rhs.length >= 2) {
                    for (let k = 0; k < rhs.length; k++) {
                        if (!isNonTerminal(rhs[k], cnf)) {
                            rhs[k] = getTermNonTerminal(rhs[k]);
                        }
                    }
                }
                while (rhs.length > 2) {
                    const first = rhs.shift();
                    const restNt = 'X_' + (binCounter++);
                    cnf[restNt] = [rhs.slice()];
                    rhs = [first, restNt];
                }
                updated.push(rhs);
            }
            cnf[A] = updated;
        }

        return { startSymbol: startSymbol, rules: cnf };
    }

    function runCyk(tokens, startSymbol, rules) {
        const n = tokens.length;
        const table = Array.from({ length: n + 1 }, function () {
            return Array.from({ length: n }, function () { return new Map(); });
        });
        const steps = [];
        const nonTerminals = Object.keys(rules);

        if (n === 0) {
            return { tokens: tokens, startSymbol: startSymbol, table: table, steps: steps, accepted: false };
        }

        // Base case: length 1
        for (let i = 0; i < n; i++) {
            const tok = tokens[i];
            for (let r = 0; r < nonTerminals.length; r++) {
                const lhs = nonTerminals[r];
                const prods = rules[lhs];
                for (let p = 0; p < prods.length; p++) {
                    if (prods[p].length === 1 && prods[p][0] === tok) {
                        if (!table[1][i].has(lhs)) table[1][i].set(lhs, []);
                        table[1][i].get(lhs).push({ terminal: tok });
                        steps.push({ len: 1, i: i, j: i, splitK: i, lhs: lhs, leftSym: tok, rightSym: null });
                    }
                }
            }
        }

        // Bottom-up DP: length 2..n
        for (let len = 2; len <= n; len++) {
            for (let i = 0; i <= n - len; i++) {
                const j = i + len - 1;
                for (let split = 1; split < len; split++) {
                    const leftCell = table[split][i];
                    const rightCell = table[len - split][i + split];
                    if (leftCell.size === 0 || rightCell.size === 0) continue;

                    for (let r = 0; r < nonTerminals.length; r++) {
                        const lhs = nonTerminals[r];
                        const prods = rules[lhs];
                        for (let p = 0; p < prods.length; p++) {
                            const rhs = prods[p];
                            if (rhs.length !== 2) continue;
                            const B = rhs[0];
                            const C = rhs[1];
                            if (leftCell.has(B) && rightCell.has(C)) {
                                if (!table[len][i].has(lhs)) table[len][i].set(lhs, []);
                                table[len][i].get(lhs).push({
                                    leftSym: B,
                                    rightSym: C,
                                    leftLen: split,
                                    leftIdx: i,
                                    rightLen: len - split,
                                    rightIdx: i + split
                                });
                                steps.push({
                                    len: len,
                                    i: i,
                                    j: j,
                                    splitK: i + split - 1,
                                    lhs: lhs,
                                    leftSym: B,
                                    rightSym: C
                                });
                            }
                        }
                    }
                }
            }
        }

        const accepted = table[n][0].has(startSymbol);
        return {
            tokens: tokens,
            startSymbol: startSymbol,
            table: table,
            steps: steps,
            accepted: accepted
        };
    }

    function reconstructParseTrees(cykResult, len, i, symbol, maxTrees) {
        const limit = maxTrees || 10;
        const cell = cykResult.table[len] && cykResult.table[len][i];
        if (!cell || !cell.has(symbol)) return [];

        const entries = cell.get(symbol);
        const trees = [];

        for (let e = 0; e < entries.length && trees.length < limit; e++) {
            const bp = entries[e];
            if (bp.terminal !== undefined) {
                trees.push({ symbol: symbol, terminal: bp.terminal });
            } else {
                const leftTrees = reconstructParseTrees(cykResult, bp.leftLen, bp.leftIdx, bp.leftSym, limit);
                const rightTrees = reconstructParseTrees(cykResult, bp.rightLen, bp.rightIdx, bp.rightSym, limit);
                for (let lt = 0; lt < leftTrees.length && trees.length < limit; lt++) {
                    for (let rt = 0; rt < rightTrees.length && trees.length < limit; rt++) {
                        trees.push({
                            symbol: symbol,
                            left: leftTrees[lt],
                            right: rightTrees[rt]
                        });
                    }
                }
            }
        }
        return trees;
    }

    function getLeafYield(tree) {
        if (!tree) return [];
        if (tree.terminal !== undefined) return [tree.terminal];
        return getLeafYield(tree.left).concat(getLeafYield(tree.right));
    }

    const PRESETS = {
        arithmetic: {
            label: 'Ambiguous Arithmetic',
            defaultInput: 'a + a * a',
            start: 'E',
            rules: {
                E: [['E', 'PLUS_E'], ['E', 'MUL_E'], ['a']],
                PLUS_E: [['PLUS', 'E']],
                MUL_E: [['MUL', 'E']],
                PLUS: [['+']],
                MUL: [['*']]
            }
        },
        parens: {
            label: 'Balanced Parens',
            defaultInput: '( ( ) ) ( )',
            start: 'S',
            rules: {
                S: [['S', 'S'], ['L', 'SR'], ['L', 'R']],
                SR: [['S', 'R']],
                L: [['(']],
                R: [[')']]
            }
        },
        english: {
            label: 'English NP/VP (PP-Attachment)',
            defaultInput: 'she saw a man with a scope',
            start: 'S',
            rules: {
                S: [['NP', 'VP']],
                VP: [['V', 'NP'], ['VP', 'PP']],
                NP: [['Det', 'N'], ['NP', 'PP'], ['she']],
                PP: [['P', 'NP']],
                Det: [['a']],
                N: [['man'], ['scope']],
                V: [['saw']],
                P: [['with']]
            }
        }
    };

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let cykRes = null;
    let currentTrees = [];
    let activeTreeIdx = 0;
    let stepCursor = 0;
    let playTimer = null;

    function drawParseTree(canvas, tree) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        if (!tree) {
            ctx.fillStyle = '#94a3b8';
            ctx.font = '13px ui-sans-serif, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('No parse tree for current selection', w * 0.5, h * 0.5);
            return;
        }

        function countLeaves(node) {
            if (!node) return 0;
            if (node.terminal !== undefined) return 1;
            return countLeaves(node.left) + countLeaves(node.right);
        }

        function treeDepth(node) {
            if (!node) return 0;
            if (node.terminal !== undefined) return 1;
            return 1 + Math.max(treeDepth(node.left), treeDepth(node.right));
        }

        const maxD = Math.max(1, treeDepth(tree));
        let leafCursor = 0;
        const totalLeaves = Math.max(1, countLeaves(tree));

        function layout(node, depth) {
            if (node.terminal !== undefined) {
                const x = 36 + (leafCursor / Math.max(1, totalLeaves - 1)) * (w - 72);
                leafCursor++;
                const y = 26 + (depth / maxD) * (h - 56);
                return { node: node, x: x, y: y, children: [] };
            }
            const l = layout(node.left, depth + 1);
            const r = layout(node.right, depth + 1);
            const y = 26 + (depth / maxD) * (h - 56);
            return { node: node, x: (l.x + r.x) * 0.5, y: y, children: [l, r] };
        }

        const rootLay = layout(tree, 0);

        function drawEdges(lay) {
            for (let i = 0; i < lay.children.length; i++) {
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(lay.x, lay.y);
                ctx.lineTo(lay.children[i].x, lay.children[i].y);
                ctx.stroke();
                drawEdges(lay.children[i]);
            }
        }

        function drawNodes(lay) {
            const isLeaf = lay.node.terminal !== undefined;
            ctx.beginPath();
            ctx.arc(lay.x, lay.y, isLeaf ? 14 : 13, 0, Math.PI * 2);
            ctx.fillStyle = isLeaf ? '#065f46' : '#1e293b';
            ctx.fill();
            ctx.strokeStyle = isLeaf ? '#34d399' : '#38bdf8';
            ctx.lineWidth = 1.6;
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(isLeaf ? lay.node.terminal : lay.node.symbol, lay.x, lay.y + 3);
            for (let i = 0; i < lay.children.length; i++) drawNodes(lay.children[i]);
        }

        drawEdges(rootLay);
        drawNodes(rootLay);
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'cyk-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'CYK Grammar & Parse-Tree Lab');

        modalEl.innerHTML = [
            '<div class="cyk-panel">',
            '  <div class="cyk-header">',
            '    <div>',
            '      <h2 class="cyk-title">CYK Context-Free Grammar &amp; CNF Parse-Tree Lab</h2>',
            '      <p class="cyk-subtitle">O(n^3 |G|) bottom-up triangular DP chart &amp; ambiguous parse-tree forest</p>',
            '    </div>',
            '    <button type="button" class="cyk-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="cyk-controls">',
            '    <label class="cyk-control">Grammar',
            '      <select id="cyk-preset">',
            '        <option value="arithmetic">Ambiguous Arithmetic</option>',
            '        <option value="parens">Balanced Parens</option>',
            '        <option value="english">English NP/VP (PP-Attachment)</option>',
            '      </select>',
            '    </label>',
            '    <label class="cyk-control">Tokens <input id="cyk-tokens" type="text" value="a + a * a"></label>',
            '    <button type="button" id="cyk-step" class="cyk-btn">Step</button>',
            '    <button type="button" id="cyk-play" class="cyk-btn cyk-btn-accent">Animate</button>',
            '    <button type="button" id="cyk-tree-next" class="cyk-btn">Next Tree</button>',
            '  </div>',
            '  <div class="cyk-body">',
            '    <div id="cyk-chart" class="cyk-chart"></div>',
            '    <canvas id="cyk-tree-canvas" width="420" height="270"></canvas>',
            '  </div>',
            '  <div class="cyk-stats">',
            '    <span>Accepted: <strong id="cyk-stat-acc">Yes</strong></span>',
            '    <span>Parse Trees: <strong id="cyk-stat-trees">0</strong></span>',
            '    <span>Active Step: <strong id="cyk-stat-step">-</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const presetSel = modalEl.querySelector('#cyk-preset');
        const tokIn = modalEl.querySelector('#cyk-tokens');
        const chartEl = modalEl.querySelector('#cyk-chart');
        const treeCanvas = modalEl.querySelector('#cyk-tree-canvas');

        function renderChart() {
            chartEl.innerHTML = '';
            const n = cykRes.tokens.length;
            const activeStep = cykRes.steps[Math.min(stepCursor, Math.max(0, cykRes.steps.length - 1))];

            for (let len = n; len >= 1; len--) {
                const row = document.createElement('div');
                row.className = 'cyk-row';
                for (let i = 0; i <= n - len; i++) {
                    const cell = document.createElement('div');
                    cell.className = 'cyk-cell';
                    const entries = Array.from(cykRes.table[len][i].keys());
                    cell.textContent = entries.length > 0 ? entries.join(',') : '-';
                    if (activeStep && activeStep.len === len && activeStep.i === i) {
                        cell.classList.add('active');
                    }
                    row.appendChild(cell);
                }
                chartEl.appendChild(row);
            }

            modalEl.querySelector('#cyk-stat-acc').textContent = cykRes.accepted ? 'Yes' : 'No';
            modalEl.querySelector('#cyk-stat-trees').textContent =
                currentTrees.length > 0 ? ((activeTreeIdx + 1) + ' / ' + currentTrees.length) : '0';
            modalEl.querySelector('#cyk-stat-step').textContent = activeStep
                ? (activeStep.lhs + ' -> ' + activeStep.leftSym + (activeStep.rightSym ? ' ' + activeStep.rightSym : ''))
                : '-';
        }

        function rebuild() {
            const p = PRESETS[presetSel.value];
            const tokens = tokIn.value.trim().split(/\s+/).filter(Boolean);
            cykRes = runCyk(tokens, p.start, p.rules);
            currentTrees = reconstructParseTrees(cykRes, tokens.length, 0, p.start, 10);
            activeTreeIdx = 0;
            stepCursor = Math.max(0, cykRes.steps.length - 1);
            renderChart();
            drawParseTree(treeCanvas, currentTrees[0] || null);
        }

        presetSel.addEventListener('change', function () {
            tokIn.value = PRESETS[presetSel.value].defaultInput;
            rebuild();
        });
        tokIn.addEventListener('input', rebuild);
        modalEl.querySelector('#cyk-step').addEventListener('click', function () {
            stepCursor = (stepCursor + 1) % Math.max(1, cykRes.steps.length);
            renderChart();
        });
        modalEl.querySelector('#cyk-tree-next').addEventListener('click', function () {
            if (currentTrees.length === 0) return;
            activeTreeIdx = (activeTreeIdx + 1) % currentTrees.length;
            renderChart();
            drawParseTree(treeCanvas, currentTrees[activeTreeIdx]);
        });
        modalEl.querySelector('#cyk-play').addEventListener('click', function () {
            if (playTimer) {
                clearInterval(playTimer);
                playTimer = null;
            } else {
                stepCursor = 0;
                playTimer = setInterval(function () {
                    if (stepCursor >= cykRes.steps.length - 1) {
                        clearInterval(playTimer);
                        playTimer = null;
                    } else {
                        stepCursor++;
                        renderChart();
                    }
                }, 260);
            }
        });
        modalEl.querySelector('.cyk-close').addEventListener('click', closeModal);

        rebuild();
    }

    function closeModal() {
        if (playTimer) {
            clearInterval(playTimer);
            playTimer = null;
        }
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        isCnfGrammar: isCnfGrammar,
        convertCfgToCnf: convertCfgToCnf,
        runCyk: runCyk,
        reconstructParseTrees: reconstructParseTrees,
        getLeafYield: getLeafYield,
        PRESETS: PRESETS,
        openModal: openModal,
        closeModal: closeModal
    };
}));
