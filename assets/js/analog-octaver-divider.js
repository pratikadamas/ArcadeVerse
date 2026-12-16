/* ============================================================================
 * ArcadeVerse — Zero-Crossing Flip-Flop Subharmonic Octave Divider (-1/-2 Oct)
 * Pure Vanilla JS/Web Audio/CSS3 (UMD), zero external dependencies, zero emojis.
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AnalogOctaverDivider = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  class FlipFlopOctaver {
    constructor(threshold = 0.05) {
      this.threshold = threshold;
      this.armed = true;
      this.oct1 = 1;
      this.oct2 = 1;
    }

    processBuffer(samples) {
      const n = samples.length;
      const outOct1 = new Float64Array(n);
      const outOct2 = new Float64Array(n);

      for (let i = 0; i < n; i++) {
        const x = samples[i];
        if (Math.abs(x) < this.threshold * 0.25) {
          outOct1[i] = 0;
          outOct2[i] = 0;
          continue;
        }
        if (this.armed && x > this.threshold) {
          this.armed = false;
          this.oct1 = -this.oct1;
          if (this.oct1 > 0) this.oct2 = -this.oct2;
        } else if (!this.armed && x < -this.threshold) {
          this.armed = true;
        }
        outOct1[i] = this.oct1;
        outOct2[i] = this.oct2;
      }
      return { oct1: outOct1, oct2: outOct2 };
    }
  }

  function mount(container) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) throw new Error('AnalogOctaverDivider: container not found');
    el.classList.add('av-octaver-lab');
    el.innerHTML = `<canvas class="av-octaver-canvas" width="640" height="240"></canvas>`;
    const canvas = el.querySelector('.av-octaver-canvas');
    const ctx = canvas.getContext('2d');
    const input = Float64Array.from({ length: 240 }, (_, i) => Math.sin(i * 0.25));
    const { oct1 } = new FlipFlopOctaver(0.1).processBuffer(input);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    oct1.forEach((v, i) => {
      const x = (i / (oct1.length - 1)) * canvas.width;
      const y = canvas.height / 2 - v * 70;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    return { oct1 };
  }

  return { FlipFlopOctaver, mount };
});
