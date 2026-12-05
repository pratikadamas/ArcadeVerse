/**
 * kaleidoscope-symmetry-lab.js
 * 2D Kaleidoscope Dihedral Symmetry (D_n) & Wallpaper Group Tile Lab.
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external libs, zero emojis.
 */

'use strict';

function reflectPoint(p, angleRad) {
  const c = Math.cos(2 * angleRad);
  const s = Math.sin(2 * angleRad);
  return { x: p.x * c + p.y * s, y: p.x * s - p.y * c };
}

function rotatePoint(p, angleRad) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

function dihedralOrbit(p, n = 6) {
  const orbit = [];
  for (let k = 0; k < n; k++) {
    const theta = (2 * Math.PI * k) / n;
    const rot = rotatePoint(p, theta);
    orbit.push(rot);
    orbit.push(reflectPoint(rot, theta / 2));
  }
  return orbit;
}

class KaleidoscopeSymmetryLab {
  constructor(containerId = 'kaleidoscope-symmetry-lab') {
    this.n = 8;
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { reflectPoint, rotatePoint, dihedralOrbit, KaleidoscopeSymmetryLab };
}
if (typeof window !== 'undefined') {
  window.KaleidoscopeSymmetryLab = KaleidoscopeSymmetryLab;
}
