/**
 * Deterministic Myers O(ND) Line-by-Line Diff & Unified Patch Hunk Visualizer
 * Pure Vanilla JS + CSS3 + Canvas 2D edit-graph diagonal snake trace viewer.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MyersDiffLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function splitLines(text) {
    if (text === '') return [];
    return String(text).replace(/\r\n/g, '\n').split('\n');
  }

  /**
   * Computes Myers O(ND) shortest edit script between line arrays a and b.
   * Returns { distance, ops, trace, path }.
   */
  function computeMyersDiff(aLines, bLines) {
    const a = Array.isArray(aLines) ? aLines : splitLines(aLines);
    const b = Array.isArray(bLines) ? bLines : splitLines(bLines);
    const N = a.length;
    const M = b.length;
    const max = N + M;

    if (max === 0) {
      return { distance: 0, ops: [], trace: [], path: [{ x: 0, y: 0 }] };
    }

    const v = new Int32Array(2 * max + 1);
    const offset = max;
    const trace = [];
    let foundD = 0;

    outer: for (let d = 0; d <= max; d++) {
      trace.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        let x;
        if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
          x = v[offset + k + 1];
        } else {
          x = v[offset + k - 1] + 1;
        }
        let y = x - k;
        while (x < N && y < M && a[x] === b[y]) {
          x++;
          y++;
        }
        v[offset + k] = x;
        if (x >= N && y >= M) {
          foundD = d;
          break outer;
        }
      }
    }

    // Backtrack from (N, M) to (0, 0)
    const ops = [];
    const path = [{ x: N, y: M }];
    let x = N;
    let y = M;

    for (let d = foundD; d > 0; d--) {
      const prevV = trace[d];
      const k = x - y;
      let prevK;
      if (k === -d || (k !== d && prevV[offset + k - 1] < prevV[offset + k + 1])) {
        prevK = k + 1;
      } else {
        prevK = k - 1;
      }
      const prevX = prevV[offset + prevK];
      const prevY = prevX - prevK;

      while (x > prevX && y > prevY) {
        ops.push({ type: 'equal', line: a[x - 1], oldIdx: x - 1, newIdx: y - 1 });
        x--;
        y--;
        path.push({ x: x, y: y });
      }

      if (x > prevX) {
        ops.push({ type: 'delete', line: a[x - 1], oldIdx: x - 1, newIdx: y });
        x--;
      } else if (y > prevY) {
        ops.push({ type: 'insert', line: b[y - 1], oldIdx: x, newIdx: y - 1 });
        y--;
      }
      path.push({ x: x, y: y });
    }

    while (x > 0 && y > 0) {
      ops.push({ type: 'equal', line: a[x - 1], oldIdx: x - 1, newIdx: y - 1 });
      x--;
      y--;
      path.push({ x: x, y: y });
    }

    ops.reverse();
    path.reverse();

    return {
      distance: foundD,
      ops: ops,
      trace: trace,
      path: path
    };
  }

  function applyDiff(aLines, ops) {
    const a = Array.isArray(aLines) ? aLines : splitLines(aLines);
    const result = [];
    let idx = 0;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.type === 'equal') {
        result.push(a[idx]);
        idx++;
      } else if (op.type === 'delete') {
        idx++;
      } else if (op.type === 'insert') {
        result.push(op.line);
      }
    }
    return result;
  }

  function formatUnifiedHunks(ops, contextLines) {
    const ctx = contextLines !== undefined ? contextLines : 3;
    const hunks = [];
    let i = 0;
    while (i < ops.length) {
      if (ops[i].type === 'equal') {
        i++;
        continue;
      }
      const start = Math.max(0, i - ctx);
      let end = i;
      while (end < ops.length) {
        if (ops[end].type !== 'equal') {
          end++;
          continue;
        }
        let nextChange = end;
        while (nextChange < ops.length && ops[nextChange].type === 'equal' && nextChange - end < ctx * 2) {
          nextChange++;
        }
        if (nextChange < ops.length && ops[nextChange].type !== 'equal') {
          end = nextChange;
        } else {
          end = Math.min(ops.length, end + ctx);
          break;
        }
      }

      let oldStart = 1;
      let newStart = 1;
      for (let k = 0; k < start; k++) {
        if (ops[k].type !== 'insert') oldStart++;
        if (ops[k].type !== 'delete') newStart++;
      }

      let oldCount = 0;
      let newCount = 0;
      const lines = [];
      for (let k = start; k < end; k++) {
        const op = ops[k];
        if (op.type === 'equal') {
          lines.push(' ' + op.line);
          oldCount++;
          newCount++;
        } else if (op.type === 'delete') {
          lines.push('-' + op.line);
          oldCount++;
        } else {
          lines.push('+' + op.line);
          newCount++;
        }
      }

      hunks.push({
        header: '@@ -' + oldStart + ',' + oldCount + ' +' + newStart + ',' + newCount + ' @@',
        lines: lines
      });
      i = end;
    }
    return hunks;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'myers-lab-shell';

    const header = document.createElement('div');
    header.className = 'myers-lab-header';
    header.innerHTML = '<h2>Myers O(ND) Line Diff &amp; Edit-Graph Visualizer</h2><p>Shortest Edit Script, Unified @@ Hunks &amp; Diagonal Snake Trace</p>';

    const editors = document.createElement('div');
    editors.className = 'myers-lab-editors';
    editors.innerHTML =
      '<div class="myers-pane"><label>Original (A)</label><textarea data-role="left">alpha\nbeta\ngamma\ndelta</textarea></div>' +
      '<div class="myers-pane"><label>Modified (B)</label><textarea data-role="right">alpha\nbeta\nepsilon\ndelta\nzeta</textarea></div>';

    const stats = document.createElement('div');
    stats.className = 'myers-lab-stats';
    stats.textContent = 'Edit Distance D = 0';

    const views = document.createElement('div');
    views.className = 'myers-lab-views';
    const hunkPre = document.createElement('pre');
    hunkPre.className = 'myers-hunks';
    const canvas = document.createElement('canvas');
    canvas.width = 280;
    canvas.height = 280;
    canvas.className = 'myers-graph-canvas';
    views.appendChild(hunkPre);
    views.appendChild(canvas);

    root.appendChild(header);
    root.appendChild(editors);
    root.appendChild(stats);
    root.appendChild(views);
    container.appendChild(root);

    const leftEl = editors.querySelector('[data-role="left"]');
    const rightEl = editors.querySelector('[data-role="right"]');

    function render() {
      const a = splitLines(leftEl.value);
      const b = splitLines(rightEl.value);
      const diff = computeMyersDiff(a, b);
      const hunks = formatUnifiedHunks(diff.ops, 2);

      stats.textContent = 'Edit Distance D = ' + diff.distance + ' | Hunks = ' + hunks.length;
      hunkPre.textContent = hunks.length
        ? hunks.map(function (h) { return h.header + '\n' + h.lines.join('\n'); }).join('\n\n')
        : '(No differences)';

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const pad = 24;
      const w = canvas.width - pad * 2;
      const h = canvas.height - pad * 2;
      const cols = Math.max(1, a.length);
      const rows = Math.max(1, b.length);

      ctx.strokeStyle = '#21262d';
      ctx.lineWidth = 1;
      for (let x = 0; x <= cols; x++) {
        const px = pad + (x / cols) * w;
        ctx.beginPath();
        ctx.moveTo(px, pad);
        ctx.lineTo(px, pad + h);
        ctx.stroke();
      }
      for (let y = 0; y <= rows; y++) {
        const py = pad + (y / rows) * h;
        ctx.beginPath();
        ctx.moveTo(pad, py);
        ctx.lineTo(pad + w, py);
        ctx.stroke();
      }

      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < diff.path.length; i++) {
        const pt = diff.path[i];
        const px = pad + (pt.x / cols) * w;
        const py = pad + (pt.y / rows) * h;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    leftEl.addEventListener('input', render);
    rightEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    splitLines: splitLines,
    computeMyersDiff: computeMyersDiff,
    applyDiff: applyDiff,
    formatUnifiedHunks: formatUnifiedHunks,
    initUI: initUI
  };
}));
