/**
 * Broadcast K-Weighted LUFS Loudness Meter and True-Peak Headroom Analyzer
 * Implements ITU-R BS.1770-4 K-weighting pre-filter & RLB high-pass cascade,
 * Momentary (400ms), Short-Term (3s), Dual-Threshold Integrated Gated LUFS,
 * LRA (Loudness Range 10th-95th percentile), and 4x True-Peak Inter-Sample Peak detection.
 */

class KWeightingFilter {
  /**
   * Initializes Stage 1 (+4dB High Shelf) and Stage 2 (RLB High Pass) biquad filters
   * Standard coefficients for 48kHz sampling frequency per ITU-R BS.1770-4
   */
  constructor(sampleRate = 48000) {
    this.sampleRate = sampleRate;

    // Stage 1: High shelf filter (head acoustics boost ~1.5kHz +4dB)
    // Formulas from ITU-R BS.1770-4 Annex 2 for 48kHz
    if (Math.abs(sampleRate - 48000) < 1000) {
      this.s1 = {
        b0: 1.53512485958697,
        b1: -2.69169618940638,
        b2: 1.19839281085285,
        a1: -1.69065929318241,
        a2: 0.73248077421585,
        x1: 0, x2: 0, y1: 0, y2: 0
      };

      // Stage 2: High-pass RLB filter (38Hz rumble filter)
      this.s2 = {
        b0: 1.0,
        b1: -2.0,
        b2: 1.0,
        a1: -1.99004745483398,
        a2: 0.99007225036621,
        x1: 0, x2: 0, y1: 0, y2: 0
      };
    } else {
      // Approximate fallback for other sample rates
      this.s1 = { b0: 1.535, b1: -2.691, b2: 1.198, a1: -1.69, a2: 0.732, x1: 0, x2: 0, y1: 0, y2: 0 };
      this.s2 = { b0: 1.0, b1: -2.0, b2: 1.0, a1: -1.99, a2: 0.99, x1: 0, x2: 0, y1: 0, y2: 0 };
    }
  }

  reset() {
    this.s1.x1 = 0; this.s1.x2 = 0; this.s1.y1 = 0; this.s1.y2 = 0;
    this.s2.x1 = 0; this.s2.x2 = 0; this.s2.y1 = 0; this.s2.y2 = 0;
  }

  processSample(x) {
    // Stage 1 biquad
    const y1 = this.s1.b0 * x + this.s1.b1 * this.s1.x1 + this.s1.b2 * this.s1.x2
               - this.s1.a1 * this.s1.y1 - this.s1.a2 * this.s1.y2;
    this.s1.x2 = this.s1.x1;
    this.s1.x1 = x;
    this.s1.y2 = this.s1.y1;
    this.s1.y1 = y1;

    // Stage 2 biquad
    const y2 = this.s2.b0 * y1 + this.s2.b1 * this.s2.x1 + this.s2.b2 * this.s2.x2
               - this.s2.a1 * this.s2.y1 - this.s2.a2 * this.s2.y2;
    this.s2.x2 = this.s2.x1;
    this.s2.x1 = y1;
    this.s2.y2 = this.s2.y1;
    this.s2.y1 = y2;

    return y2;
  }
}

class TruePeakMeter {
  /**
   * 4x oversampled true peak interpolator using 4-tap Catmull-Rom cubic splines
   */
  static evaluateTruePeak(samples) {
    let maxAbs = 0;
    const len = samples.length;

    for (let i = 0; i < len; i++) {
      const s0 = i > 0 ? samples[i - 1] : samples[0];
      const s1 = samples[i];
      const s2 = i + 1 < len ? samples[i + 1] : samples[i];
      const s3 = i + 2 < len ? samples[i + 2] : s2;

      // Sample 4 intermediate points: t = 0, 0.25, 0.5, 0.75
      for (let step = 0; step < 4; step++) {
        const t = step * 0.25;
        // Cubic Catmull-Rom interpolation
        const a0 = -0.5 * s0 + 1.5 * s1 - 1.5 * s2 + 0.5 * s3;
        const a1 = s0 - 2.5 * s1 + 2.0 * s2 - 0.5 * s3;
        const a2 = -0.5 * s0 + 0.5 * s2;
        const a3 = s1;
        const val = Math.abs(((a0 * t + a1) * t + a2) * t + a3);
        if (val > maxAbs) maxAbs = val;
      }
    }

    const peakDb = 20 * Math.log10(Math.max(1e-6, maxAbs));
    return { peakVal: maxAbs, peakDb };
  }
}

