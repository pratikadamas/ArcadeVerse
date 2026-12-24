/**
 * Bode Graphic EQ - 10-Band Graphic Equalizer with Complex Magnitude & Phase Bode Plot
 * Implements Robert Bristow-Johnson's Audio EQ Cookbook peaking and shelving biquad filters,
 * composite complex transfer function evaluation H(z) over z = exp(j*omega),
 * unwrapped phase calculation, and Web Audio API cascade with synth test sources.
 */

class BiquadCoefficients {
  /**
   * Computes Audio EQ Cookbook peaking filter coefficients
   * @param {number} f0 Center frequency in Hz
   * @param {number} dBgain Peak gain in decibels
   * @param {number} Q Quality factor
   * @param {number} Fs Sampling frequency in Hz
   */
  static peaking(f0, dBgain, Q, Fs = 48000) {
    const A = Math.pow(10, dBgain / 40);
    const omega = (2 * Math.PI * f0) / Fs;
    const alpha = Math.sin(omega) / (2 * Math.max(0.01, Q));

    const b0 = 1 + alpha * A;
    const b1 = -2 * Math.cos(omega);
    const b2 = 1 - alpha * A;
    const a0 = 1 + alpha / A;
    const a1 = -2 * Math.cos(omega);
    const a2 = 1 - alpha / A;

    return {
      b0: b0 / a0,
      b1: b1 / a0,
      b2: b2 / a0,
      a1: a1 / a0,
      a2: a2 / a0
    };
  }

  /**
   * Evaluates complex response H(e^jw) = (b0 + b1*z^-1 + b2*z^-2) / (1 + a1*z^-1 + a2*z^-2)
   * where z^-1 = cos(w) - j*sin(w), z^-2 = cos(2w) - j*sin(2w)
   */
  static evaluateResponse(coeffs, freq, Fs = 48000) {
    const w = (2 * Math.PI * freq) / Fs;
    const cosw = Math.cos(w);
    const sinw = Math.sin(w);
    const cos2w = Math.cos(2 * w);
    const sin2w = Math.sin(2 * w);

    // Numerator: b0 + b1*(cosw - j*sinw) + b2*(cos2w - j*sin2w)
    const numReal = coeffs.b0 + coeffs.b1 * cosw + coeffs.b2 * cos2w;
    const numImag = -(coeffs.b1 * sinw + coeffs.b2 * sin2w);

    // Denominator: 1 + a1*(cosw - j*sinw) + a2*(cos2w - j*sin2w)
    const denReal = 1 + coeffs.a1 * cosw + coeffs.a2 * cos2w;
    const denImag = -(coeffs.a1 * sinw + coeffs.a2 * sin2w);

    const denMagSq = denReal * denReal + denImag * denImag;
    if (denMagSq === 0) return { mag: 1, magDb: 0, phase: 0 };

    // Complex division: num / den
    const real = (numReal * denReal + numImag * denImag) / denMagSq;
    const imag = (numImag * denReal - numReal * denImag) / denMagSq;

    const mag = Math.sqrt(real * real + imag * imag);
    const magDb = 20 * Math.log10(Math.max(1e-9, mag));
    const phase = Math.atan2(imag, real); // Radians [-pi, pi]

    return { real, imag, mag, magDb, phase };
  }
}

class BodeEqualizerEngine {
  constructor(sampleRate = 48000) {
    this.sampleRate = sampleRate;
    this.frequencies = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
    this.gains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; // dB per band [-12 .. +12]
    this.q = 1.414; // Default Q for 1-octave spacing
    this.bypass = false;

    this.presets = {
      'flat': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      'vocal-presence': [-2, -2, -1, 0, 1, 3, 4, 3, 1, 0],
      'warm-bass': [5, 4, 3, 2, 1, 0, 0, -1, -2, -3],
      'telephone': [-12, -12, -10, 0, 3, 4, 2, -6, -12, -12],
      'scooped-v': [6, 4, 2, -2, -4, -4, -2, 2, 4, 6]
    };
  }

  setGain(bandIndex, db) {
    if (bandIndex >= 0 && bandIndex < this.gains.length) {
      this.gains[bandIndex] = Math.max(-15, Math.min(15, db));
    }
  }

