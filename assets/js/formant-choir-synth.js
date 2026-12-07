/**
 * Polyphonic Formant-Filter Vowel-Morphing Choir Synthesizer (#2384)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FormantChoirSynth = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const VOWELS = {
    A: [730, 1090, 2440],
    E: [530, 1840, 2480],
    I: [270, 2290, 3010],
    O: [570, 840, 2410],
    U: [300, 870, 2240],
  };

  function interpolateFormants(v1, v2, morph) {
    const f1 = VOWELS[v1] || VOWELS.A;
    const f2 = VOWELS[v2] || VOWELS.O;
    const t = Math.max(0, Math.min(1, morph));
    return [
      f1[0] + (f2[0] - f1[0]) * t,
      f1[1] + (f2[1] - f1[1]) * t,
      f1[2] + (f2[2] - f1[2]) * t,
    ];
  }

  function bandpassBiquad(samples, fc, Q, sampleRate) {
    const w0 = (2 * Math.PI * fc) / sampleRate;
    const alpha = Math.sin(w0) / (2 * Q);
    const a0 = 1 + alpha;
    const b0 = alpha / a0;
    const b1 = 0;
    const b2 = -alpha / a0;
    const a1 = (-2 * Math.cos(w0)) / a0;
    const a2 = (1 - alpha) / a0;

    const out = new Float32Array(samples.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < samples.length; i++) {
      const x0 = samples[i];
      const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      out[i] = y0;
      x2 = x1; x1 = x0;
      y2 = y1; y1 = y0;
    }
    return out;
  }

  function synthesizeChoirNote(freqHz, opts = {}) {
    const sampleRate = opts.sampleRate || 44100;
    const durationSec = opts.durationSec || 0.4;
    const vowelA = opts.vowelA || 'A';
    const vowelB = opts.vowelB || 'O';
    const morph = opts.morph ?? 0.5;
    const n = Math.floor(sampleRate * durationSec);

    const saw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const phase = ((i * freqHz) / sampleRate) % 1;
      saw[i] = (phase * 2 - 1) * 0.5;
    }

    const [f1, f2, f3] = interpolateFormants(vowelA, vowelB, morph);
    const b1 = bandpassBiquad(saw, f1, 8, sampleRate);
    const b2 = bandpassBiquad(saw, f2, 10, sampleRate);
    const b3 = bandpassBiquad(saw, f3, 12, sampleRate);

    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = b1[i] * 0.55 + b2[i] * 0.32 + b3[i] * 0.18;
    }
    return { output: out, formants: [f1, f2, f3] };
  }

  function mountFormantChoirSynth(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `<div class="fc-synth"><h2>Formant-Filter Vowel-Morphing Choir</h2><p>Formants A -> O (morph 0.5): ${interpolateFormants('A', 'O', 0.5).map((x) => Math.round(x)).join(' / ')} Hz</p></div>`;
    return { synthesizeChoirNote };
  }

  return { VOWELS, interpolateFormants, synthesizeChoirNote, mountFormantChoirSynth };
}));