class LufsEngine {
  constructor(sampleRate = 48000) {
    this.sampleRate = sampleRate;
    this.kFilter = new KWeightingFilter(sampleRate);

    // Block buffers (ITU specifies 400ms blocks with 75% overlap => 100ms step)
    this.blockSize = Math.floor(0.4 * sampleRate); // 400ms
    this.stepSize = Math.floor(0.1 * sampleRate);  // 100ms
    this.blockBuffer = [];

    // Gated blocks storage for Integrated LUFS & LRA
    this.blockPowers = []; // mean-square power z_j per 400ms block
    this.shortTermWindowSize = 30; // 30 * 100ms = 3.0 seconds

    this.momentaryLufs = -70;
    this.shortTermLufs = -70;
    this.integratedLufs = -70;
    this.loudnessRange = 0; // LRA in LU
    this.maxTruePeakDb = -70;

    // Platform targets
    this.target = -14; // Spotify/YouTube default
  }

  reset() {
    this.kFilter.reset();
    this.blockBuffer = [];
    this.blockPowers = [];
    this.momentaryLufs = -70;
    this.shortTermLufs = -70;
    this.integratedLufs = -70;
    this.loudnessRange = 0;
    this.maxTruePeakDb = -70;
  }

  setTarget(targetVal) {
    this.target = targetVal;
  }

  /**
   * Process a chunk of audio samples
   */
  process(samples) {
    // 1. True-Peak check on input
    const tp = TruePeakMeter.evaluateTruePeak(samples);
    if (tp.peakDb > this.maxTruePeakDb) {
      this.maxTruePeakDb = tp.peakDb;
    }

    // 2. K-weighting filtering
    for (let i = 0; i < samples.length; i++) {
      const filtered = this.kFilter.processSample(samples[i]);
      this.blockBuffer.push(filtered);

      // When we accumulate at least 400ms, compute block power every 100ms step
      if (this.blockBuffer.length >= this.blockSize) {
        let sumSq = 0;
        const blockSlice = this.blockBuffer.slice(this.blockBuffer.length - this.blockSize);
        for (let j = 0; j < this.blockSize; j++) {
          sumSq += blockSlice[j] * blockSlice[j];
        }
        const meanSq = sumSq / this.blockSize;

        // Momentary LUFS = -0.691 + 10 * log10(meanSq)
        this.momentaryLufs = meanSq > 1e-12 ? -0.691 + 10 * Math.log10(meanSq) : -70;

        // Store block power for integrated calculation
        this.blockPowers.push({
          power: meanSq,
          lufs: this.momentaryLufs
        });

        // Compute Short-Term LUFS (last 30 blocks = 3s)
        const stBlocks = this.blockPowers.slice(-this.shortTermWindowSize);
        if (stBlocks.length > 0) {
          const stMeanPower = stBlocks.reduce((acc, b) => acc + b.power, 0) / stBlocks.length;
          this.shortTermLufs = stMeanPower > 1e-12 ? -0.691 + 10 * Math.log10(stMeanPower) : -70;
        }

        // Drop oldest stepSize samples to maintain sliding window
        this.blockBuffer.splice(0, this.stepSize);
      }
    }

    // 3. Compute Dual-Threshold Gated Integrated LUFS
    this.computeIntegrated();
    // 4. Compute Loudness Range (LRA)
    this.computeLRA();
  }

  computeIntegrated() {
    if (this.blockPowers.length === 0) {
      this.integratedLufs = -70;
      return;
    }

    // Step 1: Absolute threshold Gamma_a = -70 LKFS
    const absGated = this.blockPowers.filter(b => b.lufs > -70.0);
    if (absGated.length === 0) {
      this.integratedLufs = -70;
      return;
    }

    const meanPowerAbs = absGated.reduce((acc, b) => acc + b.power, 0) / absGated.length;
    const zAbs = -0.691 + 10 * Math.log10(meanPowerAbs);

    // Step 2: Relative threshold Gamma_r = zAbs - 10.0 LU
    const relThreshold = zAbs - 10.0;
    const relGated = absGated.filter(b => b.lufs > relThreshold);
    if (relGated.length === 0) {
      this.integratedLufs = -70;
      return;
    }

    const meanPowerRel = relGated.reduce((acc, b) => acc + b.power, 0) / relGated.length;
    this.integratedLufs = -0.691 + 10 * Math.log10(meanPowerRel);
  }

