/**
 * Algorithmic Physical-Modeling Marimba & Vibraphone Bar-Resonator Synth (#2686)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MarimbaModalSynth = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  // Euler-Bernoulli free-free bar mode ratios: 1 : 2.756 : 5.404 : 8.933 (undercut -> 1 : 4 : 10)
  function computeBarModes(f0Hz, undercut = 1.0) {
    const u = Math.max(0, Math.min(1, undercut));
    const r2 = 2.756 * (1 - u) + 4.0 * u;
    const r3 = 5.404 * (1 - u) + 10.0 * u;
    const r4 = 8.933 * (1 - u) + 16.0 * u;
    return [
      { freq: f0Hz, amp: 1.0, decay: 3.5 },
      { freq: f0Hz * r2, amp: 0.42, decay: 9.0 },
      { freq: f0Hz * r3, amp: 0.18, decay: 18.0 },
      { freq: f0Hz * r4, amp: 0.08, decay: 28.0 },
    ];
  }

  function synthesizeBarNote(f0Hz, opts = {}) {
    const sampleRate = opts.sampleRate || 44100;
    const durationSec = opts.durationSec || 0.6;
    const undercut = opts.undercut ?? 1.0;
    const tremoloHz = opts.tremoloHz ?? 0;
    const tremoloDepth = opts.tremoloDepth ?? 0.35;
    const n = Math.floor(sampleRate * durationSec);
    const out = new Float32Array(n);
    const modes = computeBarModes(f0Hz, undercut);

    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      let s = 0;
      for (let m = 0; m < modes.length; m++) {
        const mode = modes[m];
        s += mode.amp * Math.exp(-mode.decay * t) * Math.sin(2 * Math.PI * mode.freq * t);
      }
      const lfo = tremoloHz > 0 ? 1 - tremoloDepth * (0.5 + 0.5 * Math.sin(2 * Math.PI * tremoloHz * t)) : 1;
      out[i] = Math.max(-1, Math.min(1, s * 0.45 * lfo));
    }
    return { output: out, modes };
  }

  function mountMarimbaSynth(container) {
    if (typeof document === 'undefined' || !container) return null;
    const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    container.innerHTML = `
      <div class="mms-synth">
        <h2>Marimba &amp; Vibraphone Modal Synth</h2>
        <div class="mms-keys">${notes.map((f, i) => `<button type="button" class="mms-key" data-f="${f}">Bar ${i + 1}</button>`).join('')}</div>
      </div>
    `;
    return { synthesizeBarNote };
  }

  return { computeBarModes, synthesizeBarNote, mountMarimbaSynth };
}));
