(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadePersistentSegTreeLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function createPersistentSegTree(initialArray) {
        const arr = (initialArray && initialArray.length > 0) ? initialArray.slice() : [3, 1, 4, 1, 5, 9, 2, 6];
        const n = arr.length;
        let nextNodeId = 1;
        const allNodes = [];

        function makeNode(l, r, sum, left, right, ver) {
            const node = {
                id: nextNodeId++,
                l: l,
                r: r,
                sum: sum,
                left: left || null,
                right: right || null,
                createdInVer: ver
            };
            allNodes.push(node);
            return node;
        }

        function build(l, r) {
            if (l === r) {
                return makeNode(l, r, arr[l], null, null, 0);
            }
            const mid = (l + r) >> 1;
            const left = build(l, mid);
            const right = build(mid + 1, r);
            return makeNode(l, r, left.sum + right.sum, left, right, 0);
        }

        const versions = [build(0, n - 1)];

        function updateNode(node, idx, val, newVer) {
            if (node.l === node.r) {
                return makeNode(node.l, node.r, val, null, null, newVer);
            }
            const mid = (node.l + node.r) >> 1;
            let left = node.left;
            let right = node.right;
            if (idx <= mid) {
                left = updateNode(node.left, idx, val, newVer);
            } else {
                right = updateNode(node.right, idx, val, newVer);
            }
            return makeNode(node.l, node.r, left.sum + right.sum, left, right, newVer);
        }

        function update(ver, idx, val) {
            if (ver < 0 || ver >= versions.length) {
                throw new RangeError('Invalid version: ' + ver);
            }
            if (idx < 0 || idx >= n) {
                throw new RangeError('Invalid index: ' + idx);
            }
            const newVer = versions.length;
            const newRoot = updateNode(versions[ver], idx, val, newVer);
            versions.push(newRoot);
            return newVer;
        }

        function queryNode(node, ql, qr) {
            if (!node || qr < node.l || ql > node.r) return 0;
            if (ql <= node.l && node.r <= qr) return node.sum;
            return queryNode(node.left, ql, qr) + queryNode(node.right, ql, qr);
        }

        function rangeQuery(ver, l, r) {
            if (ver < 0 || ver >= versions.length) {
                throw new RangeError('Invalid version: ' + ver);
            }
            return queryNode(versions[ver], Math.max(0, l), Math.min(n - 1, r));
        }

        function kthNode(nodeL, nodeR, k) {
            if (nodeR.l === nodeR.r) return nodeR.l;
            const leftCount = (nodeR.left ? nodeR.left.sum : 0) - (nodeL && nodeL.left ? nodeL.left.sum : 0);
            if (k <= leftCount) {
                return kthNode(nodeL ? nodeL.left : null, nodeR.left, k);
            }
            return kthNode(nodeL ? nodeL.right : null, nodeR.right, k - leftCount);
        }

        function kthOrder(verL, verR, k) {
            if (verL < 0 || verR >= versions.length) {
                throw new RangeError('Invalid version range');
            }
            return kthNode(versions[verL], versions[verR], k);
        }

        function getVersionSpine(ver) {
            const rootNode = versions[ver];
            const newlyAllocated = new Set();
            const shared = new Set();

            function walk(node) {
                if (!node) return;
                if (node.createdInVer === ver) newlyAllocated.add(node.id);
                else shared.add(node.id);
                walk(node.left);
                walk(node.right);
            }
            walk(rootNode);
            return { newlyAllocated: newlyAllocated, shared: shared };
        }

        return {
            size: n,
            versions: versions,
            allNodes: allNodes,
            update: update,
            rangeQuery: rangeQuery,
            kthOrder: kthOrder,
            getVersionSpine: getVersionSpine
        };
    }

    // --- Interactive Modal & DAG Visualizer ---
    let modalEl = null;
    let pst = null;
    let selectedVer = 0;

    function renderDag(canvas) {
        if (!pst) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = '#060a13';
        ctx.fillRect(0, 0, w, h);

        const spine = pst.getVersionSpine(selectedVer);
        const rootNode = pst.versions[selectedVer];

        // Collect visible nodes in selected version's DAG
        const visible = [];
        const visited = new Set();
        function collect(node, depth) {
            if (!node || visited.has(node.id)) return;
            visited.add(node.id);
            visible.push({ node: node, depth: depth });
            collect(node.left, depth + 1);
            collect(node.right, depth + 1);
        }
        collect(rootNode, 0);

        const byDepth = new Map();
        let maxDepth = 1;
        for (let i = 0; i < visible.length; i++) {
            const d = visible[i].depth;
            if (d > maxDepth) maxDepth = d;
            if (!byDepth.has(d)) byDepth.set(d, []);
            byDepth.get(d).push(visible[i].node);
        }

        const pos = new Map();
        for (const entry of byDepth.entries()) {
            const d = entry[0];
            const list = entry[1];
            const y = 36 + (d / Math.max(1, maxDepth)) * (h - 72);
            for (let i = 0; i < list.length; i++) {
                const x = ((i + 1) / (list.length + 1)) * w;
                pos.set(list[i].id, { x: x, y: y });
            }
        }

        // Draw edges
        for (let i = 0; i < visible.length; i++) {
            const node = visible[i].node;
            const p = pos.get(node.id);
            const children = [node.left, node.right];
            for (let c = 0; c < children.length; c++) {
                const ch = children[c];
                if (!ch) continue;
                const cp = pos.get(ch.id);
                const isNewEdge = spine.newlyAllocated.has(node.id) && spine.newlyAllocated.has(ch.id);
                ctx.strokeStyle = isNewEdge ? '#38bdf8' : 'rgba(148, 163, 184, 0.35)';
                ctx.lineWidth = isNewEdge ? 2.4 : 1.4;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(cp.x, cp.y);
                ctx.stroke();
            }
        }

        // Draw nodes
        for (let i = 0; i < visible.length; i++) {
            const node = visible[i].node;
            const pt = pos.get(node.id);
            const isNew = spine.newlyAllocated.has(node.id);

            ctx.beginPath();
            ctx.arc(pt.x, pt.y, isNew ? 18 : 15, 0, Math.PI * 2);
            ctx.fillStyle = isNew ? '#0284c7' : '#1e293b';
            ctx.fill();
            ctx.strokeStyle = isNew ? '#7dd3fc' : '#64748b';
            ctx.lineWidth = isNew ? 2.4 : 1.5;
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 11px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(String(node.sum), pt.x, pt.y + 4);
            ctx.fillStyle = '#94a3b8';
            ctx.font = '9px ui-monospace, monospace';
            ctx.fillText('[' + node.l + ',' + node.r + '] v' + node.createdInVer, pt.x, pt.y + 28);
        }
    }

    function syncVersionPills() {
        if (!modalEl || !pst) return;
        const bar = modalEl.querySelector('#pst-versions');
        bar.innerHTML = '';
        for (let v = 0; v < pst.versions.length; v++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pst-ver-btn' + (v === selectedVer ? ' active' : '');
            btn.textContent = 'v' + v;
            btn.addEventListener('click', (function (ver) {
                return function () {
                    selectedVer = ver;
                    syncVersionPills();
                    updateStats();
                    renderDag(modalEl.querySelector('#pst-canvas'));
                };
            }(v)));
            bar.appendChild(btn);
        }
    }

    function updateStats() {
        if (!modalEl || !pst) return;
        const l = parseInt(modalEl.querySelector('#pst-ql').value, 10) || 0;
        const r = parseInt(modalEl.querySelector('#pst-qr').value, 10) || (pst.size - 1);
        const sum = pst.rangeQuery(selectedVer, l, r);
        const spine = pst.getVersionSpine(selectedVer);

        modalEl.querySelector('#pst-stat-ver').textContent = 'v' + selectedVer;
        modalEl.querySelector('#pst-stat-sum').textContent = String(sum);
        modalEl.querySelector('#pst-stat-new').textContent = String(spine.newlyAllocated.size);
        modalEl.querySelector('#pst-stat-total').textContent = String(pst.allNodes.length);
    }

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        pst = createPersistentSegTree([3, 1, 4, 1, 5, 9, 2, 6]);
        pst.update(0, 2, 7);
        pst.update(1, 5, 3);
        selectedVer = 2;

        modalEl = document.createElement('div');
        modalEl.className = 'pst-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Persistent Segment Tree Lab');

        modalEl.innerHTML = [
            '<div class="pst-panel">',
            '  <div class="pst-header">',
            '    <div>',
            '      <h2 class="pst-title">Persistent Segment Tree (Path-Copying DAG) Lab</h2>',
            '      <p class="pst-subtitle">Immutable historical versions with O(log N) node sharing &amp; range sums</p>',
            '    </div>',
            '    <button type="button" class="pst-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="pst-controls">',
            '    <label class="pst-control">Idx <input id="pst-idx" type="number" min="0" max="7" value="4"></label>',
            '    <label class="pst-control">Val <input id="pst-val" type="number" min="0" max="99" value="8"></label>',
            '    <button type="button" id="pst-update-btn" class="pst-btn pst-btn-accent">Point Update</button>',
            '    <label class="pst-control">L <input id="pst-ql" type="number" min="0" max="7" value="1"></label>',
            '    <label class="pst-control">R <input id="pst-qr" type="number" min="0" max="7" value="5"></label>',
            '    <button type="button" id="pst-query-btn" class="pst-btn">Query Sum</button>',
            '  </div>',
            '  <div id="pst-versions" class="pst-versions"></div>',
            '  <div class="pst-canvas-wrap">',
            '    <canvas id="pst-canvas" width="840" height="310"></canvas>',
            '  </div>',
            '  <div class="pst-stats">',
            '    <span>Selected: <strong id="pst-stat-ver">v2</strong></span>',
            '    <span>Range Sum: <strong id="pst-stat-sum">0</strong></span>',
            '    <span>Spine New Nodes: <strong id="pst-stat-new">0</strong></span>',
            '    <span>Total DAG Nodes: <strong id="pst-stat-total">0</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        modalEl.querySelector('#pst-update-btn').addEventListener('click', function () {
            const idx = Math.max(0, Math.min(pst.size - 1, parseInt(modalEl.querySelector('#pst-idx').value, 10) || 0));
            const val = parseInt(modalEl.querySelector('#pst-val').value, 10) || 0;
            selectedVer = pst.update(selectedVer, idx, val);
            syncVersionPills();
            updateStats();
            renderDag(modalEl.querySelector('#pst-canvas'));
        });

        modalEl.querySelector('#pst-query-btn').addEventListener('click', updateStats);
        modalEl.querySelector('.pst-close').addEventListener('click', closeModal);

        syncVersionPills();
        updateStats();
        renderDag(modalEl.querySelector('#pst-canvas'));
    }

    function closeModal() {
        if (modalEl) {
            modalEl.style.display = 'none';
        }
    }

    return {
        createPersistentSegTree: createPersistentSegTree,
        openModal: openModal,
        closeModal: closeModal
    };
}));
