/**
 * Interactive Room-Mode Standing-Wave Eigenfrequency & Bass-Trap Placement Lab
 * Pure Vanilla JS + CSS3 rectangular room modal solver f_{nx,ny,nz}.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RoomModesLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SPEED_OF_SOUND = 343.0;

  function computeRoomModes(L, W, H, maxOrder) {
    const M = maxOrder || 4;
    const modes = [];
    for (let nx = 0; nx <= M; nx++) {
      for (let ny = 0; ny <= M; ny++) {
        for (let nz = 0; nz <= M; nz++) {
          if (nx === 0 && ny === 0 && nz === 0) continue;
          const freq = (SPEED_OF_SOUND / 2) * Math.hypot(nx / L, ny / W, nz / H);
          const nonZero = (nx > 0 ? 1 : 0) + (ny > 0 ? 1 : 0) + (nz > 0 ? 1 : 0);
          const type = nonZero === 1 ? 'axial' : (nonZero === 2 ? 'tangential' : 'oblique');
          modes.push({ nx: nx, ny: ny, nz: nz, freq: freq, type: type });
        }
      }
    }
    modes.sort(function (a, b) { return a.freq - b.freq; });
    return modes;
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'modes-lab-shell';
    root.innerHTML = '<h2>Room-Mode Eigenfrequency Lab</h2><p>Axial, Tangential &amp; Oblique Standing Waves</p>';
    const pre = document.createElement('pre');
    pre.className = 'modes-lab-output';
    const modes = computeRoomModes(5.0, 4.0, 2.8, 3).slice(0, 8);
    pre.textContent = modes.map(function (m) {
      return '(' + m.nx + ',' + m.ny + ',' + m.nz + ') ' + m.type + ': ' + m.freq.toFixed(1) + ' Hz';
    }).join('\n');
    root.appendChild(pre);
    container.appendChild(root);
    return { render: function () {} };
  }

  return {
    SPEED_OF_SOUND: SPEED_OF_SOUND,
    computeRoomModes: computeRoomModes,
    initUI: initUI
  };
}));
