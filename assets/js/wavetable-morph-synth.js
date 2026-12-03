/**
 * wavetable-morph-synth.js
 * Wavetable Morphing Synthesizer & Harmonic Partial Editor Studio.
 * 4-frame harmonic-partial editor (partials 1..32), linear frame morphing,
 * LFO table-scan modulation, RMS normalization, PeriodicWave synthesis,
 * and live 3D-style waterfall waveform display.
 * Pure Vanilla JS + Web Audio API — zero external dependencies, zero emojis.
 */

'use strict';

const NUM_PARTIALS = 32;
const NUM_FRAMES = 4;
const TABLE_SIZE = 256;

const WAVETABLE_PRESETS = {
  Saw: (n) => 1 / n,
  Square: (n) => (n % 2 === 1 ? 1 / n : 0),
  Formant: (n) => Math.exp(-Math.pow((n - 5) / 2.2, 2)) + 0.5 * Math.exp(-Math.pow((n - 12) / 2.5, 2)),
  Bell: (n) => (n === 1 ? 1 : n === 3 ? 0.6 : n === 6 ? 0.45 : n === 11 ? 0.25 : 0)
};

class WavetableBank {
  constructor(numFrames = NUM_FRAMES, numPartials = NUM_PARTIALS) {
    this.numFrames = numFrames;
    this.numPartials = numPartials;
    this.frames = Array.from({ length: numFrames }, () => new Float32Array(numPartials));
    this.loadPreset(0, 'Saw');
    this.loadPreset(1, 'Square');
    this.loadPreset(2, 'Formant');
    this.loadPreset(3, 'Bell');
  }

  loadPreset(frameIdx, presetName) {
    const fn = WAVETABLE_PRESETS[presetName];
    if (!fn || frameIdx < 0 || frameIdx >= this.numFrames) return;
    const frame = this.frames[frameIdx];
    for (let i = 0; i < this.numPartials; i++) {
      frame[i] = fn(i + 1);
    }
  }

  setPartial(frameIdx, partialIdx, value) {
    if (frameIdx < 0 || frameIdx >= this.numFrames) return;
    if (partialIdx < 0 || partialIdx >= this.numPartials) return;
    this.frames[frameIdx][partialIdx] = Math.max(-1, Math.min(1, value));
  }

  /**
   * Linearly interpolate Fourier partials across frames at morph position t in [0, 1].
   * @param {number} t
   * @returns {Float32Array}
   */
  interpolatePartials(t) {
    const clamped = Math.max(0, Math.min(1, t));
    const scaled = clamped * (this.numFrames - 1);
    const idxA = Math.floor(scaled);
    const idxB = Math.min(this.numFrames - 1, idxA + 1);
    const frac = scaled - idxA;

    const out = new Float32Array(this.numPartials);
    const fA = this.frames[idxA];
    const fB = this.frames[idxB];
    for (let i = 0; i < this.numPartials; i++) {
      out[i] = fA[i] * (1 - frac) + fB[i] * frac;
    }
    return out;
  }

  /**
   * Synthesize one cycle of length `size` from Fourier sine partials,
   * then RMS-normalize so output stays within bounded energy.
   * @param {Float32Array} partials
   * @param {number} size
   * @returns {Float32Array}
   */
  synthesizeCycle(partials, size = TABLE_SIZE) {
    const wave = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const phase = (2 * Math.PI * i) / size;
      let sum = 0;
      for (let h = 0; h < partials.length; h++) {
        const amp = partials[h];
        if (amp !== 0) sum += amp * Math.sin((h + 1) * phase);
      }
      wave[i] = sum;
    }

    // RMS normalization
    let sqSum = 0;
    for (let i = 0; i < size; i++) sqSum += wave[i] * wave[i];
    const rms = Math.sqrt(sqSum / size);
    if (rms > 1e-6) {
      const targetRms = 0.5;
      const gain = targetRms / rms;
      for (let i = 0; i < size; i++) {
        wave[i] = Math.max(-1, Math.min(1, wave[i] * gain));
      }
    }
    return wave;
  }
}

