(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MoorerAlgorithmicReverb = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PRIME_DELAYS = [1557, 1617, 1491, 1422, 1277, 1356];

  function createDampedComb(delaySamples, feedback, damping) {
    const buf = new Float32Array(delaySamples);
    let idx = 0;
    let lp = 0;
    const g = Math.min(0.99, Math.max(0, feedback));
    const d = Math.min(0.99, Math.max(0, damping));
    return {
      process(input) {
        const out = buf[idx];
        lp = out * (1 - d) + lp * d;
        buf[idx] = input + lp * g;
        idx = (idx + 1) % delaySamples;
        return out;
      }
    };
  }

  function createAllpass(delaySamples, gain) {
    const buf = new Float32Array(delaySamples);
    let idx = 0;
    const g = Math.min(0.9, Math.max(-0.9, gain));
    return {
      process(input) {
        const delayed = buf[idx];
        const v = input + g * delayed;
        buf[idx] = v;
        idx = (idx + 1) % delaySamples;
        return delayed - g * v;
      }
    };
  }

  function processImpulse(length, feedback, damping) {
    const combs = PRIME_DELAYS.map((d) => createDampedComb(d, feedback, damping));
    const ap1 = createAllpass(225, 0.5);
    const ap2 = createAllpass(556, 0.5);
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const x = i === 0 ? 1.0 : 0.0;
      let sum = 0;
      for (let c = 0; c < combs.length; c++) sum += combs[c].process(x);
      sum /= combs.length;
      out[i] = ap2.process(ap1.process(sum));
    }
    return out;
  }

  function mount(container) {
    if (!container) return;
    container.innerHTML = '<div class="moorer-reverb-lab"><h3>Moorer Algorithmic Stereo Reverb</h3><canvas width="640" height="220"></canvas></div>';
  }

  return { PRIME_DELAYS, createDampedComb, createAllpass, processImpulse, mount };
}));
