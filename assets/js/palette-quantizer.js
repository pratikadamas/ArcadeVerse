/**
 * assets/js/palette-quantizer.js
 * In-Browser Retro Hardware Palette Quantizer & WCAG Contrast Matrix Tool
 * Pure Vanilla JS, zero dependencies, zero emojis.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PaletteQuantizer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Hardware Palettes
  const PALETTES = {
    'pico8': {
      name: 'PICO-8 (16 Colors)',
      colors: [
        '#000000', '#1D2B53', '#7E2553', '#008751',
        '#AB5236', '#5F574F', '#C2C3C7', '#FFF1E8',
        '#FF004D', '#FFA300', '#FFEC27', '#00E436',
        '#29ADFF', '#83769C', '#FF77A8', '#FFCCAA'
      ]
    },
    'gameboy': {
      name: 'Game Boy DMG (4 Greens)',
      colors: [
        '#0F380F', '#306230', '#8BAC0F', '#9BBC0F'
      ]
    },
    'cga': {
      name: 'CGA Mode 4 (Palette 1 High)',
      colors: [
        '#000000', '#55FFFF', '#FF55FF', '#FFFFFF'
      ]
    },
    'nes54': {
      name: 'NES Standard 54',
      colors: [
        '#626262', '#001FB2', '#2404C8', '#5200B2', '#730076', '#800034', '#730B00', '#522800',
        '#244400', '#005100', '#005400', '#004C32', '#003C76', '#000000', '#ABABAB', '#0D57FF',
        '#4B30FF', '#8A13FF', '#BC08D6', '#D21269', '#C72E00', '#9D5400', '#607B00', '#208E00',
        '#009700', '#008F61', '#007CBE', '#000000', '#FFFFFF', '#66A4FF', '#A38BF8', '#DF7BFF',
        '#FF76DA', '#FF7696', '#FF9248', '#E6B800', '#A5DA00', '#58ED00', '#32F343', '#2FE49C',
        '#38CCFF', '#4E4E4E', '#FFFFFF', '#BEF9FF', '#D8D4FF', '#F1CEFF', '#FFC9F7', '#FFCAD6',
        '#FFDEB5', '#FFF299', '#E0FFA5', '#BAFFB5', '#A5FFCD', '#A1F6F5', '#A9E8FF', '#A0A0A0'
      ]
    }
  };

  function hexToRgb(hex) {
    if (!hex) return { r: 0, g: 0, b: 0 };
    let clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean.split('').map(c => c + c).join('');
    }
    const num = parseInt(clean, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }

  function rgbToHex(r, g, b) {
    const toHex = (c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  }

  // Perceptual color distance (weighted Euclidean)
  function colorDistance(rgb1, rgb2) {
    const rmean = (rgb1.r + rgb2.r) / 2;
    const r = rgb1.r - rgb2.r;
    const g = rgb1.g - rgb2.g;
    const b = rgb1.b - rgb2.b;
    return Math.sqrt((((512 + rmean) * r * r) >> 8) + 4 * g * g + (((767 - rmean) * b * b) >> 8));
  }

  // Map any RGB to closest palette entry
  function findNearestPaletteColor(rgb, paletteColors) {
    let minDistance = Infinity;
    let closest = paletteColors[0];
    for (let i = 0; i < paletteColors.length; i++) {
      const pRgb = hexToRgb(paletteColors[i]);
      const dist = colorDistance(rgb, pRgb);
      if (dist < minDistance) {
        minDistance = dist;
        closest = paletteColors[i];
      }
    }
    return closest;
  }

  // W3C WCAG 2.1 Relative Luminance
  function getRelativeLuminance(rgb) {
    const sRGB = [rgb.r / 255, rgb.g / 255, rgb.b / 255];
    const linear = sRGB.map(val => {
      return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }

  // W3C WCAG 2.1 Contrast Ratio: (L1 + 0.05) / (L2 + 0.05)
  function getContrastRatio(hex1, hex2) {
    const rgb1 = hexToRgb(hex1);
    const rgb2 = hexToRgb(hex2);
    const l1 = getRelativeLuminance(rgb1);
    const l2 = getRelativeLuminance(rgb2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    const ratio = (lighter + 0.05) / (darker + 0.05);
    return Math.round(ratio * 100) / 100;
  }

  // Evaluate WCAG Level
  function getWcagRating(ratio) {
    if (ratio >= 7.0) {
      return { rating: 'AAA', pass: true };
    } else if (ratio >= 4.5) {
      return { rating: 'AA', pass: true };
    } else if (ratio >= 3.0) {
      return { rating: 'AA Large', pass: true };
    } else {
      return { rating: 'Fail', pass: false };
    }
  }

  // Generate NxN Contrast Matrix
  function generateContrastMatrix(colors) {
    const matrix = [];
    for (let i = 0; i < colors.length; i++) {
      const row = [];
      for (let j = 0; j < colors.length; j++) {
        const ratio = getContrastRatio(colors[i], colors[j]);
        const evalResult = getWcagRating(ratio);
        row.push({
          fg: colors[i],
          bg: colors[j],
          ratio: ratio,
          rating: evalResult.rating,
          pass: evalResult.pass
        });
      }
      matrix.push(row);
    }
    return matrix;
  }

  // Quantize an ImageData buffer in-place
  function quantizeImageData(imageData, paletteColors) {
    const data = imageData.data;
    const cache = {};
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const key = `${r},${g},${b}`;
      let matchedHex = cache[key];
      if (!matchedHex) {
        matchedHex = findNearestPaletteColor({ r, g, b }, paletteColors);
        cache[key] = matchedHex;
      }
      const matchedRgb = hexToRgb(matchedHex);
      data[i] = matchedRgb.r;
      data[i + 1] = matchedRgb.g;
      data[i + 2] = matchedRgb.b;
      // data[i+3] alpha left unchanged
    }
    return imageData;
  }

  // UI Controller helper
  function createWorkbench(containerId, options) {
    if (typeof document === 'undefined') return null;
    const container = document.getElementById(containerId);
    if (!container) return null;

    let currentPaletteKey = (options && options.palette) || 'pico8';
    let palette = PALETTES[currentPaletteKey].colors;

    function render() {
      container.innerHTML = `
        <div class="palette-quantizer-workbench">
          <div class="pq-header">
            <div class="pq-title">Retro Palette Quantizer & WCAG Contrast Matrix</div>
          </div>
          <div class="pq-controls-bar">
            <div class="pq-control-group">
              <label>Hardware Palette</label>
              <select id="pq-palette-select">
                <option value="pico8" ${currentPaletteKey === 'pico8' ? 'selected' : ''}>PICO-8 (16 Colors)</option>
                <option value="gameboy" ${currentPaletteKey === 'gameboy' ? 'selected' : ''}>Game Boy DMG (4 Greens)</option>
                <option value="cga" ${currentPaletteKey === 'cga' ? 'selected' : ''}>CGA Mode 4 (Palette 1)</option>
                <option value="nes54" ${currentPaletteKey === 'nes54' ? 'selected' : ''}>NES 54 (Standard)</option>
              </select>
            </div>
            <div class="pq-control-group">
              <label>Color Matcher</label>
              <input type="color" id="pq-color-picker" value="#3a86ff">
            </div>
            <div class="pq-control-group">
              <label>Nearest Match</label>
              <div id="pq-color-match-output" style="font-family: monospace; font-size: 0.85rem; padding: 0.4rem 0;">-</div>
            </div>
          </div>
          <div class="pq-preview-grid">
            <div class="pq-card">
              <div class="pq-card-title">Palette Swatches (${PALETTES[currentPaletteKey].name})</div>
              <div class="pq-swatch-list" id="pq-swatches"></div>
            </div>
            <div class="pq-card">
              <div class="pq-card-title">Procedural Test Pattern (Quantized)</div>
              <div class="pq-canvas-container">
                <canvas id="pq-canvas" width="160" height="120" class="pq-canvas"></canvas>
              </div>
            </div>
          </div>
          <div class="pq-card">
            <div class="pq-card-title">WCAG 2.1 Contrast Matrix (Foreground vs Background)</div>
            <div class="pq-matrix-wrapper" id="pq-matrix-container"></div>
          </div>
        </div>
      `;

      updateSwatches();
      updateTestCanvas();
      updateMatrix();
      bindEvents();
    }

    function updateSwatches() {
      const swatchesEl = container.querySelector('#pq-swatches');
      if (!swatchesEl) return;
      swatchesEl.innerHTML = palette.map(hex => `
        <div class="pq-swatch-chip">
          <div class="pq-swatch-color" style="background: ${hex};"></div>
          <span>${hex}</span>
        </div>
      `).join('');
    }

    function updateTestCanvas() {
      const canvas = container.querySelector('#pq-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      // Draw colorful radial gradient
      const grad = ctx.createRadialGradient(80, 60, 5, 80, 60, 75);
      grad.addColorStop(0, '#ffbe0b');
      grad.addColorStop(0.33, '#fb5607');
      grad.addColorStop(0.66, '#ff006e');
      grad.addColorStop(1, '#3a86ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 160, 120);

      // Quantize canvas
      const imgData = ctx.getImageData(0, 0, 160, 120);
      quantizeImageData(imgData, palette);
      ctx.putImageData(imgData, 0, 0);
    }

    function updateMatrix() {
      const matrixContainer = container.querySelector('#pq-matrix-container');
      if (!matrixContainer) return;
      // If palette is large (e.g. NES 54), show first 16 for matrix display
      const matrixColors = palette.slice(0, 16);
      const matrix = generateContrastMatrix(matrixColors);

      let html = '<table class="pq-matrix-table"><thead><tr><th class="sticky-col">FG / BG</th>';
      for (let j = 0; j < matrixColors.length; j++) {
        html += `<th style="background:${matrixColors[j]}; color:${getContrastRatio(matrixColors[j], '#000000') > 4.5 ? '#000' : '#fff'}; font-size: 0.65rem;">${j}</th>`;
      }
      html += '</tr></thead><tbody>';

      for (let i = 0; i < matrix.length; i++) {
        html += `<tr><th class="sticky-col" style="background:${matrixColors[i]}; color:${getContrastRatio(matrixColors[i], '#000000') > 4.5 ? '#000' : '#fff'}; font-size: 0.65rem;">${i}</th>`;
        for (let j = 0; j < matrix[i].length; j++) {
          const cell = matrix[i][j];
          let badgeClass = 'pq-badge-fail';
          if (cell.rating === 'AAA') badgeClass = 'pq-badge-aaa';
          else if (cell.rating.startsWith('AA')) badgeClass = 'pq-badge-aa';

          html += `<td>
            <span class="pq-badge ${badgeClass}">${cell.rating}</span>
            <span class="pq-ratio-value">${cell.ratio.toFixed(1)}:1</span>
          </td>`;
        }
        html += '</tr>';
      }
      html += '</tbody></table>';
      matrixContainer.innerHTML = html;
    }

    function bindEvents() {
      const sel = container.querySelector('#pq-palette-select');
      if (sel) {
        sel.addEventListener('change', (e) => {
          currentPaletteKey = e.target.value;
          palette = PALETTES[currentPaletteKey].colors;
          updateSwatches();
          updateTestCanvas();
          updateMatrix();
          handleColorMatch();
        });
      }

      const picker = container.querySelector('#pq-color-picker');
      if (picker) {
        picker.addEventListener('input', handleColorMatch);
      }
      handleColorMatch();
    }

    function handleColorMatch() {
      const picker = container.querySelector('#pq-color-picker');
      const out = container.querySelector('#pq-color-match-output');
      if (!picker || !out) return;
      const rgb = hexToRgb(picker.value);
      const matched = findNearestPaletteColor(rgb, palette);
      out.innerHTML = `<span style="display:inline-block; width:12px; height:12px; background:${matched}; vertical-align:middle; margin-right:4px; border:1px solid #fff;"></span> ${matched}`;
    }

    render();

    return {
      setPalette: (key) => {
        if (PALETTES[key]) {
          currentPaletteKey = key;
          palette = PALETTES[key].colors;
          render();
        }
      }
    };
  }

  return {
    PALETTES,
    hexToRgb,
    rgbToHex,
    colorDistance,
    findNearestPaletteColor,
    getRelativeLuminance,
    getContrastRatio,
    getWcagRating,
    generateContrastMatrix,
    quantizeImageData,
    createWorkbench
  };
});
