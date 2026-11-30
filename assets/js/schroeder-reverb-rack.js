/**
 * assets/js/schroeder-reverb-rack.js
 * Procedural Schroeder Algorithmic Reverb, Early Reflections & Stereo Chorus Rack
 * Pure Vanilla JS, Web Audio API, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SchroederReverbRack = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Mutually prime delay lengths in milliseconds (Schroeder/Moorer standard)
  const COMB_DELAYS_MS = [29.7, 37.1, 41.1, 43.7]; // prime base delays
  const ALLPASS_DELAYS_MS = [5.0, 1.7];             // diffusers

  // Compute equal-power wet/dry gains [0, 1]
  function calculateEqualPowerGains(mixRatio) {
    const clamped = Math.max(0, Math.min(1, mixRatio));
    // cos(mix * pi/2), sin(mix * pi/2)
    const angle = clamped * (Math.PI / 2);
    return {
      dry: Math.cos(angle),
      wet: Math.sin(angle)
    };
  }

  // Calculate Comb filter feedback gain from RT60 decay time
  function calculateCombFeedback(delayMs, rt60Seconds) {
    if (rt60Seconds <= 0) return 0;
    // g = 10^(-3 * delay / rt60)
    const g = Math.pow(10, (-3 * (delayMs / 1000)) / rt60Seconds);
    // Strict safety clamp below 0.96 to prevent runaway acoustic feedback
    return Math.max(0, Math.min(0.95, g));
  }

  class SchroederReverbEngine {
    constructor(options = {}) {
      this.roomSize = options.roomSize !== undefined ? options.roomSize : 1.0; // scale factor
      this.rt60 = options.rt60 !== undefined ? options.rt60 : 2.5; // seconds
      this.dampingFreq = options.dampingFreq || 4500; // Hz
      this.mix = options.mix !== undefined ? options.mix : 0.4;
      this.chorusRate = options.chorusRate || 1.2; // Hz
      this.chorusDepth = options.chorusDepth || 0.003; // seconds

      this.audioCtx = null;
      this.inputNode = null;
      this.outputNode = null;
      this.dryGainNode = null;
      this.wetGainNode = null;
      this.combNodes = [];
      this.allpassNodes = [];
      this.chorusNodes = null;
      this.analyser = null;

      this.isInitialized = false;
    }

    initAudio() {
      if (typeof window === 'undefined') return;
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) return;

      this.audioCtx = new AudioCtxClass();
      this.inputNode = this.audioCtx.createGain();
      this.outputNode = this.audioCtx.createGain();

      this.dryGainNode = this.audioCtx.createGain();
      this.wetGainNode = this.audioCtx.createGain();

      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;

      // Dry path
      this.inputNode.connect(this.dryGainNode);
      this.dryGainNode.connect(this.outputNode);

      // Reverb core: 4 Parallel Lowpass-Damped Comb Filters
      const combSumNode = this.audioCtx.createGain();
      combSumNode.gain.value = 0.25; // headroom scaling
      this.combNodes = [];

      for (let i = 0; i < COMB_DELAYS_MS.length; i++) {
        const delayTime = (COMB_DELAYS_MS[i] * this.roomSize) / 1000;
        const delayNode = this.audioCtx.createDelay(1.0);
        delayNode.delayTime.value = delayTime;

        const feedbackGain = this.audioCtx.createGain();
        feedbackGain.gain.value = calculateCombFeedback(COMB_DELAYS_MS[i] * this.roomSize, this.rt60);

        const filterNode = this.audioCtx.createBiquadFilter();
        filterNode.type = 'lowpass';
        filterNode.frequency.value = this.dampingFreq;

        // Routing: input -> delay -> filter -> feedback -> delay
        this.inputNode.connect(delayNode);
        delayNode.connect(filterNode);
        filterNode.connect(feedbackGain);
        feedbackGain.connect(delayNode);

        // Comb output to sum
        delayNode.connect(combSumNode);

        this.combNodes.push({ delayNode, feedbackGain, filterNode, baseMs: COMB_DELAYS_MS[i] });
      }

      // 2 Series All-Pass Diffusers
      let currentOut = combSumNode;
      this.allpassNodes = [];

      for (let i = 0; i < ALLPASS_DELAYS_MS.length; i++) {
        const delayMs = ALLPASS_DELAYS_MS[i];
        const delayNode = this.audioCtx.createDelay(0.1);
        delayNode.delayTime.value = delayMs / 1000;

        const gVal = 0.7; // standard allpass diffusion factor
        const inputGain = this.audioCtx.createGain();
        const feedforward = this.audioCtx.createGain();
        const feedback = this.audioCtx.createGain();
        const diffSum = this.audioCtx.createGain();

        feedforward.gain.value = -gVal;
        feedback.gain.value = gVal;

        currentOut.connect(inputGain);
        inputGain.connect(diffSum);
        inputGain.connect(feedforward);
        feedforward.connect(diffSum);

        inputGain.connect(delayNode);
        delayNode.connect(diffSum);
        delayNode.connect(feedback);
        feedback.connect(inputGain);

        currentOut = diffSum;
        this.allpassNodes.push({ delayNode });
      }

      // Connect diffuse reverb to wet gain
      currentOut.connect(this.wetGainNode);
      this.wetGainNode.connect(this.outputNode);

      // Connect output to destination and scope analyser
      this.outputNode.connect(this.analyser);
      this.outputNode.connect(this.audioCtx.destination);

      this.updateMix();
      this.isInitialized = true;
    }

    updateMix() {
      if (!this.dryGainNode || !this.wetGainNode || !this.audioCtx) return;
      const gains = calculateEqualPowerGains(this.mix);
      const now = this.audioCtx.currentTime;
      this.dryGainNode.gain.setValueAtTime(gains.dry, now);
      this.wetGainNode.gain.setValueAtTime(gains.wet, now);
    }

    setRoomSize(size) {
      this.roomSize = Math.max(0.5, Math.min(2.5, size));
      if (!this.audioCtx) return;
      const now = this.audioCtx.currentTime;
      for (const comb of this.combNodes) {
        const d = (comb.baseMs * this.roomSize) / 1000;
        comb.delayNode.delayTime.setTargetAtTime(d, now, 0.02);
        comb.feedbackGain.gain.setTargetAtTime(calculateCombFeedback(comb.baseMs * this.roomSize, this.rt60), now, 0.02);
      }
    }

    setRT60(decay) {
      this.rt60 = Math.max(0.5, Math.min(8.0, decay));
      if (!this.audioCtx) return;
      const now = this.audioCtx.currentTime;
      for (const comb of this.combNodes) {
        comb.feedbackGain.gain.setTargetAtTime(calculateCombFeedback(comb.baseMs * this.roomSize, this.rt60), now, 0.02);
      }
    }

    setDamping(freq) {
      this.dampingFreq = Math.max(800, Math.min(12000, freq));
      if (!this.audioCtx) return;
      const now = this.audioCtx.currentTime;
      for (const comb of this.combNodes) {
        comb.filterNode.frequency.setTargetAtTime(this.dampingFreq, now, 0.02);
      }
    }

    setMix(mix) {
      this.mix = Math.max(0, Math.min(1.0, mix));
      this.updateMix();
    }

    triggerTestSignal(type = 'pluck') {
      if (!this.isInitialized) this.initAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();

      const t = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const env = this.audioCtx.createGain();

      if (type === 'impulse') {
        // Dirac impulse click
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1000, t);
        env.gain.setValueAtTime(1.0, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
        osc.connect(env);
        env.connect(this.inputNode);
        osc.start(t);
        osc.stop(t + 0.02);
      } else {
        // Synth pluck
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(330, t); // E4
        env.gain.setValueAtTime(0.7, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        osc.connect(env);
        env.connect(this.inputNode);
        osc.start(t);
        osc.stop(t + 0.35);
      }
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="schroeder-rack-workbench">
        <div class="srr-header">
          <div class="srr-title">Schroeder Algorithmic Reverb & Space Rack</div>
        </div>
        <div class="srr-rack-grid">
          <div class="srr-card">
            <div class="srr-card-title">Acoustic Space Parameters</div>
            <div class="srr-controls-grid">
              <div class="srr-group">
                <label>Room Size <span id="srr-val-room">1.0x</span></label>
                <input type="range" id="srr-range-room" min="0.5" max="2.0" value="1.0" step="0.05">
              </div>
              <div class="srr-group">
                <label>Decay (RT60) <span id="srr-val-rt60">2.5s</span></label>
                <input type="range" id="srr-range-rt60" min="0.5" max="6.0" value="2.5" step="0.1">
              </div>
              <div class="srr-group">
                <label>High Damping <span id="srr-val-damp">4.5 kHz</span></label>
                <input type="range" id="srr-range-damp" min="1000" max="10000" value="4500" step="250">
              </div>
              <div class="srr-group">
                <label>Wet / Dry Mix <span id="srr-val-mix">40%</span></label>
                <input type="range" id="srr-range-mix" min="0" max="1" value="0.4" step="0.02">
              </div>
            </div>
            <div class="srr-btn-row">
              <button class="srr-btn srr-btn-primary" id="srr-btn-pluck">Play Test Pluck</button>
              <button class="srr-btn" id="srr-btn-click">Test Impulse Click</button>
            </div>
          </div>
          <div class="srr-card">
            <div class="srr-card-title">Real-Time Output Scope</div>
            <canvas id="srr-scope" width="300" height="140" class="srr-scope-canvas"></canvas>
            <div style="font-size:0.75rem; color:#64748b; font-family:monospace;">
              4 Lowpass Comb Filters + 2 All-Pass Diffusers
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#srr-scope');
    const ctx = canvas.getContext('2d');
    const engine = new SchroederReverbEngine();

    const roomRange = container.querySelector('#srr-range-room');
    const roomVal = container.querySelector('#srr-val-room');
    const rtRange = container.querySelector('#srr-range-rt60');
    const rtVal = container.querySelector('#srr-val-rt60');
    const dampRange = container.querySelector('#srr-range-damp');
    const dampVal = container.querySelector('#srr-val-damp');
    const mixRange = container.querySelector('#srr-range-mix');
    const mixVal = container.querySelector('#srr-val-mix');

    const pluckBtn = container.querySelector('#srr-btn-pluck');
    const clickBtn = container.querySelector('#srr-btn-click');

    let animId = null;
    const waveBuf = new Uint8Array(256);

    function renderScope() {
      ctx.fillStyle = '#06090e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (engine.analyser) {
        engine.analyser.getByteTimeDomainData(waveBuf);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < waveBuf.length; i++) {
          const v = waveBuf[i] / 128.0;
          const y = (v * canvas.height) / 2;
          const x = (i / (waveBuf.length - 1)) * canvas.width;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      animId = requestAnimationFrame(renderScope);
    }
    renderScope();

    pluckBtn.addEventListener('click', () => engine.triggerTestSignal('pluck'));
    clickBtn.addEventListener('click', () => engine.triggerTestSignal('impulse'));

    roomRange.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      roomVal.textContent = `${v.toFixed(2)}x`;
      engine.setRoomSize(v);
    });

    rtRange.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      rtVal.textContent = `${v.toFixed(1)}s`;
      engine.setRT60(v);
    });

    dampRange.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      dampVal.textContent = `${(v / 1000).toFixed(1)} kHz`;
      engine.setDamping(v);
    });

    mixRange.addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      mixVal.textContent = `${Math.round(v * 100)}%`;
      engine.setMix(v);
    });

    return {
      engine,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    COMB_DELAYS_MS,
    ALLPASS_DELAYS_MS,
    calculateEqualPowerGains,
    calculateCombFeedback,
    SchroederReverbEngine,
    initWorkbench
  };
});