  setQ(val) {
    this.q = Math.max(0.2, Math.min(5.0, val));
  }

  applyPreset(presetName) {
    if (this.presets[presetName]) {
      this.gains = [...this.presets[presetName]];
      return true;
    }
    return false;
  }

  getBandCoefficients(bandIndex) {
    const f0 = this.frequencies[bandIndex];
    const gain = this.bypass ? 0 : this.gains[bandIndex];
    return BiquadCoefficients.peaking(f0, gain, this.q, this.sampleRate);
  }

  getAllCoefficients() {
    return this.frequencies.map((_, i) => this.getBandCoefficients(i));
  }

  /**
   * Computes composite frequency response for cascade across N frequency points
   * @param {number[]} freqs List of frequencies to probe
   */
  computeCompositeResponse(freqs) {
    const allCoeffs = this.getAllCoefficients();
    const result = [];
    let prevPhase = 0;
    let phaseUnwrapOffset = 0;

    for (let f = 0; f < freqs.length; f++) {
      const freq = freqs[f];
      let totalMagDb = 0;
      let totalPhaseRad = 0;

      for (let i = 0; i < allCoeffs.length; i++) {
        const resp = BiquadCoefficients.evaluateResponse(allCoeffs[i], freq, this.sampleRate);
        totalMagDb += resp.magDb;
        totalPhaseRad += resp.phase;
      }

      // Unwrap phase to avoid discontinuous jumps
      if (f > 0) {
        let diff = totalPhaseRad - prevPhase;
        if (diff > Math.PI) {
          phaseUnwrapOffset -= 2 * Math.PI;
        } else if (diff < -Math.PI) {
          phaseUnwrapOffset += 2 * Math.PI;
        }
      }
      prevPhase = totalPhaseRad;
      const unwrappedPhaseRad = totalPhaseRad + phaseUnwrapOffset;
      const unwrappedPhaseDeg = (unwrappedPhaseRad * 180) / Math.PI;

      result.push({
        freq,
        magDb: totalMagDb,
        phaseDeg: unwrappedPhaseDeg
      });
    }

    return result;
  }
}

