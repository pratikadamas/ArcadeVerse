/**
 * Biquad Parametric EQ & Pole-Zero Z-Plane Filter Topology Visualizer Engine
 * Pure Vanilla JS, HTML5 Canvas, CSS3, Web Audio API. Zero external DSP libs. Zero emojis.
 */

class ZPlaneBiquadEngine {
  constructor() {
    // A pair of conjugate zeros: z = r_z * e^(+/- j * theta_z)
    this.zeros = [
      { r: 1.0, theta: Math.PI / 4 }
    ];
    // A pair of conjugate poles: p = r_p * e^(+/- j * theta_p)
    this.poles = [
      { r: 0.85, theta: Math.PI / 4 }
    ];

    this.sampleRate = 44100;
    this.gain = 1.0;
  }

  // Set pole position in polar coordinates, strictly enforcing stability |r| < 0.999
  setPole(index, r, theta) {
    if (this.poles[index]) {
      const clampedR = Math.max(0, Math.min(0.995, r)); // strictly within unit circle
      this.poles[index].r = clampedR;
      this.poles[index].theta = theta;
    }
  }

  // Set zero position in polar coordinates
  setZero(index, r, theta) {
    if (this.zeros[index]) {
      const clampedR = Math.max(0, Math.min(2.5, r));
      this.zeros[index].r = clampedR;
      this.zeros[index].theta = theta;
    }
  }

  // Compute second-order IIR coefficients (b0, b1, b2, a0=1, a1, a2)
  // Transfer function H(z) = (b0 + b1*z^-1 + b2*z^-2) / (1 + a1*z^-1 + a2*z^-2)
  // For conjugate pair zeros: (1 - z1*z^-1)(1 - z1* * z^-1) = 1 - 2*r_z*cos(theta_z)*z^-1 + r_z^2*z^-2
  // For conjugate pair poles: (1 - p1*z^-1)(1 - p1* * z^-1) = 1 - 2*r_p*cos(theta_p)*z^-1 + r_p^2*z^-2
  getCoefficients() {
    const z = this.zeros[0];
    const p = this.poles[0];

    const b0 = this.gain;
    const b1 = -2 * z.r * Math.cos(z.theta) * this.gain;
    const b2 = z.r * z.r * this.gain;

    const a0 = 1.0;
    const a1 = -2 * p.r * Math.cos(p.theta);
    const a2 = p.r * p.r;

    return {
      b: [b0, b1, b2],
      a: [a0, a1, a2],
      normalized: {
        b0: b0 / a0,
        b1: b1 / a0,
        b2: b2 / a0,
        a1: a1 / a0,
        a2: a2 / a0
      }
    };
  }

  // Check filter stability by validating that all poles have magnitude strictly < 1
  isStable() {
    return this.poles.every(p => p.r < 1.0);
  }

  // Evaluate complex frequency response H(e^(j*omega)) where omega in [0, pi]
  // omega = 2 * pi * f / sampleRate
  evaluateResponse(frequency) {
    const omega = (2 * Math.PI * frequency) / this.sampleRate;
    const { b, a } = this.getCoefficients();

    // Numerator: b0 + b1*e^(-j*omega) + b2*e^(-2j*omega)
    const cos1 = Math.cos(omega);
    const sin1 = -Math.sin(omega);
    const cos2 = Math.cos(2 * omega);
    const sin2 = -Math.sin(2 * omega);

    const numReal = b[0] + b[1] * cos1 + b[2] * cos2;
    const numImag = b[1] * sin1 + b[2] * sin2;

    // Denominator: a0 + a1*e^(-j*omega) + a2*e^(-2j*omega)
    const denReal = a[0] + a[1] * cos1 + a[2] * cos2;
    const denImag = a[1] * sin1 + a[2] * sin2;

    const numMag = Math.hypot(numReal, numImag);
    const denMag = Math.hypot(denReal, denImag);

    const magnitude = denMag > 1e-12 ? numMag / denMag : 0;
    const magnitudeDb = 20 * Math.log10(Math.max(1e-6, magnitude));

    const numPhase = Math.atan2(numImag, numReal);
    const denPhase = Math.atan2(denImag, denReal);
    let phaseRad = numPhase - denPhase;
    // Wrap to [-pi, pi]
    while (phaseRad > Math.PI) phaseRad -= 2 * Math.PI;
    while (phaseRad < -Math.PI) phaseRad += 2 * Math.PI;

    return {
      frequency,
      magnitude,
      magnitudeDb,
      phaseRad,
      phaseDeg: (phaseRad * 180) / Math.PI
    };
  }

