(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LeslieHornCabinet = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function computeDopplerShift(baseFreq, rotorRpm, radiusM, angleRad) {
    const omega = (rotorRpm * 2 * Math.PI) / 60;
    const vTangential = omega * radiusM * Math.sin(angleRad);
    const cSound = 343.0;
    return baseFreq * (cSound / (cSound - vTangential));
  }

  function computeAmplitudeMod(angleRad, depth) {
    const d = Math.max(0, Math.min(1, depth));
    return 1 - d * 0.5 * (1 - Math.cos(angleRad));
  }

  return { computeDopplerShift, computeAmplitudeMod };
}));