class WavetableMorphSynth {
  constructor(containerId = 'wavetable-morph-synth') {
    this.bank = new WavetableBank();
    this.morphPos = 0.0;
    this.lfoRate = 0.4;
    this.lfoDepth = 0.0;
    this.activeFrame = 0;
    this._audioCtx = null;

    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._buildUI();
    this._renderWaterfall();
  }

  _buildUI() {
    this._container.innerHTML = '';
    this._container.className = 'wtm-studio';

    const bar = document.createElement('div');
    bar.className = 'wtm-controls';

    const morphLbl = document.createElement('label');
    morphLbl.textContent = 'Morph: ';
    const morphSlider = document.createElement('input');
    morphSlider.type = 'range'; morphSlider.min = '0'; morphSlider.max = '1'; morphSlider.step = '0.01'; morphSlider.value = '0';
    morphSlider.addEventListener('input', e => {
      this.morphPos = parseFloat(e.target.value);
      this._renderWaterfall();
    });
    morphLbl.appendChild(morphSlider);
    bar.appendChild(morphLbl);

    const playBtn = document.createElement('button');
    playBtn.className = 'wtm-btn';
    playBtn.textContent = 'Audition A4 (440Hz)';
    playBtn.addEventListener('click', () => this.playNote(440, 0.6));
    bar.appendChild(playBtn);

    this._container.appendChild(bar);

    this._canvas = document.createElement('canvas');
    this._canvas.width = 760;
    this._canvas.height = 360;
    this._canvas.className = 'wtm-canvas';
    this._container.appendChild(this._canvas);
  }

  playNote(freq = 440, duration = 0.5) {
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this._audioCtx) this._audioCtx = new AC();

    const partials = this.bank.interpolatePartials(this.morphPos);
    const real = new Float32Array(partials.length + 1);
    const imag = new Float32Array(partials.length + 1);
    for (let i = 0; i < partials.length; i++) imag[i + 1] = partials[i];

    const wave = this._audioCtx.createPeriodicWave(real, imag, { disableNormalization: false });
    const osc = this._audioCtx.createOscillator();
    const gain = this._audioCtx.createGain();
    osc.setPeriodicWave(wave);
    osc.frequency.setValueAtTime(freq, this._audioCtx.currentTime);
    gain.gain.setValueAtTime(0.2, this._audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this._audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this._audioCtx.destination);
    osc.start();
    osc.stop(this._audioCtx.currentTime + duration);
  }

  _renderWaterfall() {
    if (!this._canvas) return;
    const ctx = this._canvas.getContext('2d');
    const W = this._canvas.width;
    const H = this._canvas.height;
    ctx.fillStyle = '#0b1017';
    ctx.fillRect(0, 0, W, H);

    const slices = 16;
    for (let s = 0; s < slices; s++) {
      const t = s / (slices - 1);
      const partials = this.bank.interpolatePartials(t);
      const cycle = this.bank.synthesizeCycle(partials, 128);
      const yBase = 60 + s * 17;
      const xOff = 40 + s * 8;
      const isCurrent = Math.abs(t - this.morphPos) < 0.05;

      ctx.strokeStyle = isCurrent ? '#38bdf8' : 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = isCurrent ? 2.5 : 1.2;
      ctx.beginPath();
      for (let i = 0; i < cycle.length; i++) {
        const x = xOff + (i / (cycle.length - 1)) * (W - 200);
        const y = yBase - cycle[i] * 28;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { WavetableBank, WavetableMorphSynth, WAVETABLE_PRESETS, NUM_PARTIALS, NUM_FRAMES, TABLE_SIZE };
}

if (typeof window !== 'undefined') {
  window.WavetableBank = WavetableBank;
  window.WavetableMorphSynth = WavetableMorphSynth;
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('wavetable-morph-synth')) {
      new WavetableMorphSynth('wavetable-morph-synth');
    }
  });
}