// Browser GUI & Web Audio Node Cascade
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('bode-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const engine = new BodeEqualizerEngine();
    let audioCtx = null;
    let biquadNodes = [];
    let analyserNode = null;
    let sourceNode = null;
    let isPlaying = false;
    let synthType = 'pink-noise';

    const btnPlay = document.getElementById('btn-play');
    const btnBypass = document.getElementById('btn-bypass');
    const selectSource = document.getElementById('select-source');
    const selectPreset = document.getElementById('select-preset');
    const qSlider = document.getElementById('q-slider');
    const qValueDisplay = document.getElementById('q-value');

    // Frequency probe points (logarithmic from 20Hz to 20kHz)
    const numPoints = 200;
    const probeFreqs = [];
    const minF = 20;
    const maxF = 20000;
    for (let i = 0; i < numPoints; i++) {
      const t = i / (numPoints - 1);
      probeFreqs.push(minF * Math.pow(maxF / minF, t));
    }

    function initAudio() {
      if (audioCtx) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContext();
      engine.sampleRate = audioCtx.sampleRate;

      analyserNode = audioCtx.createAnalyser();
      analyserNode.fftSize = 1024;
      analyserNode.smoothingTimeConstant = 0.8;

      biquadNodes = engine.frequencies.map((freq, idx) => {
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = engine.q;
        filter.gain.value = engine.gains[idx];
        return filter;
      });

      // Chain biquad filters in series
      for (let i = 0; i < biquadNodes.length - 1; i++) {
        biquadNodes[i].connect(biquadNodes[i + 1]);
      }
      biquadNodes[biquadNodes.length - 1].connect(analyserNode);
      analyserNode.connect(audioCtx.destination);
    }

    function syncWebAudioNodes() {
      if (!audioCtx) return;
      biquadNodes.forEach((node, idx) => {
        node.gain.setTargetAtTime(engine.bypass ? 0 : engine.gains[idx], audioCtx.currentTime, 0.02);
        node.Q.setTargetAtTime(engine.q, audioCtx.currentTime, 0.02);
      });
    }

    function createSynthSource() {
      if (!audioCtx) return;
      if (sourceNode) {
        sourceNode.stop();
        sourceNode.disconnect();
      }

      if (synthType === 'pink-noise') {
        const bufferSize = audioCtx.sampleRate * 2;
        const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
        const whiteSource = audioCtx.createBufferSource();
        whiteSource.buffer = noiseBuffer;
        whiteSource.loop = true;
        whiteSource.connect(biquadNodes[0]);
        sourceNode = whiteSource;
      } else {
        // Sawtooth pad
        const osc = audioCtx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, audioCtx.currentTime); // A2 chord drone
        const gainNode = audioCtx.createGain();
        gainNode.gain.value = 0.15;
        osc.connect(gainNode);
        gainNode.connect(biquadNodes[0]);
        sourceNode = osc;
      }

      sourceNode.start();
    }

    // Build faders
    const faderRack = document.getElementById('fader-rack');
    if (faderRack) {
      faderRack.innerHTML = '';
      engine.frequencies.forEach((freq, idx) => {
        const strip = document.createElement('div');
        strip.className = 'fader-strip';

        const label = document.createElement('span');
        label.className = 'fader-freq';
        label.textContent = freq >= 1000 ? `${freq / 1000}k` : `${freq}`;

        const sliderWrap = document.createElement('div');
        sliderWrap.className = 'fader-slider-wrap';

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '-15';
        slider.max = '15';
        slider.step = '0.5';
        slider.value = `${engine.gains[idx]}`;

        const valDisplay = document.createElement('span');
        valDisplay.className = 'fader-db-val';
        valDisplay.textContent = `${engine.gains[idx] > 0 ? '+' : ''}${engine.gains[idx]}dB`;

        slider.addEventListener('input', (e) => {
          const val = parseFloat(e.target.value);
          engine.setGain(idx, val);
          valDisplay.textContent = `${val > 0 ? '+' : ''}${val.toFixed(1)}dB`;
          syncWebAudioNodes();
          renderBode();
        });

        sliderWrap.appendChild(slider);
        strip.appendChild(label);
        strip.appendChild(sliderWrap);
        strip.appendChild(valDisplay);
        faderRack.appendChild(strip);
      });
    }

    function syncFadersToEngine() {
      const sliders = faderRack?.querySelectorAll('input[type=range]');
      const valDisplays = faderRack?.querySelectorAll('.fader-db-val');
      if (sliders && valDisplays) {
        sliders.forEach((s, idx) => {
          s.value = `${engine.gains[idx]}`;
          const val = engine.gains[idx];
          valDisplays[idx].textContent = `${val > 0 ? '+' : ''}${val.toFixed(1)}dB`;
        });
      }
    }

    btnPlay?.addEventListener('click', () => {
      initAudio();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      if (!isPlaying) {
        createSynthSource();
        isPlaying = true;
        btnPlay.classList.add('active');
        btnPlay.textContent = 'STOP TEST TONE';
      } else {
        if (sourceNode) {
          sourceNode.stop();
          sourceNode.disconnect();
          sourceNode = null;
        }
        isPlaying = false;
        btnPlay.classList.remove('active');
        btnPlay.textContent = 'PLAY TEST TONE';
      }
    });

    btnBypass?.addEventListener('click', () => {
      engine.bypass = !engine.bypass;
      btnBypass.classList.toggle('active', engine.bypass);
      btnBypass.textContent = engine.bypass ? 'EQ BYPASSED' : 'BYPASS A/B';
      syncWebAudioNodes();
      renderBode();
    });

    selectSource?.addEventListener('change', (e) => {
      synthType = e.target.value;
      if (isPlaying) createSynthSource();
    });

    selectPreset?.addEventListener('change', (e) => {
      engine.applyPreset(e.target.value);
      syncFadersToEngine();
      syncWebAudioNodes();
      renderBode();
    });

    qSlider?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      engine.setQ(val);
      if (qValueDisplay) qValueDisplay.textContent = val.toFixed(2);
      syncWebAudioNodes();
      renderBode();
    });

    function freqToX(freq, w) {
      return (Math.log10(freq / minF) / Math.log10(maxF / minF)) * w;
    }

    function dbToY(db, h) {
      // Map -18dB..+18dB to h..0
      const minDb = -18;
      const maxDb = 18;
      return h - ((db - minDb) / (maxDb - minDb)) * h;
    }

    function phaseToY(deg, h) {
      // Map -180deg..+180deg to h..0
      const minDeg = -180;
      const maxDeg = 180;
      const clamped = Math.max(minDeg, Math.min(maxDeg, deg));
      return h - ((clamped - minDeg) / (maxDeg - minDeg)) * h;
    }

    function renderBode() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Grid lines
      ctx.strokeStyle = '#1b222d';
      ctx.lineWidth = 1;

      // Log frequency vertical grid lines
      const gridFreqs = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
      ctx.font = '10px monospace';
      ctx.fillStyle = '#484f58';
      gridFreqs.forEach(f => {
        const x = freqToX(f, w);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
        ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x + 3, h - 8);
      });

      // dB horizontal grid lines
      const dBLines = [-12, -6, 0, 6, 12];
      dBLines.forEach(db => {
        const y = dbToY(db, h);
        ctx.strokeStyle = db === 0 ? '#30363d' : '#1b222d';
        ctx.lineWidth = db === 0 ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        ctx.fillText(`${db > 0 ? '+' : ''}${db}dB`, 6, y - 4);
      });

      // Live FFT spectrum overlay if active
      if (analyserNode && isPlaying) {
        const bufferLength = analyserNode.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserNode.getByteFrequencyData(dataArray);

        ctx.strokeStyle = 'rgba(46, 160, 67, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < bufferLength; i++) {
          const binFreq = (i * audioCtx.sampleRate) / (bufferLength * 2);
          if (binFreq < minF || binFreq > maxF) continue;
          const x = freqToX(binFreq, w);
          const val = dataArray[i] / 255;
          const y = h - val * (h * 0.85);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Compute transfer function response
      const response = engine.computeCompositeResponse(probeFreqs);

      // 1. Draw Phase Curve (Orange dashed)
      ctx.save();
      ctx.strokeStyle = '#f0883e';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      response.forEach((pt, idx) => {
        const x = freqToX(pt.freq, w);
        const y = phaseToY(pt.phaseDeg, h);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();

      // 2. Draw Magnitude Curve (Blue solid)
      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      response.forEach((pt, idx) => {
        const x = freqToX(pt.freq, w);
        const y = dbToY(pt.magDb, h);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // 3. Draw Interactive Handle Dots for Each Center Frequency
      engine.frequencies.forEach((freq, idx) => {
        const gain = engine.bypass ? 0 : engine.gains[idx];
        const x = freqToX(freq, w);
        const y = dbToY(gain, h);

        ctx.fillStyle = '#58a6ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      if (isPlaying) {
        requestAnimationFrame(renderBode);
      }
    }

    renderBode();
  });
}

// Export for Node unit testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BiquadCoefficients, BodeEqualizerEngine };
}

/* Issue #4384: AudioContext Lifecycle Suspend & ARCADEVERSE_TEARDOWN Cleanup */
(function initAudioLifecycle_4384() {
  const contexts = new Set();
  function register(ctx) { if (ctx) contexts.add(ctx); return ctx; }
  function suspendAll() {
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state === "running" && typeof ctx.suspend === "function") {
        try { ctx.suspend(); } catch (_) {}
      }
    });
  }
  function closeAll() {
    contexts.forEach(function (ctx) {
      if (ctx && ctx.state !== "closed" && typeof ctx.close === "function") {
        try { ctx.close(); } catch (_) {}
      }
    });
    contexts.clear();
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", function () { if (document.hidden) suspendAll(); });
  }
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", function (event) {
      if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") closeAll();
    });
  }
  if (typeof globalThis !== "undefined") {
    globalThis.__avAudioLifecycle_4384 = { register, suspendAll, closeAll };
  }
})();
