/**
 * subdivision-cage-lab.js
 * Catmull-Clark Subdivision Surface & Chaikin Corner-Cutting 2D/3D Cage Lab.
 * Implements Chaikin (1/4, 3/4) curve subdivision and Catmull-Clark quad-mesh
 * subdivision with interactive 2D Canvas viewer.
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

/**
 * Chaikin corner-cutting (1/4, 3/4) for 2D polylines.
 * @param {Array<{x:number,y:number}>} pts
 * @param {number} iterations
 * @param {boolean} closed
 * @returns {Array<{x:number,y:number}>}
 */
function chaikinSubdivide(pts, iterations = 1, closed = true) {
  let cur = pts.map(p => ({ x: p.x, y: p.y }));
  for (let it = 0; it < iterations; it++) {
    if (cur.length < 2) break;
    const next = [];
    const n = cur.length;
    if (!closed) next.push({ x: cur[0].x, y: cur[0].y });
    const limit = closed ? n : n - 1;
    for (let i = 0; i < limit; i++) {
      const a = cur[i];
      const b = cur[(i + 1) % n];
      next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
      next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
    }
    if (!closed) next.push({ x: cur[n - 1].x, y: cur[n - 1].y });
    cur = next;
  }
  return cur;
}

class QuadMesh {
  /**
   * @param {Array<{x:number,y:number,z:number}>} vertices
   * @param {Array<[number,number,number,number]>} faces
   */
  constructor(vertices, faces) {
    this.vertices = vertices.map(v => ({ x: v.x, y: v.y, z: v.z }));
    this.faces = faces.map(f => [...f]);
  }

  static createCube(size = 1) {
    const s = size;
    const v = [
      { x: -s, y: -s, z: -s }, { x: s, y: -s, z: -s },
      { x: s, y: s, z: -s }, { x: -s, y: s, z: -s },
      { x: -s, y: -s, z: s }, { x: s, y: -s, z: s },
      { x: s, y: s, z: s }, { x: -s, y: s, z: s }
    ];
    const f = [
      [0, 3, 2, 1], [4, 5, 6, 7],
      [0, 1, 5, 4], [2, 3, 7, 6],
      [0, 4, 7, 3], [1, 2, 6, 5]
    ];
    return new QuadMesh(v, f);
  }

  /**
   * Perform one Catmull-Clark subdivision step.
   * For a closed quad mesh: V' = V + E + F, F' = 4 * F.
   * @returns {QuadMesh}
   */
  subdivideCatmullClark() {
    const V = this.vertices.length;
    const F = this.faces.length;

    // 1. Face points
    const facePts = this.faces.map(f => {
      let sx = 0, sy = 0, sz = 0;
      for (const vi of f) {
        sx += this.vertices[vi].x;
        sy += this.vertices[vi].y;
        sz += this.vertices[vi].z;
      }
      const k = f.length;
      return { x: sx / k, y: sy / k, z: sz / k };
    });

    // 2. Edges map
    const edgeMap = new Map();
    const edgeList = [];
    const vertFaces = Array.from({ length: V }, () => []);
    const vertEdges = Array.from({ length: V }, () => new Set());

    this.faces.forEach((f, fi) => {
      const k = f.length;
      for (let i = 0; i < k; i++) {
        const a = f[i];
        const b = f[(i + 1) % k];
        vertFaces[a].push(fi);
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        if (!edgeMap.has(key)) {
          const ei = edgeList.length;
          edgeMap.set(key, ei);
          edgeList.push({ a: Math.min(a, b), b: Math.max(a, b), faces: [fi] });
        } else {
          edgeList[edgeMap.get(key)].faces.push(fi);
        }
        const ei = edgeMap.get(key);
        vertEdges[a].add(ei);
        vertEdges[b].add(ei);
      }
    });

    const E = edgeList.length;

    // 3. Edge points
    const edgePts = edgeList.map(e => {
      const va = this.vertices[e.a];
      const vb = this.vertices[e.b];
      if (e.faces.length === 2) {
        const f0 = facePts[e.faces[0]];
        const f1 = facePts[e.faces[1]];
        return {
          x: (va.x + vb.x + f0.x + f1.x) / 4,
          y: (va.y + vb.y + f0.y + f1.y) / 4,
          z: (va.z + vb.z + f0.z + f1.z) / 4
        };
      }
      return { x: (va.x + vb.x) / 2, y: (va.y + vb.y) / 2, z: (va.z + vb.z) / 2 };
    });

    // 4. Updated original vertices
    const newVerts = this.vertices.map((P, vi) => {
      const n = vertFaces[vi].length;
      if (n === 0) return { ...P };

      let fx = 0, fy = 0, fz = 0;
      for (const fi of vertFaces[vi]) {
        fx += facePts[fi].x; fy += facePts[fi].y; fz += facePts[fi].z;
      }
      fx /= n; fy /= n; fz /= n;

      const edges = [...vertEdges[vi]];
      const m = edges.length || 1;
      let rx = 0, ry = 0, rz = 0;
      for (const ei of edges) {
        const e = edgeList[ei];
        rx += (this.vertices[e.a].x + this.vertices[e.b].x) / 2;
        ry += (this.vertices[e.a].y + this.vertices[e.b].y) / 2;
        rz += (this.vertices[e.a].z + this.vertices[e.b].z) / 2;
      }
      rx /= m; ry /= m; rz /= m;

      return {
        x: (fx + 2 * rx + (n - 3) * P.x) / n,
        y: (fy + 2 * ry + (n - 3) * P.y) / n,
        z: (fz + 2 * rz + (n - 3) * P.z) / n
      };
    });

    // Combine vertices: [0..V-1] original, [V..V+E-1] edgePts, [V+E..V+E+F-1] facePts
    const allVerts = [...newVerts, ...edgePts, ...facePts];
    const newFaces = [];

    this.faces.forEach((f, fi) => {
      const k = f.length;
      const fIdx = V + E + fi;
      for (let i = 0; i < k; i++) {
        const vCurr = f[i];
        const vNext = f[(i + 1) % k];
        const vPrev = f[(i - 1 + k) % k];
        const eNext = V + edgeMap.get(vCurr < vNext ? `${vCurr}_${vNext}` : `${vNext}_${vCurr}`);
        const ePrev = V + edgeMap.get(vPrev < vCurr ? `${vPrev}_${vCurr}` : `${vCurr}_${vPrev}`);
        newFaces.push([vCurr, eNext, fIdx, ePrev]);
      }
    });

    return new QuadMesh(allVerts, newFaces);
  }
}

