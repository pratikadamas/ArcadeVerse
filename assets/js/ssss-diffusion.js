(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SsssDiffusion = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function buildSeparableKernel(radius, variance) {
    const r = Math.max(1, Math.floor(radius));
    const v = Math.max(0.01, variance);
    const weights = [];
    let sum = 0;
    for (let i = -r; i <= r; i++) {
      const w = Math.exp(-(i * i) / (2 * v));
      weights.push(w);
      sum += w;
    }
    return weights.map((w) => w / sum);
  }

  return { buildSeparableKernel };
}));
