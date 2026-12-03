/**
 * Real-Time LPC Formant Vocal Tract & Vowel Formant Synthesizer Engine
 * Pure Vanilla JS + Web Audio API. Zero external libs. Zero emojis.
 */

// Standard IPA vowel formant reference tables (Male / Generic Voice in Hz)
const VOWEL_PRESETS = {
  i: { name: '/i/ (see)',   f1: 280,  f2: 2250, f3: 2890, bw1: 50, bw2: 90,  bw3: 120 },
  e: { name: '/e/ (bed)',   f1: 530,  f2: 1840, f3: 2480, bw1: 60, bw2: 90,  bw3: 130 },
  a: { name: '/a/ (father)',f1: 730,  f2: 1090, f3: 2440, bw1: 80, bw2: 80,  bw3: 140 },
  o: { name: '/o/ (boat)',  f1: 570,  f2: 840,  f3: 2410, bw1: 70, bw2: 80,  bw3: 130 },
  u: { name: '/u/ (boot)',  f1: 300,  f2: 870,  f3: 2240, bw1: 50, bw2: 80,  bw3: 110 }
};

// 2D Vowel Trapezoid coordinates normalized [0..1]
// X: front (0: back /u, o/ -> 1: front /i, e/)
// Y: open/low (0: close/high /i, u/ -> 1: open/low /a/)
const VOWEL_COORDINATES = {
  i: { x: 1.0, y: 0.0 },
  e: { x: 0.8, y: 0.45 },
  a: { x: 0.5, y: 1.0 },
  o: { x: 0.2, y: 0.55 },
  u: { x: 0.0, y: 0.0 }
};

class FormantVocalEngine {
  constructor() {
    this.pitch = 130; // Fundamental glottal frequency F0 (Hz)
    this.vibratoRate = 5.5; // Hz
    this.vibratoDepth = 6.0; // semitone cents / Hz
    this.breathiness = 0.08; // noise mix [0..1]
    
    // Current interpolated formants
    this.formants = {
      f1: 500,
      f2: 1500,
      f3: 2500,
      q1: 10,
      q2: 15,
      q3: 18
    };

    this.currentPadX = 0.5;
    this.currentPadY = 0.5;
    this.interpolateFormants(this.currentPadX, this.currentPadY);
  }

  // Bilinear/Inverse-distance weighting interpolation across 2D vowel space
  interpolateFormants(x, y) {
    this.currentPadX = Math.max(0, Math.min(1, x));
    this.currentPadY = Math.max(0, Math.min(1, y));

    let totalWeight = 0;
    let sumF1 = 0;
    let sumF2 = 0;
    let sumF3 = 0;
    let sumBw1 = 0;
    let sumBw2 = 0;
    let sumBw3 = 0;

    const keys = Object.keys(VOWEL_PRESETS);
    for (const key of keys) {
      const coord = VOWEL_COORDINATES[key];
      const preset = VOWEL_PRESETS[key];
      const dist = Math.hypot(this.currentPadX - coord.x, this.currentPadY - coord.y);
      // Inverse distance weighting with small epsilon
      const weight = 1 / Math.pow(dist + 0.08, 2.5);

      totalWeight += weight;
      sumF1 += preset.f1 * weight;
      sumF2 += preset.f2 * weight;
      sumF3 += preset.f3 * weight;
      sumBw1 += preset.bw1 * weight;
      sumBw2 += preset.bw2 * weight;
      sumBw3 += preset.bw3 * weight;
    }

    const f1 = sumF1 / totalWeight;
    const f2 = sumF2 / totalWeight;
    const f3 = sumF3 / totalWeight;
    const bw1 = sumBw1 / totalWeight;
    const bw2 = sumBw2 / totalWeight;
    const bw3 = sumBw3 / totalWeight;

    // Quality factor Q = CenterFrequency / Bandwidth
    // Enforce reasonable resonant bounds for acoustic stability
    this.formants.f1 = Math.max(200, Math.min(1000, f1));
    this.formants.f2 = Math.max(600, Math.min(2600, f2));
    this.formants.f3 = Math.max(1800, Math.min(3500, f3));
    this.formants.q1 = Math.max(4, Math.min(30, this.formants.f1 / bw1));
    this.formants.q2 = Math.max(6, Math.min(35, this.formants.f2 / bw2));
    this.formants.q3 = Math.max(8, Math.min(40, this.formants.f3 / bw3));

    return { ...this.formants };
  }

