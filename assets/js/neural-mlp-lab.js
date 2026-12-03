/**
 * assets/js/neural-mlp-lab.js
 * Multi-Layer Perceptron (MLP) Neural Network Backpropagation & Decision Boundary Lab
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NeuralMlpLab = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Activation functions and analytical derivatives
  const ACTIVATIONS = {
    'tanh': {
      fn: (x) => Math.tanh(x),
      dfn: (y) => 1 - y * y // given y = tanh(x)
    },
    'sigmoid': {
      fn: (x) => 1 / (1 + Math.exp(-Math.max(-45, Math.min(45, x)))),
      dfn: (y) => y * (1 - y) // given y = sigmoid(x)
    },
    'relu': {
      fn: (x) => Math.max(0, x),
      dfn: (y) => y > 0 ? 1 : 0
    }
  };

  // Synthetic 2D Datasets
  function generateDataset(type = 'xor', numPoints = 120) {
    const data = [];
    if (type === 'xor') {
      for (let i = 0; i < numPoints; i++) {
        const x = (Math.random() - 0.5) * 4;
        const y = (Math.random() - 0.5) * 4;
        const label = (x * y > 0) ? 1 : 0;
        data.push({ x, y, label });
      }
    } else if (type === 'rings') {
      for (let i = 0; i < numPoints; i++) {
        const r = Math.random() < 0.5 ? Math.random() * 0.9 : 1.3 + Math.random() * 0.8;
        const theta = Math.random() * Math.PI * 2;
        const x = r * Math.cos(theta);
        const y = r * Math.sin(theta);
        const label = (r < 1.0) ? 1 : 0;
        data.push({ x, y, label });
      }
    } else if (type === 'spirals') {
      const half = Math.floor(numPoints / 2);
      for (let i = 0; i < half; i++) {
        const r = (i / half) * 2;
        const t = (i / half) * 3 * Math.PI;
        // Class 0
        data.push({ x: r * Math.cos(t), y: r * Math.sin(t), label: 0 });
        // Class 1 (opposite phase)
        data.push({ x: r * Math.cos(t + Math.PI), y: r * Math.sin(t + Math.PI), label: 1 });
      }
    }
    return data;
  }

  // Multi-Layer Perceptron (Input 2 -> Hidden1 -> Hidden2 -> Output 1)
  class MultiLayerPerceptron {
    constructor(topology = [2, 6, 6, 1], activation = 'tanh', lr = 0.05) {
      this.topology = topology;
      this.activationName = activation;
      this.act = ACTIVATIONS[activation] || ACTIVATIONS['tanh'];
      this.lr = lr;

      this.weights = [];
      this.biases = [];
      this.initWeights();
    }

    initWeights() {
      this.weights = [];
      this.biases = [];

      for (let l = 0; l < this.topology.length - 1; l++) {
        const inDim = this.topology[l];
        const outDim = this.topology[l + 1];

        // Xavier / Glorot initialization
        const limit = Math.sqrt(6 / (inDim + outDim));
        const layerW = [];
        for (let j = 0; j < outDim; j++) {
          const row = [];
          for (let i = 0; i < inDim; i++) {
            row.push((Math.random() * 2 - 1) * limit);
          }
          layerW.push(row);
        }
        this.weights.push(layerW);
        this.biases.push(new Array(outDim).fill(0));
      }
    }

    forward(input) {
      const activations = [input];
      let cur = input;

      for (let l = 0; l < this.weights.length; l++) {
        const W = this.weights[l];
        const b = this.biases[l];
        const next = [];
        const isOutput = (l === this.weights.length - 1);

        for (let j = 0; j < W.length; j++) {
          let sum = b[j];
          for (let i = 0; i < cur.length; i++) {
            sum += W[j][i] * cur[i];
          }
          // Output uses Sigmoid for binary probability [0, 1]
          next.push(isOutput ? ACTIVATIONS['sigmoid'].fn(sum) : this.act.fn(sum));
        }
        activations.push(next);
        cur = next;
      }

      return activations;
    }

    predict(x, y) {
      const acts = this.forward([x, y]);
      return acts[acts.length - 1][0];
    }

    trainStep(samples) {
      if (!samples || samples.length === 0) return 0;
      let totalLoss = 0;

      for (const sample of samples) {
        const x = [sample.x, sample.y];
        const target = sample.label;

        // 1. Forward pass
        const acts = this.forward(x);
        const output = acts[acts.length - 1][0];

        // Binary Cross-Entropy Loss
        const eps = 1e-12;
        const loss = - (target * Math.log(output + eps) + (1 - target) * Math.log(1 - output + eps));
        totalLoss += loss;

        // 2. Backward pass
        // dL/dOut * dOut/dz = output - target (for Sigmoid with Cross-Entropy)
        const deltas = [];
        const lastDelta = [output - target];
        deltas.unshift(lastDelta);

        for (let l = this.weights.length - 1; l > 0; l--) {
          const prevDelta = deltas[0];
          const W = this.weights[l];
          const curAct = acts[l];
          const curDelta = [];

          for (let i = 0; i < curAct.length; i++) {
            let error = 0;
            for (let j = 0; j < prevDelta.length; j++) {
              error += prevDelta[j] * W[j][i];
            }
            curDelta.push(error * this.act.dfn(curAct[i]));
          }
          deltas.unshift(curDelta);
        }

        // 3. Weight & Bias updates
        for (let l = 0; l < this.weights.length; l++) {
          const W = this.weights[l];
          const b = this.biases[l];
          const curDelta = deltas[l];
          const inAct = acts[l];

          for (let j = 0; j < W.length; j++) {
            b[j] -= this.lr * curDelta[j];
            for (let i = 0; i < W[j].length; i++) {
              W[j][i] -= this.lr * curDelta[j] * inAct[i];
            }
          }
        }
      }

      return totalLoss / samples.length;
    }
  }

  function initWorkbench(containerId) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    container.innerHTML = `
      <div class="mlp-workbench">
        <div class="mlp-header">
          <div class="mlp-title">Neural Network Backpropagation & Decision Boundary Lab</div>
        </div>
        <div class="mlp-grid">
          <div class="mlp-canvas-box">
            <canvas id="mlp-canvas" width="540" height="420" class="mlp-canvas"></canvas>
            <div style="font-size:0.75rem; color:#64748b; font-family:monospace; padding:0.4rem 0;">
              Click canvas to add Class 0 (Red) or Shift+Click for Class 1 (Blue)
            </div>
          </div>
          <div class="mlp-controls">
            <div class="mlp-card">
              <div class="mlp-card-title">Training Controls</div>
              <div class="mlp-btn-row">
                <button class="mlp-btn mlp-btn-primary" id="mlp-btn-play">Train / Pause</button>
                <button class="mlp-btn" id="mlp-btn-step">Step Epoch</button>
                <button class="mlp-btn" id="mlp-btn-reset">Reset Weights</button>
              </div>
            </div>
            <div class="mlp-card">
              <div class="mlp-card-title">Dataset & Architecture</div>
              <div class="mlp-group">
                <label>Dataset</label>
                <select id="mlp-dataset-select">
                  <option value="xor">XOR Quadrants</option>
                  <option value="rings">Concentric Rings</option>
                  <option value="spirals">Two Spirals</option>
                </select>
              </div>
              <div class="mlp-group">
                <label>Hidden Activation</label>
                <select id="mlp-act-select">
                  <option value="tanh">Hyperbolic Tangent (Tanh)</option>
                  <option value="relu">Rectified Linear Unit (ReLU)</option>
                  <option value="sigmoid">Sigmoid</option>
                </select>
              </div>
              <div class="mlp-group">
                <label>Learning Rate <span id="mlp-lr-val">0.05</span></label>
                <input type="range" id="mlp-lr-range" min="0.005" max="0.2" value="0.05" step="0.005">
              </div>
            </div>
            <div class="mlp-card">
              <div class="mlp-card-title">Loss History (Cross-Entropy)</div>
              <canvas id="mlp-loss-canvas" width="300" height="60" class="mlp-loss-sparkline"></canvas>
              <div style="font-size:0.75rem; color:#cbd5e1; font-family:monospace;" id="mlp-stats">
                Epoch: 0 | Loss: 0.0000
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#mlp-canvas');
    const ctx = canvas.getContext('2d');
    const lossCanvas = container.querySelector('#mlp-loss-canvas');
    const lossCtx = lossCanvas.getContext('2d');
    const playBtn = container.querySelector('#mlp-btn-play');
    const stepBtn = container.querySelector('#mlp-btn-step');
    const resetBtn = container.querySelector('#mlp-btn-reset');
    const datasetSel = container.querySelector('#mlp-dataset-select');
    const actSel = container.querySelector('#mlp-act-select');
    const lrRange = container.querySelector('#mlp-lr-range');
    const lrVal = container.querySelector('#mlp-lr-val');
    const statsEl = container.querySelector('#mlp-stats');

    let mlp = new MultiLayerPerceptron([2, 8, 8, 1], 'tanh', 0.05);
    let dataset = generateDataset('xor', 120);
    let lossHistory = [];
    let epoch = 0;
    let isTraining = false;
    let animId = null;

    function renderBoundary() {
      const res = 12; // grid resolution
      const w = canvas.width;
      const h = canvas.height;

      for (let py = 0; py < h; py += res) {
        for (let px = 0; px < w; px += res) {
          const normX = ((px / w) - 0.5) * 4;
          const normY = ((py / h) - 0.5) * 4;
          const pred = mlp.predict(normX, normY);

          // Color blend between class 0 (red) and class 1 (blue)
          const r = Math.round((1 - pred) * 239);
          const b = Math.round(pred * 246);
          ctx.fillStyle = `rgb(${r}, 30, ${b})`;
          ctx.fillRect(px, py, res, res);
        }
      }

      // Draw data samples
      for (const sample of dataset) {
        const px = (sample.x / 4 + 0.5) * w;
        const py = (sample.y / 4 + 0.5) * h;

        ctx.fillStyle = sample.label === 1 ? '#38bdf8' : '#ef4444';
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    function renderLoss() {
      lossCtx.clearRect(0, 0, lossCanvas.width, lossCanvas.height);
      if (lossHistory.length < 2) return;

      lossCtx.strokeStyle = '#38bdf8';
      lossCtx.lineWidth = 1.5;
      lossCtx.beginPath();

      const maxLoss = Math.max(1.0, ...lossHistory);
      for (let i = 0; i < lossHistory.length; i++) {
        const x = (i / (lossHistory.length - 1)) * lossCanvas.width;
        const y = lossCanvas.height - (lossHistory[i] / maxLoss) * (lossCanvas.height - 10) - 5;
        if (i === 0) lossCtx.moveTo(x, y);
        else lossCtx.lineTo(x, y);
      }
      lossCtx.stroke();
    }

    function step() {
      epoch++;
      const loss = mlp.trainStep(dataset);
      lossHistory.push(loss);
      if (lossHistory.length > 100) lossHistory.shift();

      statsEl.textContent = `Epoch: ${epoch} | Loss: ${loss.toFixed(4)}`;
      renderBoundary();
      renderLoss();
    }

    function loop() {
      if (isTraining) {
        for (let i = 0; i < 5; i++) step();
      }
      animId = requestAnimationFrame(loop);
    }

    playBtn.addEventListener('click', () => {
      isTraining = !isTraining;
      playBtn.textContent = isTraining ? 'Pause' : 'Train / Play';
    });

    stepBtn.addEventListener('click', step);

    resetBtn.addEventListener('click', () => {
      mlp = new MultiLayerPerceptron([2, 8, 8, 1], actSel.value, parseFloat(lrRange.value));
      lossHistory = [];
      epoch = 0;
      statsEl.textContent = 'Epoch: 0 | Loss: 0.0000';
      renderBoundary();
      renderLoss();
    });

    datasetSel.addEventListener('change', (e) => {
      dataset = generateDataset(e.target.value, 120);
      renderBoundary();
    });

    actSel.addEventListener('change', (e) => {
      mlp = new MultiLayerPerceptron([2, 8, 8, 1], e.target.value, parseFloat(lrRange.value));
      lossHistory = [];
      epoch = 0;
      renderBoundary();
    });

    lrRange.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      lrVal.textContent = val.toFixed(3);
      mlp.lr = val;
    });

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const normX = ((px / canvas.width) - 0.5) * 4;
      const normY = ((py / canvas.height) - 0.5) * 4;
      const label = e.shiftKey ? 1 : 0;
      dataset.push({ x: normX, y: normY, label });
      renderBoundary();
    });

    renderBoundary();
    animId = requestAnimationFrame(loop);

    return {
      mlp,
      dataset,
      destroy: () => {
        if (animId) cancelAnimationFrame(animId);
      }
    };
  }

  return {
    ACTIVATIONS,
    generateDataset,
    MultiLayerPerceptron,
    initWorkbench
  };
});
