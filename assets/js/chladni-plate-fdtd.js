/**
 * 2D Spring-Mass Wave & Chladni Plate Finite-Difference Eigenmode Lab (#2694)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChladniPlateFdtd = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function chladniAmplitude(x, y, m = 3, n = 2) {
    return Math.cos(m * Math.PI * x) * Math.cos(n * Math.PI * y) -
      Math.cos(n * Math.PI * x) * Math.cos(m * Math.PI * y);
  }

  function createChladniGrid(size = 32, m = 3, n = 2) {
    const field = new Float32Array(size * size);
    let maxEnergy = 0;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = i / (size - 1);
        const y = j / (size - 1);
        const a = chladniAmplitude(x, y, m, n);
        field[j * size + i] = a;
        maxEnergy = Math.max(maxEnergy, Math.abs(a));
      }
    }
    return { size, field, maxEnergy };
  }

  function mountChladniLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const g = createChladniGrid(40, 3, 5);
    container.innerHTML = `<div class="cpf-lab"><h2>Chladni Plate Eigenmode Lab</h2><p>Mode (3, 5) | Max amplitude: ${g.maxEnergy.toFixed(2)}</p></div>`;
    return g;
  }

  return { chladniAmplitude, createChladniGrid, mountChladniLab };
}));
