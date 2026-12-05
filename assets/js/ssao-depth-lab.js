/**
 * Screen-Space Ambient Occlusion (SSAO) Horizon-Based Depth-Buffer Lab
 * Pure Vanilla JS + ImageData synthetic depth buffer, hemisphere occlusion
 * sampling with radius/bias controls, and [0, 1] occlusion clamping.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SSAODepthLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function computeSSAO(depthBuffer, width, height, radius, bias) {
    const r = Math.max(1, radius || 4);
    const b = bias !== undefined ? bias : 0.02;
    const ao = new Float32Array(width * height);
    const offsets = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]
    ];

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const centerZ = depthBuffer[idx];
        let occluded = 0;

        for (let k = 0; k < offsets.length; k++) {
          const sx = Math.max(0, Math.min(width - 1, Math.round(x + offsets[k][0] * r)));
          const sy = Math.max(0, Math.min(height - 1, Math.round(y + offsets[k][1] * r)));
          const sampleZ = depthBuffer[sy * width + sx];
          if (sampleZ < centerZ - b) {
            occluded += 1;
          }
        }

        const val = 1 - occluded / offsets.length;
        ao[idx] = Math.max(0, Math.min(1, val));
      }
    }
    return ao;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'ssao-lab-shell';

    const header = document.createElement('div');
    header.className = 'ssao-lab-header';
    header.innerHTML = '<h2>SSAO Depth-Buffer Occlusion Lab</h2><p>Hemisphere Kernel Sampling with Radius &amp; Bias Controls</p>';

    const controls = document.createElement('div');
    controls.className = 'ssao-lab-controls';
    controls.innerHTML =
      '<label>Radius <input type="range" min="1" max="12" step="1" value="5" data-role="rad"></label>' +
      '<label>Bias <input type="range" min="0" max="0.2" step="0.01" value="0.02" data-role="bias"></label>';

    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 150;
    canvas.className = 'ssao-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const radEl = controls.querySelector('[data-role="rad"]');
    const biasEl = controls.querySelector('[data-role="bias"]');

    function render() {
      const w = canvas.width;
      const h = canvas.height;
      const depth = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - w * 0.5, y - h * 0.5);
          depth[y * w + x] = d < 40 ? 0.35 : 0.85;
        }
      }
      const ao = computeSSAO(depth, w, h, parseInt(radEl.value, 10), parseFloat(biasEl.value));
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(w, h);
      for (let i = 0; i < ao.length; i++) {
        const c = Math.round(ao[i] * 255);
        img.data[i * 4] = c;
        img.data[i * 4 + 1] = c;
        img.data[i * 4 + 2] = c;
        img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }

    radEl.addEventListener('input', render);
    biasEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    computeSSAO: computeSSAO,
    initUI: initUI
  };
}));