  // Generate Bode plot frequency curve across logarithmic spectrum
  generateBodePlot(numPoints = 128, minFreq = 20, maxFreq = 20000) {
    const points = [];
    const minLog = Math.log10(minFreq);
    const maxLog = Math.log10(maxFreq);
    const step = (maxLog - minLog) / (numPoints - 1);

    for (let i = 0; i < numPoints; i++) {
      const freq = Math.pow(10, minLog + i * step);
      points.push(this.evaluateResponse(freq));
    }
    return points;
  }
}

class ZPlaneBiquadLab {
  constructor(containerId) {
    this.container = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    this.engine = new ZPlaneBiquadEngine();
    this.audioCtx = null;
    this.iirNode = null;
    this.noiseNode = null;
    this.isAuditioning = false;

    this.activeDrag = null; // 'pole' or 'zero'

    if (this.container) {
      this.initUI();
    }
  }

  initUI() {
    this.container.innerHTML = `
      <div class="zplane-lab-wrapper">
        <header class="zplane-header">
          <h2>Z-Plane Biquad Filter Topology & Bode Plot Lab</h2>
          <div class="zplane-audio-controls">
            <button id="zplane-play-btn" class="zplane-btn">Audition White Noise</button>
            <span id="zplane-stability-badge" class="zplane-badge stable">STABLE</span>
          </div>
        </header>

        <div class="zplane-grid">
          <!-- Z-Plane Complex Unit Circle Canvas -->
          <div class="zplane-card">
            <div class="zplane-card-header">Complex Z-Plane (|z| <= 1 Unit Circle)</div>
            <canvas id="zplane-circle-canvas" width="360" height="360"></canvas>
            <div class="zplane-legend">
              <span class="legend-item"><span class="dot pole"></span> Pole 'x' (|p| = <span id="val-pole-r">0.85</span>, theta = <span id="val-pole-deg">45</span> deg)</span>
              <span class="legend-item"><span class="dot zero"></span> Zero 'o' (|z| = <span id="val-zero-r">1.00</span>, theta = <span id="val-zero-deg">45</span> deg)</span>
            </div>
          </div>

          <!-- Bode Plot: Magnitude & Phase Responses -->
          <div class="zplane-card">
            <div class="zplane-card-header">Bode Plot (Magnitude dB & Phase Deg)</div>
            <canvas id="zplane-bode-canvas" width="460" height="360"></canvas>
            <div class="zplane-coeffs-display" id="zplane-coeffs">
              b = [1.000, -1.414, 1.000] | a = [1.000, -1.202, 0.723]
            </div>
          </div>
        </div>
      </div>
    `;

    this.initAudioContext();
    this.bindEvents();
    this.render();
  }

  initAudioContext() {
    const playBtn = this.container.querySelector('#zplane-play-btn');
    playBtn.addEventListener('click', () => {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AudioCtx();
        this.engine.sampleRate = this.audioCtx.sampleRate;
        this.setupIIRAudioChain();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      this.isAuditioning = !this.isAuditioning;
      if (this.isAuditioning) {
        playBtn.textContent = 'Stop Noise';
        playBtn.classList.add('active');
        this.updateIIRCoefficients();
      } else {
        playBtn.textContent = 'Audition White Noise';
        playBtn.classList.remove('active');
      }
    });
  }

  setupIIRAudioChain() {
    const bufferSize = this.audioCtx.sampleRate * 2;
    const noiseBuffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.15;
    }

    this.noiseNode = this.audioCtx.createBufferSource();
    this.noiseNode.buffer = noiseBuffer;
    this.noiseNode.loop = true;

    const coeffs = this.engine.getCoefficients();
    this.iirNode = this.audioCtx.createIIRFilter(coeffs.b, coeffs.a);

    this.noiseGain = this.audioCtx.createGain();
    this.noiseGain.gain.setValueAtTime(0.5, this.audioCtx.currentTime);

