(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PenroseTiling = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PHI = (1 + Math.sqrt(5)) / 2;

  function createSunWheel() {
    const tris = [];
    for (let i = 0; i < 10; i++) {
      const a0 = ((2 * i - 1) * Math.PI) / 10;
      const a1 = ((2 * i + 1) * Math.PI) / 10;
      const b = [Math.cos(a0), Math.sin(a0)];
      const c = [Math.cos(a1), Math.sin(a1)];
      tris.push({ type: 0, a: [0, 0], b: i % 2 === 0 ? c : b, c: i % 2 === 0 ? b : c });
    }
    return tris;
  }

  function subdivide(tris) {
    const out = [];
    tris.forEach((t) => {
      if (t.type === 0) {
        const p = [t.a[0] + (t.b[0] - t.a[0]) / PHI, t.a[1] + (t.b[1] - t.a[1]) / PHI];
        out.push({ type: 0, a: t.c, b: p, c: t.b });
        out.push({ type: 1, a: p, b: t.c, c: t.a });
      } else {
        const q = [t.b[0] + (t.a[0] - t.b[0]) / PHI, t.b[1] + (t.a[1] - t.b[1]) / PHI];
        const r = [t.b[0] + (t.c[0] - t.b[0]) / PHI, t.b[1] + (t.c[1] - t.b[1]) / PHI];
        out.push({ type: 1, a: r, b: t.c, c: t.a });
        out.push({ type: 1, a: q, b: r, c: t.b });
        out.push({ type: 0, a: r, b: q, c: t.a });
      }
    });
    return out;
  }

  var _modal = null;
  function renderPenrose(canvas, depth) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    var tris = createSunWheel();
    for (var d = 0; d < depth; d++) tris = subdivide(tris);
    var cx = w / 2, cy = h / 2, sc = Math.min(w, h) * 0.42;
    tris.forEach(function (t) {
      ctx.beginPath();
      ctx.moveTo(cx + t.a[0] * sc, cy + t.a[1] * sc);
      ctx.lineTo(cx + t.b[0] * sc, cy + t.b[1] * sc);
      ctx.lineTo(cx + t.c[0] * sc, cy + t.c[1] * sc);
      ctx.closePath();
      ctx.fillStyle = t.type === 0 ? 'rgba(56,189,248,0.45)' : 'rgba(167,139,250,0.45)';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    return tris.length;
  }
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-penrose-lab-modal';
    _modal.innerHTML = '<div class="av-penrose-lab"><div class="av-penrose-lab-head"><h2 class="av-penrose-lab-title">P2/P3 Penrose Aperiodic Tiling Lab</h2><button class="av-penrose-lab-close" aria-label="Close">x</button></div><div class="av-penrose-lab-body"><canvas class="av-penrose-lab-canvas" width="660" height="280"></canvas><div class="av-penrose-lab-controls"><button class="av-penrose-lab-btn" id="av-pen-sub">Next Generation (+1)</button><span id="av-pen-info">Depth 2</span></div></div><div class="av-penrose-lab-stats"><span>Robinson Triangle Deflation</span><span>Golden Ratio Phi = ' + PHI.toFixed(6) + '</span></div></div>';
    document.body.appendChild(_modal);
    var depth = 2;
    var cvs = _modal.querySelector('canvas');
    _modal.querySelector('.av-penrose-lab-close').addEventListener('click', closeModal);
    _modal.querySelector('#av-pen-sub').addEventListener('click', function () {
      depth = (depth + 1) % 6;
      var cnt = renderPenrose(cvs, depth);
      _modal.querySelector('#av-pen-info').textContent = 'Depth ' + depth + ' (' + cnt + ' triangles)';
    });
    renderPenrose(cvs, depth);
  }

  return { PHI, createSunWheel, subdivide, openModal, closeModal };
}));