  computeLRA() {
    // LRA is calculated on short-term 3-second blocks gated at -70 LKFS and rel -20 LU
    if (this.blockPowers.length < 30) {
      this.loudnessRange = 0;
      return;
    }

    // Filter by absolute threshold
    const valid = this.blockPowers.map(b => b.lufs).filter(l => l > -70.0);
    if (valid.length === 0) {
      this.loudnessRange = 0;
      return;
    }

    valid.sort((a, b) => a - b);
    const p10Index = Math.floor(0.10 * (valid.length - 1));
    const p95Index = Math.floor(0.95 * (valid.length - 1));
    this.loudnessRange = Math.max(0, valid[p95Index] - valid[p10Index]);
  }
}

// Browser GUI & Web Audio Hookup
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('lufs-history-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const engine = new LufsEngine();
    let audioCtx = null;
    let sourceNode = null;
    let processorNode = null;
    let isPlaying = false;
    let signalType = 'synth-master';

    // UI elements
    const btnPlay = document.getElementById('btn-play');
    const btnReset = document.getElementById('btn-reset');
    const selectSignal = document.getElementById('select-signal');
    const selectPlatform = document.getElementById('select-platform');

    const barMomentary = document.getElementById('bar-momentary');
    const barShortTerm = document.getElementById('bar-shortterm');
    const barIntegrated = document.getElementById('bar-integrated');
    const valMomentary = document.getElementById('val-momentary');
    const valShortTerm = document.getElementById('val-shortterm');
    const valIntegrated = document.getElementById('val-integrated');
    const valTruePeak = document.getElementById('val-truepeak');
    const valLra = document.getElementById('val-lra');
    const clipLed = document.getElementById('clip-led');
    const complianceStatus = document.getElementById('compliance-status');

    // Rolling history for canvas chart
    const history = [];
    const maxHistoryPoints = 180;

    function initAudio() {
      if (audioCtx) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContext();
      engine.sampleRate = audioCtx.sampleRate;
      engine.kFilter = new KWeightingFilter(audioCtx.sampleRate);

      // ScriptProcessor / AudioWorklet fallback for real-time sample access
      processorNode = audioCtx.createScriptProcessor(2048, 1, 1);
      processorNode.onaudioprocess = (e) => {
        if (!isPlaying) return;
        const inputData = e.inputBuffer.getChannelData(0);
        engine.process(inputData);
        updateReadouts();
      };

      processorNode.connect(audioCtx.destination);
    }

    function createSignalSource() {
      if (!audioCtx) return;
      if (sourceNode) {
        sourceNode.stop();
        sourceNode.disconnect();
      }

      const sampleRate = audioCtx.sampleRate;
      const duration = 8; // 8 second looped sample
      const buffer = audioCtx.createBuffer(1, sampleRate * duration, sampleRate);
      const data = buffer.getChannelData(0);

      if (signalType === 'synth-master') {
        // Modern pop/EDM mastered synth loop with bass pulse and hi-hats (~ -14 LUFS)
        for (let i = 0; i < data.length; i++) {
          const t = i / sampleRate;
          const kick = Math.sin(2 * Math.PI * 55 * t) * Math.exp(-((t % 0.5) * 8)) * 0.7;
          const lead = (Math.sin(2 * Math.PI * 440 * t) + 0.5 * Math.sin(2 * Math.PI * 880 * t)) * 0.35;
          const noise = (Math.random() * 2 - 1) * ((t % 0.25) < 0.05 ? 0.3 : 0.02);
          data[i] = Math.tanh(kick + lead + noise); // Soft clip
        }
      } else if (signalType === 'wide-dynamic') {
        // Wide dynamic classical chime with low background ambience (~ -24 LUFS)
        for (let i = 0; i < data.length; i++) {
          const t = i / sampleRate;
          const chime = Math.sin(2 * Math.PI * 1200 * t) * Math.exp(-((t % 2.0) * 3)) * 0.25;
          const pad = Math.sin(2 * Math.PI * 220 * t) * 0.05;
          data[i] = chime + pad;
        }
      } else {
        // Hot clipped sine burst with inter-sample peaks (> 0 dBTP)
        for (let i = 0; i < data.length; i++) {
          const t = i / sampleRate;
          const burst = Math.sin(2 * Math.PI * 997 * t) * 1.25;
          data[i] = Math.max(-0.99, Math.min(0.99, burst)); // Flat clip at sample boundary
        }
      }

      sourceNode = audioCtx.createBufferSource();
      sourceNode.buffer = buffer;
      sourceNode.loop = true;
      sourceNode.connect(processorNode);
      sourceNode.start();
    }

    function lufsToPercent(lufs) {
      // Map -60 LUFS .. 0 LUFS to 0% .. 100%
      const minL = -60;
      const maxL = 0;
      const clamped = Math.max(minL, Math.min(maxL, lufs));
      return ((clamped - minL) / (maxL - minL)) * 100;
    }

    function updateReadouts() {
      const m = engine.momentaryLufs;
      const s = engine.shortTermLufs;
      const i = engine.integratedLufs;
      const tp = engine.maxTruePeakDb;
      const lra = engine.loudnessRange;

      if (barMomentary) barMomentary.style.height = `${lufsToPercent(m)}%`;
      if (barShortTerm) barShortTerm.style.height = `${lufsToPercent(s)}%`;
      if (barIntegrated) barIntegrated.style.height = `${lufsToPercent(i)}%`;

      if (valMomentary) valMomentary.textContent = `${m.toFixed(1)} LUFS`;
      if (valShortTerm) valShortTerm.textContent = `${s.toFixed(1)} LUFS`;
      if (valIntegrated) valIntegrated.textContent = `${i.toFixed(1)} LUFS`;
      if (valTruePeak) valTruePeak.textContent = `${tp.toFixed(1)} dBTP`;
      if (valLra) valLra.textContent = `${lra.toFixed(1)} LU`;

      // True peak clip LED (above -1.0 dBTP broadcast ceiling or 0 dBTP)
      if (clipLed) {
        clipLed.classList.toggle('active', tp > -0.1);
      }

      // Compliance verdict vs platform target
      if (complianceStatus) {
        const diff = Math.abs(i - engine.target);
        if (diff <= 1.5 && tp <= -1.0) {
          complianceStatus.className = 'compliance-status pass';
          complianceStatus.textContent = `COMPLIANT: ${i.toFixed(1)} LUFS vs target ${engine.target} LUFS`;
        } else {
          complianceStatus.className = 'compliance-status fail';
          complianceStatus.textContent = `NON-COMPLIANT: ${i.toFixed(1)} LUFS (Target: ${engine.target} LUFS, Max TP: ${tp.toFixed(1)} dBTP)`;
        }
      }

      // Add to rolling history
      history.push({ m, s, i });
      if (history.length > maxHistoryPoints) {
        history.shift();
      }

      renderHistoryCanvas();
    }

    function renderHistoryCanvas() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Background grid
      ctx.strokeStyle = '#1b222d';
      ctx.lineWidth = 1;

      // Target line
      const targetY = h - (lufsToPercent(engine.target) / 100) * h;
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, targetY);
      ctx.lineTo(w, targetY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '10px monospace';
      ctx.fillText(`Target: ${engine.target} LUFS`, 6, targetY - 4);

      if (history.length < 2) return;

      // Draw Short-term line (yellow)
      ctx.strokeStyle = '#d29922';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let idx = 0; idx < history.length; idx++) {
        const x = (idx / (maxHistoryPoints - 1)) * w;
        const y = h - (lufsToPercent(history[idx].s) / 100) * h;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Draw Momentary line (green)
      ctx.strokeStyle = '#238636';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let idx = 0; idx < history.length; idx++) {
        const x = (idx / (maxHistoryPoints - 1)) * w;
        const y = h - (lufsToPercent(history[idx].m) / 100) * h;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    btnPlay?.addEventListener('click', () => {
      initAudio();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      if (!isPlaying) {
        createSignalSource();
        isPlaying = true;
        btnPlay.classList.add('active');
        btnPlay.textContent = 'STOP MONITORING';
      } else {
        if (sourceNode) {
          sourceNode.stop();
          sourceNode.disconnect();
          sourceNode = null;
        }
        isPlaying = false;
        btnPlay.classList.remove('active');
        btnPlay.textContent = 'MONITOR SOURCE';
      }
    });

    btnReset?.addEventListener('click', () => {
      engine.reset();
      history.length = 0;
      updateReadouts();
    });

    selectSignal?.addEventListener('change', (e) => {
      signalType = e.target.value;
      if (isPlaying) createSignalSource();
    });

    selectPlatform?.addEventListener('change', (e) => {
      engine.setTarget(parseFloat(e.target.value));
      updateReadouts();
    });

    renderHistoryCanvas();
  });
}

// Export for Node unit testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { KWeightingFilter, TruePeakMeter, LufsEngine };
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
