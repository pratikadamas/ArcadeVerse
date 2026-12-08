/**
 * Color-Blindness Palette Simulator (Protanopia/Deuteranopia/Tritanopia) Preview (#2628)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CvdPreviewToggle = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const CVD_MATRICES = {
    normal: [
      1, 0, 0, 0, 0,
      0, 1, 0, 0, 0,
      0, 0, 1, 0, 0,
      0, 0, 0, 1, 0,
    ],
    protanopia: [
      0.567, 0.433, 0, 0, 0,
      0.558, 0.442, 0, 0, 0,
      0, 0.242, 0.758, 0, 0,
      0, 0, 0, 1, 0,
    ],
    deuteranopia: [
      0.625, 0.375, 0, 0, 0,
      0.7, 0.3, 0, 0, 0,
      0, 0.3, 0.7, 0, 0,
      0, 0, 0, 1, 0,
    ],
    tritanopia: [
      0.95, 0.05, 0, 0, 0,
      0, 0.433, 0.567, 0, 0,
      0, 0.475, 0.525, 0, 0,
      0, 0, 0, 1, 0,
    ],
  };

  function mountCvdPreviewToggle(container, targetEl) {
    if (typeof document === 'undefined' || !container) return null;
    const target = targetEl || document.documentElement;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'cvd-svg-defs');
    svg.innerHTML = Object.entries(CVD_MATRICES)
      .map(([mode, m]) => `<filter id="cvd-${mode}"><feColorMatrix type="matrix" values="${m.join(' ')}" /></filter>`)
      .join('');
    document.body.appendChild(svg);

    container.innerHTML = `
      <label class="cvd-control">
        <span>CVD Preview:</span>
        <select class="cvd-select">
          <option value="normal">Normal</option>
          <option value="protanopia">Protanopia</option>
          <option value="deuteranopia">Deuteranopia</option>
          <option value="tritanopia">Tritanopia</option>
        </select>
      </label>
    `;
    const sel = container.querySelector('.cvd-select');
    sel.addEventListener('change', () => {
      const mode = sel.value;
      target.style.filter = mode === 'normal' ? '' : `url(#cvd-${mode})`;
    });
    return { sel };
  }

  return { CVD_MATRICES, mountCvdPreviewToggle };
}));