    this.noiseNode.connect(this.iirNode);
    this.iirNode.connect(this.noiseGain);
    this.noiseGain.connect(this.audioCtx.destination);
    this.noiseNode.start();
  }

  updateIIRCoefficients() {
    if (!this.audioCtx || !this.isAuditioning) return;
    try {
      const coeffs = this.engine.getCoefficients();
      // Re-create IIRFilterNode if coefficients change
      this.noiseNode.disconnect();
      if (this.iirNode) this.iirNode.disconnect();
      this.iirNode = this.audioCtx.createIIRFilter(coeffs.b, coeffs.a);
      this.noiseNode.connect(this.iirNode);
      this.iirNode.connect(this.noiseGain);
    } catch (e) {
      // Unstable or unsupported params
    }
  }

  bindEvents() {
    const zCanvas = this.container.querySelector('#zplane-circle-canvas');

    const handlePointer = (e) => {
      const rect = zCanvas.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const radius = rect.width * 0.38;

      const px = e.clientX - rect.left - cx;
      const py = -(e.clientY - rect.top - cy); // invert Y for math coordinates

      const r = Math.hypot(px, py) / radius;
      const theta = Math.atan2(py, px);

      if (this.activeDrag === 'pole') {
        this.engine.setPole(0, r, theta);
      } else if (this.activeDrag === 'zero') {
        this.engine.setZero(0, r, theta);
      }
      this.render();
      this.updateIIRCoefficients();
    };

    zCanvas.addEventListener('mousedown', (e) => {
      const rect = zCanvas.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const radius = rect.width * 0.38;

      const px = e.clientX - rect.left - cx;
      const py = -(e.clientY - rect.top - cy);

      const polePos = {
        x: this.engine.poles[0].r * Math.cos(this.engine.poles[0].theta) * radius,
        y: this.engine.poles[0].r * Math.sin(this.engine.poles[0].theta) * radius
      };
      const zeroPos = {
        x: this.engine.zeros[0].r * Math.cos(this.engine.zeros[0].theta) * radius,
        y: this.engine.zeros[0].r * Math.sin(this.engine.zeros[0].theta) * radius
      };

      const distPole = Math.hypot(px - polePos.x, py - polePos.y);
      const distZero = Math.hypot(px - zeroPos.x, py - zeroPos.y);

      if (distPole < 25) {
        this.activeDrag = 'pole';
      } else if (distZero < 25) {
        this.activeDrag = 'zero';
      } else {
        // Pick closest
        this.activeDrag = distPole < distZero ? 'pole' : 'zero';
      }
      handlePointer(e);
    });

    window.addEventListener('mousemove', (e) => {
      if (this.activeDrag) {
        handlePointer(e);
      }
    });

    window.addEventListener('mouseup', () => {
      this.activeDrag = null;
    });
  }

  render() {
    this.renderZPlane();
    this.renderBode();
    this.updateLabels();
  }

  renderZPlane() {
    const canvas = this.container.querySelector('#zplane-circle-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = w * 0.38;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Axes
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.stroke();

    // Unit Circle |z| = 1
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Draggable Pole (and its conjugate)
    const pole = this.engine.poles[0];
    const px = cx + pole.r * Math.cos(pole.theta) * radius;
    const py = cy - pole.r * Math.sin(pole.theta) * radius;
    const pxConj = cx + pole.r * Math.cos(-pole.theta) * radius;
    const pyConj = cy - pole.r * Math.sin(-pole.theta) * radius;

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    const drawX = (x, y) => {
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 7);
      ctx.lineTo(x + 7, y + 7);
      ctx.moveTo(x + 7, y - 7);
      ctx.lineTo(x - 7, y + 7);
      ctx.stroke();
    };
    drawX(px, py);
    drawX(pxConj, pyConj);

    // Draggable Zero (and its conjugate)
    const zero = this.engine.zeros[0];
    const zx = cx + zero.r * Math.cos(zero.theta) * radius;
    const zy = cy - zero.r * Math.sin(zero.theta) * radius;
    const zxConj = cx + zero.r * Math.cos(-zero.theta) * radius;
    const zyConj = cy - zero.r * Math.sin(-zero.theta) * radius;

    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    const drawO = (x, y) => {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawO(zx, zy);
    drawO(zxConj, zyConj);
  }

  renderBode() {
    const canvas = this.container.querySelector('#zplane-bode-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const points = this.engine.generateBodePlot(w);
    const midY = h / 2;

    // Draw 0 dB line
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Draw magnitude dB curve (scale: 1 dB = 3 px)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = midY - p.magnitudeDb * 3;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Draw phase curve in yellow/amber (scaled to bottom half)
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = (i / (points.length - 1)) * w;
      // Map [-180..180] deg to [-60..60] px offset
      const y = midY - (p.phaseDeg / 180) * 80;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  updateLabels() {
    const pole = this.engine.poles[0];
    const zero = this.engine.zeros[0];
    const coeffs = this.engine.getCoefficients();

    this.container.querySelector('#val-pole-r').textContent = pole.r.toFixed(2);
    this.container.querySelector('#val-pole-deg').textContent = Math.round((pole.theta * 180) / Math.PI);
    this.container.querySelector('#val-zero-r').textContent = zero.r.toFixed(2);
    this.container.querySelector('#val-zero-deg').textContent = Math.round((zero.theta * 180) / Math.PI);

    const bStr = coeffs.b.map(v => v.toFixed(3)).join(', ');
    const aStr = coeffs.a.map(v => v.toFixed(3)).join(', ');
    this.container.querySelector('#zplane-coeffs').textContent = `b = [${bStr}] | a = [${aStr}]`;

    const badge = this.container.querySelector('#zplane-stability-badge');
    if (this.engine.isStable()) {
      badge.textContent = 'STABLE';
      badge.className = 'zplane-badge stable';
    } else {
      badge.textContent = 'UNSTABLE';
      badge.className = 'zplane-badge unstable';
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ZPlaneBiquadEngine, ZPlaneBiquadLab };
}