  // Calculate composite transfer spectral magnitude (dB) at a given frequency
  getSpectralMagnitudeDb(freq) {
    const calcBiquadMag = (f0, q) => {
      // 2nd-order bandpass resonator approximation
      const delta = (freq - f0) / (f0 / (2 * q));
      return 1 / Math.sqrt(1 + delta * delta);
    };

    const mag1 = calcBiquadMag(this.formants.f1, this.formants.q1);
    const mag2 = calcBiquadMag(this.formants.f2, this.formants.q2) * 0.7;
    const mag3 = calcBiquadMag(this.formants.f3, this.formants.q3) * 0.4;
    
    const compositeMag = Math.max(1e-4, mag1 + mag2 + mag3);
    return 20 * Math.log10(compositeMag);
  }
}

class FormantVocalStudio {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.engine = new FormantVocalEngine();
    this.audioCtx = null;
    this.isPlaying = false;
    this.isDragging = false;

    // Audio Nodes
    this.glottalOsc = null;
    this.vibratoOsc = null;
    this.vibratoGain = null;
    this.noiseSource = null;
    this.noiseGain = null;
    this.voiceGain = null;
    this.f1Filter = null;
    this.f2Filter = null;
    this.f3Filter = null;
    this.masterGain = null;

    if (this.container) {
      this.initUI();
    }
  }

  initUI() {
    this.container.innerHTML = `
      <div class="formant-synth-wrapper">
        <header class="formant-header">
          <h2>Real-Time LPC Formant Vocal Tract Synthesizer</h2>
          <div class="formant-actions">
            <button id="formant-toggle-btn" class="formant-btn">Start Voice</button>
          </div>
        </header>

        <div class="formant-grid">
          <!-- 2D Vowel Formant Trapezoid XY Pad -->
          <div class="formant-card">
            <div class="formant-card-title">Vowel Space 2D Pad (F1 Openness vs F2 Frontness)</div>
            <div class="vowel-pad-container">
              <canvas id="vowel-pad-canvas" width="340" height="280"></canvas>
            </div>
            <div class="vowel-pad-labels">
              <span>/u/ (Back-Close)</span>
              <span>/i/ (Front-Close)</span>
              <span>/a/ (Open)</span>
            </div>
          </div>

          <!-- Live Formant Spectrum Display & Controls -->
          <div class="formant-card">
            <div class="formant-card-title">Resonant Formant Spectral Envelope (F1, F2, F3)</div>
            <canvas id="formant-spectrum-canvas" width="460" height="200"></canvas>
            
            <div class="formant-readout" id="formant-readout">
              F1: 500 Hz | F2: 1500 Hz | F3: 2500 Hz
            </div>

            <div class="formant-sliders">
              <div class="slider-row">
                <label>Glottal Pitch F0: <span id="val-pitch">${this.engine.pitch} Hz</span></label>
                <input type="range" id="slider-pitch" min="65" max="350" step="1" value="${this.engine.pitch}">
              </div>
              <div class="slider-row">
                <label>Vibrato: <span id="val-vibrato">${this.engine.vibratoDepth} Hz</span></label>
                <input type="range" id="slider-vibrato" min="0" max="15" step="0.5" value="${this.engine.vibratoDepth}">
              </div>
              <div class="slider-row">
                <label>Breathiness Noise: <span id="val-breath">${Math.round(this.engine.breathiness * 100)}%</span></label>
                <input type="range" id="slider-breath" min="0" max="0.4" step="0.01" value="${this.engine.breathiness}">
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
    this.render();
  }

  setupAudioGraph() {
    if (this.audioCtx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.audioCtx = new AudioCtx();

    const now = this.audioCtx.currentTime;

    // Glottal source oscillator (sawtooth with mild low-pass to mimic vocal cord pulses)
    this.glottalOsc = this.audioCtx.createOscillator();
    this.glottalOsc.type = 'sawtooth';
    this.glottalOsc.frequency.setValueAtTime(this.engine.pitch, now);

    // Vibrato LFO
    this.vibratoOsc = this.audioCtx.createOscillator();
    this.vibratoOsc.frequency.setValueAtTime(this.engine.vibratoRate, now);
    this.vibratoGain = this.audioCtx.createGain();
    this.vibratoGain.gain.setValueAtTime(this.engine.vibratoDepth, now);
    this.vibratoOsc.connect(this.vibratoGain);
    this.vibratoGain.connect(this.glottalOsc.frequency);
    this.vibratoOsc.start();

    // Glottal roll-off filter
    const glottalFilter = this.audioCtx.createBiquadFilter();
    glottalFilter.type = 'lowpass';
    glottalFilter.frequency.setValueAtTime(3200, now);
    glottalFilter.Q.setValueAtTime(0.7, now);
    this.glottalOsc.connect(glottalFilter);

    // Breath noise source
    const bufferSize = this.audioCtx.sampleRate * 2;
    const noiseBuffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    this.noiseSource = this.audioCtx.createBufferSource();
    this.noiseSource.buffer = noiseBuffer;
    this.noiseSource.loop = true;

    this.noiseGain = this.audioCtx.createGain();
    this.noiseGain.gain.setValueAtTime(this.engine.breathiness, now);
    this.noiseSource.connect(this.noiseGain);
    this.noiseSource.start();

    // Mix bus for glottal pulses and breath noise
    const mixBus = this.audioCtx.createGain();
    glottalFilter.connect(mixBus);
    this.noiseGain.connect(mixBus);

    // 3 Parallel Formant Bandpass Resonators
    this.f1Filter = this.audioCtx.createBiquadFilter();
    this.f1Filter.type = 'bandpass';
    this.f1Filter.frequency.setValueAtTime(this.engine.formants.f1, now);
    this.f1Filter.Q.setValueAtTime(this.engine.formants.q1, now);

    this.f2Filter = this.audioCtx.createBiquadFilter();
    this.f2Filter.type = 'bandpass';
    this.f2Filter.frequency.setValueAtTime(this.engine.formants.f2, now);
    this.f2Filter.Q.setValueAtTime(this.engine.formants.q2, now);

    this.f3Filter = this.audioCtx.createBiquadFilter();
    this.f3Filter.type = 'bandpass';
    this.f3Filter.frequency.setValueAtTime(this.engine.formants.f3, now);
    this.f3Filter.Q.setValueAtTime(this.engine.formants.q3, now);

    // Level balancing gains for formants
    const gainF1 = this.audioCtx.createGain();
    gainF1.gain.setValueAtTime(1.0, now);
    const gainF2 = this.audioCtx.createGain();
    gainF2.gain.setValueAtTime(0.7, now);
    const gainF3 = this.audioCtx.createGain();
    gainF3.gain.setValueAtTime(0.4, now);

    mixBus.connect(this.f1Filter);
    mixBus.connect(this.f2Filter);
    mixBus.connect(this.f3Filter);

    this.f1Filter.connect(gainF1);
    this.f2Filter.connect(gainF2);
    this.f3Filter.connect(gainF3);

    // Master output bus
    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.setValueAtTime(0.0, now); // start muted

    gainF1.connect(this.masterGain);
    gainF2.connect(this.masterGain);
    gainF3.connect(this.masterGain);

    this.masterGain.connect(this.audioCtx.destination);
    this.glottalOsc.start();
  }

  updateAudioParameters() {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    this.glottalOsc.frequency.setTargetAtTime(this.engine.pitch, now, 0.02);
    this.vibratoGain.gain.setTargetAtTime(this.engine.vibratoDepth, now, 0.02);
    this.noiseGain.gain.setTargetAtTime(this.engine.breathiness, now, 0.02);

    this.f1Filter.frequency.setTargetAtTime(this.engine.formants.f1, now, 0.02);
    this.f1Filter.Q.setTargetAtTime(this.engine.formants.q1, now, 0.02);

    this.f2Filter.frequency.setTargetAtTime(this.engine.formants.f2, now, 0.02);
    this.f2Filter.Q.setTargetAtTime(this.engine.formants.q2, now, 0.02);

    this.f3Filter.frequency.setTargetAtTime(this.engine.formants.f3, now, 0.02);
    this.f3Filter.Q.setTargetAtTime(this.engine.formants.q3, now, 0.02);
  }

  bindEvents() {
    const toggleBtn = this.container.querySelector('#formant-toggle-btn');
    toggleBtn.addEventListener('click', () => {
      this.setupAudioGraph();
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      this.isPlaying = !this.isPlaying;
      const now = this.audioCtx.currentTime;
      if (this.isPlaying) {
        toggleBtn.textContent = 'Mute Voice';
        toggleBtn.classList.add('active');
        this.masterGain.gain.setTargetAtTime(0.4, now, 0.03);
      } else {
        toggleBtn.textContent = 'Start Voice';
        toggleBtn.classList.remove('active');
        this.masterGain.gain.setTargetAtTime(0.0, now, 0.03);
      }
    });

    const padCanvas = this.container.querySelector('#vowel-pad-canvas');
    const updateXY = (e) => {
      const rect = padCanvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      this.engine.interpolateFormants(x, y);
      this.updateAudioParameters();
      this.render();
    };

    padCanvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      updateXY(e);
    });
    window.addEventListener('mousemove', (e) => {
      if (this.isDragging) updateXY(e);
    });
    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    const bindSlider = (id, labelId, unit, setter) => {
      const slider = this.container.querySelector(`#${id}`);
      const label = this.container.querySelector(`#${labelId}`);
      slider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        label.textContent = `${val}${unit}`;
        setter(val);
        this.updateAudioParameters();
      });
    };

    bindSlider('slider-pitch', 'val-pitch', ' Hz', (v) => this.engine.pitch = v);
    bindSlider('slider-vibrato', 'val-vibrato', ' Hz', (v) => this.engine.vibratoDepth = v);
    bindSlider('slider-breath', 'val-breath', '%', (v) => this.engine.breathiness = v);
  }

  render() {
    this.renderPad();
    this.renderSpectrum();
    this.updateReadout();
  }

  renderPad() {
    const canvas = this.container.querySelector('#vowel-pad-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Draw trapezoid boundary
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, h * 0.1);
    ctx.lineTo(w * 0.9, h * 0.1);
    ctx.lineTo(w * 0.55, h * 0.9);
    ctx.lineTo(w * 0.45, h * 0.9);
    ctx.closePath();
    ctx.stroke();

    // Draw vowel anchor points
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const keys = Object.keys(VOWEL_PRESETS);
    for (const key of keys) {
      const coord = VOWEL_COORDINATES[key];
      const px = coord.x * (w - 60) + 30;
      const py = coord.y * (h - 60) + 30;

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#94a3b8';
      ctx.fillText(key.toUpperCase(), px, py - 12);
    }

    // Draw current draggable position
    const curX = this.engine.currentPadX * (w - 60) + 30;
    const curY = this.engine.currentPadY * (h - 60) + 30;

    ctx.strokeStyle = '#f43f5e';
    ctx.fillStyle = '#f43f5e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(curX, curY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  renderSpectrum() {
    const canvas = this.container.querySelector('#formant-spectrum-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Draw frequency grid lines (500Hz, 1kHz, 2kHz, 3kHz, 4kHz)
    const freqs = [500, 1000, 2000, 3000, 4000];
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.font = '10px monospace';
    ctx.fillStyle = '#475569';

    freqs.forEach(f => {
      const x = (f / 4500) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.fillText(`${f}Hz`, x + 3, h - 6);
    });

    // Draw composite envelope curve
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.beginPath();

    for (let x = 0; x < w; x++) {
      const freq = (x / w) * 4500;
      const db = this.engine.getSpectralMagnitudeDb(freq);
      // Map [-40 dB .. +10 dB] to [h .. 0]
      const y = h - ((db + 30) / 45) * h;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Mark resonant peaks
    const peaks = [this.engine.formants.f1, this.engine.formants.f2, this.engine.formants.f3];
    const peakColors = ['#38bdf8', '#fbbf24', '#f43f5e'];
    peaks.forEach((peak, i) => {
      const x = (peak / 4500) * w;
      ctx.strokeStyle = peakColors[i];
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = peakColors[i];
      ctx.fillText(`F${i + 1}`, x + 3, 20);
    });
  }

  updateReadout() {
    const readout = this.container.querySelector('#formant-readout');
    if (readout) {
      readout.textContent = `F1: ${Math.round(this.engine.formants.f1)} Hz | F2: ${Math.round(this.engine.formants.f2)} Hz | F3: ${Math.round(this.engine.formants.f3)} Hz`;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VOWEL_PRESETS, VOWEL_COORDINATES, FormantVocalEngine, FormantVocalStudio };
}