class SubdivisionCageLab {
  constructor(containerId = 'subdivision-cage-lab') {
    this.depth = 2;
    this.angle = 0.5;
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._buildUI();
    this._render();
  }

  _buildUI() {
    this._container.innerHTML = '';
    this._container.className = 'scl-studio';

    const bar = document.createElement('div');
    bar.className = 'scl-controls';

    const lbl = document.createElement('label');
    lbl.textContent = 'Subdivision Depth: ';
    const slider = document.createElement('input');
    slider.type = 'range'; slider.min = '0'; slider.max = '4'; slider.value = String(this.depth);
    const valSpan = document.createElement('span');
    valSpan.textContent = String(this.depth);
    slider.addEventListener('input', e => {
      this.depth = parseInt(e.target.value, 10);
      valSpan.textContent = String(this.depth);
      this._render();
    });
    lbl.appendChild(slider);
    lbl.appendChild(valSpan);
    bar.appendChild(lbl);
    this._container.appendChild(bar);

    this._canvas = document.createElement('canvas');
    this._canvas.width = 720;
    this._canvas.height = 420;
    this._canvas.className = 'scl-canvas';
    this._container.appendChild(this._canvas);
  }

  _render() {
    if (!this._canvas) return;
    const ctx = this._canvas.getContext('2d');
    const W = this._canvas.width;
    const H = this._canvas.height;
    ctx.fillStyle = '#0b1017';
    ctx.fillRect(0, 0, W, H);

    let mesh = QuadMesh.createCube(1);
    for (let i = 0; i < this.depth; i++) mesh = mesh.subdivideCatmullClark();

    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const proj = mesh.vertices.map(v => {
      const rx = v.x * cos - v.z * sin;
      const rz = v.x * sin + v.z * cos + 3.5;
      const scale = 320 / rz;
      return { x: W / 2 + rx * scale, y: H / 2 + v.y * scale };
    });

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.2;
    for (const f of mesh.faces) {
      ctx.beginPath();
      f.forEach((vi, i) => {
        if (i === 0) ctx.moveTo(proj[vi].x, proj[vi].y);
        else ctx.lineTo(proj[vi].x, proj[vi].y);
      });
      ctx.closePath();
      ctx.stroke();
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { chaikinSubdivide, QuadMesh, SubdivisionCageLab };
}

if (typeof window !== 'undefined') {
  window.chaikinSubdivide = chaikinSubdivide;
  window.QuadMesh = QuadMesh;
  window.SubdivisionCageLab = SubdivisionCageLab;
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('subdivision-cage-lab')) {
      new SubdivisionCageLab('subdivision-cage-lab');
    }
  });
}
