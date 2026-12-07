(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ArcadeMerkleTreeLab = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SHA256_K = new Uint32Array([
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);

    function rotr(x, n) {
        return (x >>> n) | (x << (32 - n));
    }

    function sha256Hex(str) {
        const bytes = [];
        for (let i = 0; i < str.length; i++) {
            const c = str.charCodeAt(i);
            if (c < 0x80) bytes.push(c);
            else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
            else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
        }

        const bitLen = bytes.length * 8;
        bytes.push(0x80);
        while ((bytes.length % 64) !== 56) bytes.push(0);
        const hi = Math.floor(bitLen / 0x100000000);
        const lo = bitLen >>> 0;
        bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
        bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

        let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
        let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
        const w = new Uint32Array(64);

        for (let off = 0; off < bytes.length; off += 64) {
            for (let i = 0; i < 16; i++) {
                w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) |
                       (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
            }
            for (let i = 16; i < 64; i++) {
                const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
                const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
            }

            let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
            for (let i = 0; i < 64; i++) {
                const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
                const ch = (e & f) ^ ((~e) & g);
                const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
                const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const temp2 = (S0 + maj) >>> 0;
                h = g; g = f; f = e; e = (d + temp1) >>> 0;
                d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
            }
            h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
            h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
        }

        return [h0, h1, h2, h3, h4, h5, h6, h7].map(function (v) {
            return v.toString(16).padStart(8, '0');
        }).join('');
    }

    function fnv1aHex(str) {
        let h = 0x811c9dc5;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 0x01000193) >>> 0;
        }
        return h.toString(16).padStart(8, '0');
    }

    function hashString(str, algo) {
        return algo === 'fnv1a' ? fnv1aHex(str) : sha256Hex(str);
    }

    function buildMerkleTree(leaves, hashAlgo) {
        const algo = hashAlgo || 'sha256';
        const items = (leaves && leaves.length > 0) ? leaves.slice() : ['tx0'];
        const level0 = items.map(function (data, idx) {
            return {
                level: 0,
                index: idx,
                data: String(data),
                hash: hashString('00:' + String(data), algo)
            };
        });

        const levels = [level0];
        let cur = level0;
        let lvl = 1;
        while (cur.length > 1) {
            const next = [];
            for (let i = 0; i < cur.length; i += 2) {
                const left = cur[i];
                const right = i + 1 < cur.length ? cur[i + 1] : cur[i];
                next.push({
                    level: lvl,
                    index: next.length,
                    hash: hashString('01:' + left.hash + ':' + right.hash, algo)
                });
            }
            levels.push(next);
            cur = next;
            lvl++;
        }

        return {
            hashAlgo: algo,
            leaves: items,
            levels: levels,
            root: levels[levels.length - 1][0].hash
        };
    }

    function getProof(tree, leafIndex) {
        if (leafIndex < 0 || leafIndex >= tree.leaves.length) {
            throw new RangeError('Invalid leafIndex: ' + leafIndex);
        }
        const proof = [];
        let idx = leafIndex;
        for (let l = 0; l < tree.levels.length - 1; l++) {
            const level = tree.levels[l];
            const isRight = (idx % 2) === 1;
            const sibIdx = isRight ? idx - 1 : (idx + 1 < level.length ? idx + 1 : idx);
            proof.push({
                level: l,
                index: sibIdx,
                hash: level[sibIdx].hash,
                position: isRight ? 'left' : 'right'
            });
            idx = idx >> 1;
        }
        return proof;
    }

    function verifyProof(leafData, proof, expectedRoot, hashAlgo) {
        const algo = hashAlgo || 'sha256';
        let cur = hashString('00:' + String(leafData), algo);
        for (let i = 0; i < proof.length; i++) {
            const sib = proof[i];
            if (sib.position === 'left') {
                cur = hashString('01:' + sib.hash + ':' + cur, algo);
            } else {
                cur = hashString('01:' + cur + ':' + sib.hash, algo);
            }
        }
        return cur === expectedRoot;
    }

    function diffMerkleTrees(baselineTree, currentTree) {
        const invalidated = new Set();
        const maxLvl = Math.min(baselineTree.levels.length, currentTree.levels.length);
        for (let l = 0; l < maxLvl; l++) {
            const a = baselineTree.levels[l];
            const b = currentTree.levels[l];
            for (let i = 0; i < Math.min(a.length, b.length); i++) {
                if (a[i].hash !== b[i].hash) {
                    invalidated.add(l + ':' + i);
                }
            }
        }
        return invalidated;
    }

    // --- Interactive Modal Controller ---
    let modalEl = null;
    let baseLeaves = ['tx:alice->bob:10', 'tx:bob->carol:5', 'tx:dave->eve:8', 'tx:eve->frank:3'];
    let curLeaves = baseLeaves.slice();
    let selectedLeaf = 0;
    let hashAlgo = 'sha256';

    function openModal() {
        if (typeof document === 'undefined') return;
        if (modalEl) {
            modalEl.style.display = 'flex';
            return;
        }

        modalEl = document.createElement('div');
        modalEl.className = 'mtl-modal';
        modalEl.setAttribute('role', 'dialog');
        modalEl.setAttribute('aria-label', 'Merkle Hash Tree Lab');

        modalEl.innerHTML = [
            '<div class="mtl-panel">',
            '  <div class="mtl-header">',
            '    <div>',
            '      <h2 class="mtl-title">Merkle Hash Tree, Inclusion Proof &amp; Tamper Inspector</h2>',
            '      <p class="mtl-subtitle">O(log N) sibling audit paths &amp; root-propagation tamper detection</p>',
            '    </div>',
            '    <button type="button" class="mtl-close" aria-label="Close">Close</button>',
            '  </div>',
            '  <div class="mtl-controls">',
            '    <label class="mtl-control">Hash',
            '      <select id="mtl-algo">',
            '        <option value="sha256" selected>SHA-256</option>',
            '        <option value="fnv1a">FNV-1a</option>',
            '      </select>',
            '    </label>',
            '    <label class="mtl-control">Edit Leaf <select id="mtl-leaf-sel"></select></label>',
            '    <input id="mtl-leaf-edit" class="mtl-input" type="text">',
            '    <button type="button" id="mtl-commit" class="mtl-btn mtl-btn-accent">Commit Snapshot</button>',
            '  </div>',
            '  <div class="mtl-canvas-wrap">',
            '    <canvas id="mtl-canvas" width="840" height="270"></canvas>',
            '  </div>',
            '  <div class="mtl-stats">',
            '    <span>Root: <strong id="mtl-stat-root">-</strong></span>',
            '    <span>Proof Valid: <strong id="mtl-stat-valid">Yes</strong></span>',
            '    <span>Tampered Nodes: <strong id="mtl-stat-tamper">0</strong></span>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(modalEl);

        const canvas = modalEl.querySelector('#mtl-canvas');
        const algoSel = modalEl.querySelector('#mtl-algo');
        const leafSel = modalEl.querySelector('#mtl-leaf-sel');
        const leafEdit = modalEl.querySelector('#mtl-leaf-edit');

        for (let i = 0; i < curLeaves.length; i++) {
            const opt = document.createElement('option');
            opt.value = String(i);
            opt.textContent = 'Leaf ' + i;
            leafSel.appendChild(opt);
        }
        leafEdit.value = curLeaves[0];

        function renderTree() {
            const baseTree = buildMerkleTree(baseLeaves, hashAlgo);
            const curTree = buildMerkleTree(curLeaves, hashAlgo);
            const proof = getProof(curTree, selectedLeaf);
            const proofSet = new Set(proof.map(function (p) { return p.level + ':' + p.index; }));
            const tampered = diffMerkleTrees(baseTree, curTree);
            const valid = verifyProof(curLeaves[selectedLeaf], proof, baseTree.root, hashAlgo);

            const ctx = canvas.getContext('2d');
            const w = canvas.width;
            const h = canvas.height;
            ctx.fillStyle = '#060a13';
            ctx.fillRect(0, 0, w, h);

            const levels = curTree.levels;
            const pos = {};
            for (let l = 0; l < levels.length; l++) {
                const y = h - 36 - (l / Math.max(1, levels.length - 1)) * (h - 72);
                const count = levels[l].length;
                for (let i = 0; i < count; i++) {
                    const x = ((i + 1) / (count + 1)) * w;
                    pos[l + ':' + i] = { x: x, y: y, node: levels[l][i] };
                }
            }

            // Edges
            for (let l = 1; l < levels.length; l++) {
                for (let i = 0; i < levels[l].length; i++) {
                    const parent = pos[l + ':' + i];
                    const c1 = pos[(l - 1) + ':' + (i * 2)];
                    const c2 = pos[(l - 1) + ':' + (i * 2 + 1)] || c1;
                    [c1, c2].forEach(function (ch) {
                        if (!ch) return;
                        const key = ch.node.level + ':' + ch.node.index;
                        ctx.strokeStyle = tampered.has(key) ? '#f43f5e' : 'rgba(148, 163, 184, 0.35)';
                        ctx.lineWidth = tampered.has(key) ? 2.4 : 1.4;
                        ctx.beginPath();
                        ctx.moveTo(parent.x, parent.y);
                        ctx.lineTo(ch.x, ch.y);
                        ctx.stroke();
                    });
                }
            }

            // Nodes
            Object.keys(pos).forEach(function (key) {
                const item = pos[key];
                const isTampered = tampered.has(key);
                const isProof = proofSet.has(key);
                const isSelected = key === ('0:' + selectedLeaf);

                ctx.fillStyle = isTampered ? '#9f1239' : (isSelected ? '#0284c7' : (isProof ? '#92400e' : '#1e293b'));
                ctx.strokeStyle = isTampered ? '#fb7185' : (isSelected ? '#7dd3fc' : (isProof ? '#fbbf24' : '#64748b'));
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(item.x - 42, item.y - 14, 84, 28, 6);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#f8fafc';
                ctx.font = '10px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(item.node.hash.slice(0, 8), item.x, item.y + 4);
            });

            modalEl.querySelector('#mtl-stat-root').textContent = curTree.root.slice(0, 12) + '...';
            modalEl.querySelector('#mtl-stat-valid').textContent = valid ? 'Yes (Matches Snapshot)' : 'No (Tampered)';
            modalEl.querySelector('#mtl-stat-tamper').textContent = String(tampered.size);
        }

        algoSel.addEventListener('change', function () {
            hashAlgo = algoSel.value;
            renderTree();
        });
        leafSel.addEventListener('change', function () {
            selectedLeaf = parseInt(leafSel.value, 10);
            leafEdit.value = curLeaves[selectedLeaf];
            renderTree();
        });
        leafEdit.addEventListener('input', function () {
            curLeaves[selectedLeaf] = leafEdit.value;
            renderTree();
        });
        modalEl.querySelector('#mtl-commit').addEventListener('click', function () {
            baseLeaves = curLeaves.slice();
            renderTree();
        });
        modalEl.querySelector('.mtl-close').addEventListener('click', closeModal);

        renderTree();
    }

    function closeModal() {
        if (modalEl) modalEl.style.display = 'none';
    }

    return {
        sha256Hex: sha256Hex,
        fnv1aHex: fnv1aHex,
        buildMerkleTree: buildMerkleTree,
        getProof: getProof,
        verifyProof: verifyProof,
        diffMerkleTrees: diffMerkleTrees,
        openModal: openModal,
        closeModal: closeModal
    };
}));
