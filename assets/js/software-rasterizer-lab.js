/**
 * software-rasterizer-lab.js
 * Pure-JS ImageData Software Scanline Triangle Rasterizer with Z-buffer
 * and toggleable Affine vs Perspective-Correct (u/z, v/z, 1/z) UV mapping.
 * Pure Vanilla JS / ImageData / CSS3 — zero WebGL/Three.js, zero emojis.
 */

'use strict';

/**
 * Compute 2D edge function (signed area * 2) for triangle (a, b, p).
 */
function edgeFunction(a, b, p) {
  return (p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x);
}

/**
 * Compute barycentric coordinates (w0, w1, w2) of point p in triangle (v0, v1, v2).
 * Returns null if degenerate (area == 0).
 */
function barycentricCoords(v0, v1, v2, p) {
  const area = edgeFunction(v0, v1, v2);
  if (Math.abs(area) < 1e-8) return null;
  const w0 = edgeFunction(v1, v2, p) / area;
  const w1 = edgeFunction(v2, v0, p) / area;
  const w2 = edgeFunction(v0, v1, p) / area;
  return { w0, w1, w2 };
}

/**
 * Interpolate depth and UV coordinates using either affine or perspective-correct (1/z) interpolation.
 */
function interpolateVertexAttributes(v0, v1, v2, w0, w1, w2, perspectiveCorrect = true) {
  if (!perspectiveCorrect) {
    return {
      z: w0 * v0.z + w1 * v1.z + w2 * v2.z,
      u: w0 * v0.u + w1 * v1.u + w2 * v2.u,
      v: w0 * v0.v + w1 * v1.v + w2 * v2.v
    };
  }
  const invZ0 = 1 / v0.z;
  const invZ1 = 1 / v1.z;
  const invZ2 = 1 / v2.z;
  const invZ = w0 * invZ0 + w1 * invZ1 + w2 * invZ2;
  const z = 1 / invZ;
  const u = (w0 * v0.u * invZ0 + w1 * v1.u * invZ1 + w2 * v2.u * invZ2) * z;
  const v = (w0 * v0.v * invZ0 + w1 * v1.v * invZ1 + w2 * v2.v * invZ2) * z;
  return { z, u, v };
}

class SoftwareRasterizer {
  constructor(width = 320, height = 240) {
    this.width = width;
    this.height = height;
    this.colorBuffer = new Uint8ClampedArray(width * height * 4);
    this.zBuffer = new Float32Array(width * height);
    this.clear();
  }

  clear(r = 11, g = 16, b = 23) {
    for (let i = 0; i < this.width * this.height; i++) {
      this.zBuffer[i] = Infinity;
      const idx = i * 4;
      this.colorBuffer[idx] = r;
      this.colorBuffer[idx + 1] = g;
      this.colorBuffer[idx + 2] = b;
      this.colorBuffer[idx + 3] = 255;
    }
  }

  /**
   * Sample a procedural 8x8 checkerboard texture at (u, v).
   */
  static sampleChecker(u, v) {
    const iu = Math.floor(u * 8) & 1;
    const iv = Math.floor(v * 8) & 1;
    return (iu ^ iv) === 0 ? [56, 189, 248] : [15, 23, 42];
  }

  rasterizeTriangle(v0, v1, v2, perspectiveCorrect = true) {
    const minX = Math.max(0, Math.floor(Math.min(v0.x, v1.x, v2.x)));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(v0.x, v1.x, v2.x)));
    const minY = Math.max(0, Math.floor(Math.min(v0.y, v1.y, v2.y)));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(v0.y, v1.y, v2.y)));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const bc = barycentricCoords(v0, v1, v2, { x: x + 0.5, y: y + 0.5 });
        if (!bc) continue;
        if (bc.w0 < 0 || bc.w1 < 0 || bc.w2 < 0) continue;

        const attr = interpolateVertexAttributes(v0, v1, v2, bc.w0, bc.w1, bc.w2, perspectiveCorrect);
        const pIdx = y * this.width + x;
        if (attr.z < this.zBuffer[pIdx]) {
          this.zBuffer[pIdx] = attr.z;
          const [r, g, b] = SoftwareRasterizer.sampleChecker(attr.u, attr.v);
          const cIdx = pIdx * 4;
          this.colorBuffer[cIdx] = r;
          this.colorBuffer[cIdx + 1] = g;
          this.colorBuffer[cIdx + 2] = b;
          this.colorBuffer[cIdx + 3] = 255;
        }
      }
    }
  }
}

class SoftwareRasterizerLab {
  constructor(containerId = 'software-rasterizer-lab') {
    this.perspectiveCorrect = true;
    this.angle = 0;
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._rast = new SoftwareRasterizer(320, 240);
    this._buildUI();
    this._loop();
  }

  _buildUI() {
    this._container.innerHTML = '';
    this._container.className = 'srl-studio';

    const bar = document.createElement('div');
    bar.className = 'srl-controls';
    const btn = document.createElement('button');
    btn.className = 'srl-btn';
    btn.textContent = 'Mode: Perspective-Correct (1/z)';
    btn.addEventListener('click', () => {
      this.perspectiveCorrect = !this.perspectiveCorrect;
      btn.textContent = this.perspectiveCorrect ? 'Mode: Perspective-Correct (1/z)' : 'Mode: Affine (PS1 Warp)';
    });
    bar.appendChild(btn);
    this._container.appendChild(bar);

    this._canvas = document.createElement('canvas');
    this._canvas.width = 320;
    this._canvas.height = 240;
    this._canvas.className = 'srl-canvas';
    this._container.appendChild(this._canvas);
    this._ctx = this._canvas.getContext('2d');
    this._imgData = this._ctx.createImageData(320, 240);
  }

  _loop() {
    this.angle += 0.02;
    this._rast.clear();
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const project = (x, y, z, u, v) => {
      const rx = x * cos - z * sin;
      const rz = x * sin + z * cos + 3.0;
      const s = 220 / rz;
      return { x: 160 + rx * s, y: 120 + y * s, z: rz, u, v };
    };
    const p0 = project(-1, -1, 0, 0, 0);
    const p1 = project(1, -1, 0, 1, 0);
    const p2 = project(1, 1, 0, 1, 1);
    const p3 = project(-1, 1, 0, 0, 1);
    this._rast.rasterizeTriangle(p0, p1, p2, this.perspectiveCorrect);
    this._rast.rasterizeTriangle(p0, p2, p3, this.perspectiveCorrect);
    this._imgData.data.set(this._rast.colorBuffer);
    this._ctx.putImageData(this._imgData, 0, 0);
    requestAnimationFrame(() => this._loop());
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { edgeFunction, barycentricCoords, interpolateVertexAttributes, SoftwareRasterizer, SoftwareRasterizerLab };
}

if (typeof window !== 'undefined') {
  window.SoftwareRasterizer = SoftwareRasterizer;
  window.SoftwareRasterizerLab = SoftwareRasterizerLab;
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('software-rasterizer-lab')) new SoftwareRasterizerLab('software-rasterizer-lab');
  });
}
