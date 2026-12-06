/**
 * Dynamic Loudness-Equalized Fletcher-Munson Contour Compensation Lab
 * Pure Vanilla JS + Web Audio API ISO 226 equal-loudness phon-curve interpolator
 * and dynamic loudness-compensation EQ contour plotter.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FletcherMunsonEQ = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Simplified ISO 226 anchor points (freq Hz -> [alpha_f, L_U, T_f])
  const ISO_TABLE = [
    { f: 20, a: 0.532, lu: -31.6, tf: 78.5 },
    { f: 50, a: 0.419, lu: -18.6, tf: 44.0 },
    { f: 100, a: 0.348, lu: -10.3, tf: 26.5 },
    { f: 250, a: 0.270, lu: -2.4, tf: 11.4 },
    { f: 500, a: 0.227, lu: 0.0, tf: 4.4 },
    { f: 1000, a: 0.200, lu: 0.0, tf: 2.4 },
    { f: 2000, a: 0.195, lu: 1.0, tf: -1.3 },
    { f: 4000, a: 0.201, lu: 1.0, tf: -5.4 },
    { f: 8000, a: 0.215, lu: -4.0, tf: 11.3 },
    { f: 12500, a: 0.240, lu: -12.0, tf: 12.3 }
  ];

  function interpolateISOParams(freq) {
    const f = Math.max(20, Math.min(12500, freq));
    for (let i = 0; i < ISO_TABLE.length - 1; i++) {
      const p0 = ISO_TABLE[i];
      const p1 = ISO_TABLE[i + 1];
      if (f >= p0.f && f <= p1.f) {
        const t = (Math.log(f) - Math.log(p0.f)) / (Math.log(p1.f) - Math.log(p0.f));
        return {
          a: p0.a + t * (p1.a - p0.a),
          lu: p0.lu + t * (p1.lu - p0.lu),
          tf: p0.tf + t * (p1.tf - p0.tf)
        };
      }
    }
    return ISO_TABLE[ISO_TABLE.length - 1];
  }

  /**
   * Computes ISO 226 SPL (dB) required at frequency f for a given loudness (phon).
   */
  function iso226SPL(freq, phon) {
    const p = interpolateISOParams(freq);
    const af = p.a;
    const bf =
      0.4 * Math.pow(10, (phon + p.lu) / 10 - 9) -
      Math.pow(10, 0.4 * (p.tf + p.lu) / 10 - 9) +
      0.005135;
    const lp = (10 / af) * Math.log10(Math.max(1e-12, bf)) - p.lu + 94;
    return lp;
  }

  /**
   * Computes relative loudness compensation gain (dB) referenced to 1 kHz = 0 dB.
   */
  function compensationGainDB(freq, phon) {
    if (Math.abs(freq - 1000) < 1e-6) return 0;
    return iso226SPL(freq, phon) - iso226SPL(1000, phon);
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'fm-lab-shell';

    const header = document.createElement('div');
    header.className = 'fm-lab-header';
    header.innerHTML = '<h2>Fletcher-Munson Equal-Loudness Lab</h2><p>ISO 226 Phon Contours &amp; Dynamic Loudness Compensation</p>';

    const controls = document.createElement('div');
    controls.className = 'fm-lab-controls';
    controls.innerHTML =
      '<label>Listening Level (phon) <input type="range" min="20" max="90" step="5" value="40" data-role="phon"></label>' +
      '<span class="fm-status" data-role="status">40 phon</span>';

    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 240;
    canvas.className = 'fm-lab-canvas';

    root.appendChild(header);
    root.appendChild(controls);
    root.appendChild(canvas);
    container.appendChild(root);

    const phonEl = controls.querySelector('[data-role="phon"]');
    const statusEl = controls.querySelector('[data-role="status"]');

    function render() {
      const phon = parseFloat(phonEl.value);
      statusEl.textContent = phon + ' phon';

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#7ee787';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 0; x <= canvas.width; x += 4) {
        const t = x / canvas.width;
        const freq = 20 * Math.pow(12500 / 20, t);
        const spl = iso226SPL(freq, phon);
        const y = canvas.height - 20 - (spl / 110) * (canvas.height - 40);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    phonEl.addEventListener('input', render);
    render();
    return { render: render };
  }

  return {
    iso226SPL: iso226SPL,
    compensationGainDB: compensationGainDB,
    initUI: initUI
  };
}));
