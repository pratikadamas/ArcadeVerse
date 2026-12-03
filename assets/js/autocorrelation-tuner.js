/**
 * assets/js/autocorrelation-tuner.js
 * Real-Time Autocorrelation Pitch Chromatic Tuner & Harmonic Scope Engine
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AutocorrelationTuner = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const NOTE_STRINGS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // Convert Hz to nearest MIDI note, note name, and cents deviation (-50 to +50)
  function frequencyToPitchDetails(freq) {
    if (!freq || freq <= 0) {
      return { noteName: '--', midiNote: 0, cents: 0, freq: 0 };
    }
    // 69 + 12 * log2(freq / 440)
    const midiExact = 69 + 12 * (Math.log(freq / 440) / Math.LN2);
    const midiNote = Math.round(midiExact);
    const cents = Math.round((midiExact - midiNote) * 100);

    const name = NOTE_STRINGS[midiNote % 12];
    const octave = Math.floor(midiNote / 12) - 1;
    const noteName = `${name}${octave}`;

    return {
      noteName,
      midiNote,
      cents: Math.max(-50, Math.min(50, cents)),
      freq
    };
  }

  // Pure JS Normalized Square Difference Function (YIN-style) with Parabolic Interpolation & Silence Gating
  function detectPitch(float32Samples, sampleRate, rmsThreshold = 0.01) {
    const size = float32Samples.length;
    let sumSq = 0;
    for (let i = 0; i < size; i++) {
      sumSq += float32Samples[i] * float32Samples[i];
    }
    const rms = Math.sqrt(sumSq / size);
    if (rms < rmsThreshold) {
      return -1; // Silence gate
    }

    // Search range: 60Hz to 1500Hz
    const minPeriod = Math.floor(sampleRate / 1500);
    const maxPeriod = Math.min(Math.floor(sampleRate / 60), Math.floor(size / 2));

    const diff = new Float32Array(maxPeriod + 1);
    for (let lag = 1; lag <= maxPeriod; lag++) {
      let sum = 0;
      for (let i = 0; i < size - lag; i++) {
        const delta = float32Samples[i] - float32Samples[i + lag];
        sum += delta * delta;
      }
      diff[lag] = sum;
    }

    // Find the first pronounced local minimum
    let bestLag = -1;
    for (let lag = minPeriod; lag < maxPeriod - 1; lag++) {
      if (diff[lag] < diff[lag - 1] && diff[lag] < diff[lag + 1]) {
        bestLag = lag;
        break;
      }
    }

    if (bestLag === -1) return -1;

    // Parabolic interpolation for sub-sample precision
    const y1 = diff[bestLag - 1];
    const y2 = diff[bestLag];
    const y3 = diff[bestLag + 1];
    const denom = 2 * (y1 - 2 * y2 + y3);
    const delta = denom !== 0 ? (y1 - y3) / denom : 0;
    const finePeriod = bestLag + (Math.abs(delta) < 1 ? delta : 0);

    return sampleRate / finePeriod;
  }

  class TunerEngine {
    constructor() {
      this.audioCtx = null;
      this.analyser = null;
      this.mediaStream = null;
      this.testOsc = null;
      this.testGain = null;
      this.sourceNode = null;
      this.isRunning = false;
      this.mode = 'generator'; // 'generator' or 'mic'
      this.currentFreq = 440.0;
    }

    initAudio() {
      if (typeof window === 'undefined') return;
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) return;

      if (!this.audioCtx) {
        this.audioCtx = new AudioCtxClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      if (!this.analyser) {
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 2048;
      }
    }

    startGeneratorMode(freq = 440) {
      this.initAudio();
      if (!this.audioCtx) return;
      this.stop();

      this.mode = 'generator';
      this.currentFreq = freq;

      this.testOsc = this.audioCtx.createOscillator();
      this.testGain = this.audioCtx.createGain();

      this.testOsc.type = 'sine';
      this.testOsc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);

      this.testGain.gain.setValueAtTime(0.3, this.audioCtx.currentTime);

      this.testOsc.connect(this.testGain);
      this.testGain.connect(this.analyser);
      this.testGain.connect(this.audioCtx.destination);

      this.testOsc.start();
      this.isRunning = true;
    }

    async startMicMode() {
      this.initAudio();
      if (!this.audioCtx || typeof navigator === 'undefined' || !navigator.mediaDevices) return false;
      this.stop();

      try {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        this.sourceNode = this.audioCtx.createMediaStreamSource(this.mediaStream);
        this.sourceNode.connect(this.analyser);
        this.mode = 'mic';
        this.isRunning = true;
        return true;
      } catch (err) {
        console.warn('Microphone permission denied, falling back to generator mode:', err);
        this.startGeneratorMode(440);
        return false;
      }
    }

    getPitchReading() {
      if (!this.analyser || !this.audioCtx) return frequencyToPitchDetails(0);
      const buffer = new Float32Array(this.analyser.fftSize);
      this.analyser.getFloatTimeDomainData(buffer);
      const detectedFreq = detectPitch(buffer, this.audioCtx.sampleRate);
      return frequencyToPitchDetails(detectedFreq > 0 ? detectedFreq : 0);
    }

    stop() {
      this.isRunning = false;
      if (this.testOsc) {
        try { this.testOsc.stop(); this.testOsc.disconnect(); } catch (e) {}
        this.testOsc = null;
      }
      if (this.testGain) {
        try { this.testGain.disconnect(); } catch (e) {}
        this.testGain = null;
      }
      if (this.mediaStream) {
        this.mediaStream.getTracks().forEach(t => t.stop());
        this.mediaStream = null;
      }
      if (this.sourceNode) {
        try { this.sourceNode.disconnect(); } catch (e) {}
        this.sourceNode = null;
      }
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="autocorrelation-tuner-workbench">
        <div class="act-header">
          <div class="act-title">Autocorrelation Pitch Chromatic Tuner</div>
        </div>
        <div class="act-display-card">
          <div class="act-note-badge" id="act-note-readout">--</div>
          <canvas id="act-gauge" width="400" height="120" class="act-gauge-canvas"></canvas>
          <div class="act-readout-row">
            <div class="act-readout-item">Freq: <span id="act-freq-readout">0.0 Hz</span></div>
            <div class="act-readout-item">Cents: <span id="act-cents-readout">0c</span></div>
            <div class="act-readout-item">Status: <span id="act-status-readout">Waiting</span></div>
          </div>
        </div>
        <div class="act-controls-card">
          <div style="font-size:0.85rem; text-transform:uppercase; color:var(--act-accent); font-weight:600;">
            Input Source Selection
          </div>
          <div class="act-btn-row">
            <button class="act-btn act-btn-primary" id="act-btn-tone-a4">Play A4 (440Hz)</button>
            <button class="act-btn" id="act-btn-tone-c4">Play C4 (261Hz)</button>
            <button class="act-btn" id="act-btn-tone-e4">Play E4 (329Hz)</button>
            <button class="act-btn" id="act-btn-mic">Use Microphone</button>
            <button class="act-btn" id="act-btn-stop">Mute / Stop</button>
          </div>
        </div>
      </div>
    `;

    const noteEl = container.querySelector('#act-note-readout');
    const freqEl = container.querySelector('#act-freq-readout');
    const centsEl = container.querySelector('#act-cents-readout');
    const statusEl = container.querySelector('#act-status-readout');
    const gaugeCanvas = container.querySelector('#act-gauge');
    const gaugeCtx = gaugeCanvas.getContext('2d');

    const btnA4 = container.querySelector('#act-btn-tone-a4');
    const btnC4 = container.querySelector('#act-btn-tone-c4');
    const btnE4 = container.querySelector('#act-btn-tone-e4');
    const btnMic = container.querySelector('#act-btn-mic');
    const btnStop = container.querySelector('#act-btn-stop');

    const engine = new TunerEngine();
    let animId = null;

    function drawGauge(cents, inTune) {
      gaugeCtx.clearRect(0, 0, gaugeCanvas.width, gaugeCanvas.height);

      const cx = gaugeCanvas.width / 2;
      const cy = gaugeCanvas.height - 20;
      const rad = 80;

      // Draw arc (-50c to +50c)
      gaugeCtx.strokeStyle = '#30363d';
      gaugeCtx.lineWidth = 6;
      gaugeCtx.beginPath();
      gaugeCtx.arc(cx, cy, rad, Math.PI * 1.15, Math.PI * 1.85);
      gaugeCtx.stroke();

      // In-tune center target zone (+- 5 cents)
      gaugeCtx.strokeStyle = 'rgba(34, 197, 94, 0.4)';
      gaugeCtx.lineWidth = 8;
      gaugeCtx.beginPath();
      gaugeCtx.arc(cx, cy, rad, Math.PI * 1.45, Math.PI * 1.55);
      gaugeCtx.stroke();

      // Needle angle: -50c -> 1.15 PI, 0c -> 1.5 PI, +50c -> 1.85 PI
      const normCents = Math.max(-50, Math.min(50, cents));
      const needleAngle = Math.PI * 1.5 + (normCents / 50) * (Math.PI * 0.35);

      gaugeCtx.strokeStyle = inTune ? '#22c55e' : (cents < 0 ? '#3b82f6' : '#ef4444');
      gaugeCtx.lineWidth = 3;
      gaugeCtx.beginPath();
      gaugeCtx.moveTo(cx, cy);
      gaugeCtx.lineTo(cx + Math.cos(needleAngle) * (rad + 10), cy + Math.sin(needleAngle) * (rad + 10));
      gaugeCtx.stroke();

      // Needle hub dot
      gaugeCtx.fillStyle = inTune ? '#22c55e' : '#f0f6fc';
      gaugeCtx.beginPath();
      gaugeCtx.arc(cx, cy, 5, 0, Math.PI * 2);
      gaugeCtx.fill();
    }

    function loop() {
      if (engine.isRunning) {
        const reading = engine.getPitchReading();
        if (reading.freq > 0) {
          noteEl.textContent = reading.noteName;
          freqEl.textContent = `${reading.freq.toFixed(1)} Hz`;
          centsEl.textContent = `${reading.cents > 0 ? '+' : ''}${reading.cents}c`;

          const inTune = Math.abs(reading.cents) <= 5;
          if (inTune) {
            noteEl.classList.add('in-tune');
            statusEl.textContent = 'In Tune!';
            statusEl.style.color = '#22c55e';
          } else {
            noteEl.classList.remove('in-tune');
            statusEl.textContent = reading.cents < 0 ? 'Flat' : 'Sharp';
            statusEl.style.color = reading.cents < 0 ? '#3b82f6' : '#ef4444';
          }

          drawGauge(reading.cents, inTune);
        } else {
          noteEl.textContent = '--';
          noteEl.classList.remove('in-tune');
          statusEl.textContent = 'Listening...';
          statusEl.style.color = '#8b949e';
          drawGauge(0, false);
        }
      }
      animId = requestAnimationFrame(loop);
    }

    btnA4.addEventListener('click', () => engine.startGeneratorMode(440));
    btnC4.addEventListener('click', () => engine.startGeneratorMode(261.63));
    btnE4.addEventListener('click', () => engine.startGeneratorMode(329.63));
    btnMic.addEventListener('click', () => engine.startMicMode());
    btnStop.addEventListener('click', () => {
      engine.stop();
      noteEl.textContent = '--';
      statusEl.textContent = 'Muted';
      drawGauge(0, false);
    });

    drawGauge(0, false);
    animId = requestAnimationFrame(loop);

    return {
      engine,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
        engine.stop();
      }
    };
  }

  return {
    frequencyToPitchDetails,
    detectPitch,
    TunerEngine,
    initWorkbench
  };
});
