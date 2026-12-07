/**
 * Real-Time YIN Fundamental-Pitch Tracker & Intonation Cent-Meter (#2385)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.YinPitchTracker = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function detectPitchYIN(buffer, sampleRate = 44100, threshold = 0.15) {
    const half = Math.floor(buffer.length / 2);
    const yin = new Float32Array(half);

    for (let tau = 0; tau < half; tau++) {
      let sum = 0;
      for (let i = 0; i < half; i++) {
        const d = buffer[i] - buffer[i + tau];
        sum += d * d;
      }
      yin[tau] = sum;
    }

    yin[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau < half; tau++) {
      runningSum += yin[tau];
      yin[tau] = runningSum > 0 ? (yin[tau] * tau) / runningSum : 1;
    }

    let tauEstimate = -1;
    for (let tau = 2; tau < half; tau++) {
      if (yin[tau] < threshold) {
        while (tau + 1 < half && yin[tau + 1] < yin[tau]) tau++;
        tauEstimate = tau;
        break;
      }
    }
    if (tauEstimate === -1) return { freqHz: 0, confidence: 0, cents: 0, note: '--' };

    let betterTau = tauEstimate;
    if (tauEstimate > 0 && tauEstimate < half - 1) {
      const s0 = yin[tauEstimate - 1];
      const s1 = yin[tauEstimate];
      const s2 = yin[tauEstimate + 1];
      const denom = 2 * (2 * s1 - s2 - s0);
      if (Math.abs(denom) > 1e-9) betterTau += (s2 - s0) / denom;
    }

    const freqHz = sampleRate / betterTau;
    const midi = 69 + 12 * Math.log2(freqHz / 440);
    const nearestMidi = Math.round(midi);
    const cents = (midi - nearestMidi) * 100;
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const note = `${names[((nearestMidi % 12) + 12) % 12]}${Math.floor(nearestMidi / 12) - 1}`;
    return { freqHz, confidence: 1 - yin[tauEstimate], cents, note };
  }

  function mountYinPitchTracker(container) {
    if (typeof document === 'undefined' || !container) return null;
    const sr = 44100;
    const buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i++) buf[i] = Math.sin((2 * Math.PI * 440 * i) / sr);
    const res = detectPitchYIN(buf, sr);
    container.innerHTML = `<div class="yin-tracker"><h2>YIN Pitch Tracker</h2><p>Detected: ${res.freqHz.toFixed(2)} Hz (${res.note}, ${res.cents.toFixed(1)} cents)</p></div>`;
    return { res };
  }

  return { detectPitchYIN, mountYinPitchTracker };
}));
