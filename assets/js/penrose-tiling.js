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

  return { PHI, createSunWheel, subdivide };
}));
