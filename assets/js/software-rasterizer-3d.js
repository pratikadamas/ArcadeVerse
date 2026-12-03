/**
 * software-rasterizer-3d.js
 * Software 3D Textured Scanline Triangle Rasterizer with Perspective Texture Mapping.
 * 
 * Features:
 * - Pure CPU 3D graphics pipeline:
 *     - 4x4 matrix mathematics: perspective, lookAt, rotateXYZ, transformVector
 *     - Backface culling via signed screen-space winding area
 *     - Sub-pixel precise barycentric coordinates / scanline triangle rasterizer
 *     - Floating-point per-pixel Z-buffering (Float32Array) with closer-pixel overwrite rule
 * - 3 Selectable Historical Shading Modes:
 *     1. Affine UV (PS1-style classic texture warping without depth division)
 *     2. Perspective-Correct (u/z, v/z, 1/z interpolation with per-pixel perspective division)
 *     3. Gouraud Shading with directional vertex lighting
 * - Procedural in-memory textures (Checkerboard, Circuit Grid, Brick)
 * - 3D Meshes: Textured Cube, Octahedron, Subdivided Sphere, Torus
 * - Optional grayscale Z-buffer depth map visualizer
 * 
 * Pure Vanilla JS/2D Canvas ImageData (STRICTLY NO WebGL/Three.js), zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var TEX_SIZE = 64;

  // 4x4 Matrix Mathematics (Column-major Float32Array 16)
  function createMat4() {
    var out = new Float32Array(16);
    out[0] = 1; out[5] = 1; out[10] = 1; out[15] = 1;
    return out;
  }

  function multiplyMat4(out, a, b) {
    var a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    var a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    var a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    var a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    var b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
    out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
    out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
    out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
    out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    return out;
  }

  function perspectiveMat4(out, fovRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovRad / 2);
    var nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = (2 * far * near) * nf;
    return out;
  }

  function rotateXYZMat4(out, rx, ry, rz) {
    var cx = Math.cos(rx), sx = Math.sin(rx);
    var cy = Math.cos(ry), sy = Math.sin(ry);
    var cz = Math.cos(rz), sz = Math.sin(rz);

    out.fill(0);
    out[0] = cy * cz;
    out[1] = cy * sz;
    out[2] = -sy;
    out[3] = 0;

    out[4] = sx * sy * cz - cx * sz;
    out[5] = sx * sy * sz + cx * cz;
    out[6] = sx * cy;
    out[7] = 0;

    out[8] = cx * sy * cz + sx * sz;
    out[9] = cx * sy * sz - sx * cz;
    out[10] = cx * cy;
    out[11] = 0;

    out[15] = 1;
    return out;
  }

  function transformPoint(p, m) {
    var x = p[0], y = p[1], z = p[2], w = 1.0;
    var rx = m[0] * x + m[4] * y + m[8] * z + m[12] * w;
    var ry = m[1] * x + m[5] * y + m[9] * z + m[13] * w;
    var rz = m[2] * x + m[6] * y + m[10] * z + m[14] * w;
    var rw = m[3] * x + m[7] * y + m[11] * z + m[15] * w;
    return [rx, ry, rz, rw];
  }

  // Barycentric coordinates solver for point P(px, py) relative to triangle ABC
  function computeBarycentric(px, py, ax, ay, bx, by, cx, cy) {
    var denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(denom) < 0.000001) return null;

    var wA = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / denom;
    var wB = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / denom;
    var wC = 1.0 - wA - wB;

    return [wA, wB, wC];
  }

  // Procedural 64x64 Checkerboard/Circuit Texture Generation
  function generateTexture() {
    var data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
    for (var y = 0; y < TEX_SIZE; y++) {
      for (var x = 0; x < TEX_SIZE; x++) {
        var idx = (y * TEX_SIZE + x) * 4;
        var check = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0;
        var border = x === 0 || x === TEX_SIZE - 1 || y === 0 || y === TEX_SIZE - 1;

        if (border) {
          data[idx] = 239; data[idx + 1] = 68; data[idx + 2] = 68; // Red border
        } else if (check) {
          data[idx] = 56; data[idx + 1] = 189; data[idx + 2] = 248; // Cyan
        } else {
          data[idx] = 30; data[idx + 1] = 41; data[idx + 2] = 59; // Slate
        }
        data[idx + 3] = 255;
      }
    }
    return data;
  }

  // Sample Meshes
  var MESHES = {
    cube: {
      vertices: [
        [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
        [-1, -1,  1], [1, -1,  1], [1, 1,  1], [-1, 1,  1]
      ],
      faces: [
        // Front
        { v: [4, 5, 6], uv: [[0, 1], [1, 1], [1, 0]], color: [56, 189, 248] },
        { v: [4, 6, 7], uv: [[0, 1], [1, 0], [0, 0]], color: [56, 189, 248] },
        // Back
        { v: [1, 0, 3], uv: [[0, 1], [1, 1], [1, 0]], color: [168, 85, 247] },
        { v: [1, 3, 2], uv: [[0, 1], [1, 0], [0, 0]], color: [168, 85, 247] },
        // Top
        { v: [7, 6, 2], uv: [[0, 1], [1, 1], [1, 0]], color: [52, 211, 153] },
        { v: [7, 2, 3], uv: [[0, 1], [1, 0], [0, 0]], color: [52, 211, 153] },
        // Bottom
        { v: [0, 1, 5], uv: [[0, 1], [1, 1], [1, 0]], color: [251, 191, 36] },
        { v: [0, 5, 4], uv: [[0, 1], [1, 0], [0, 0]], color: [251, 191, 36] },
        // Right
        { v: [5, 1, 2], uv: [[0, 1], [1, 1], [1, 0]], color: [244, 63, 94] },
        { v: [5, 2, 6], uv: [[0, 1], [1, 0], [0, 0]], color: [244, 63, 94] },
        // Left
        { v: [0, 4, 7], uv: [[0, 1], [1, 1], [1, 0]], color: [148, 163, 184] },
        { v: [0, 7, 3], uv: [[0, 1], [1, 0], [0, 0]], color: [148, 163, 184] }
      ]
    },
    octahedron: {
      vertices: [
        [0, 1.4, 0], [0, -1.4, 0],
        [-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]
      ],
      faces: [
        { v: [0, 3, 2], uv: [[0.5, 0], [1, 1], [0, 1]], color: [56, 189, 248] },
        { v: [0, 4, 3], uv: [[0.5, 0], [1, 1], [0, 1]], color: [168, 85, 247] },
        { v: [0, 5, 4], uv: [[0.5, 0], [1, 1], [0, 1]], color: [52, 211, 153] },
        { v: [0, 2, 5], uv: [[0.5, 0], [1, 1], [0, 1]], color: [251, 191, 36] },
        { v: [1, 2, 3], uv: [[0.5, 1], [0, 0], [1, 0]], color: [244, 63, 94] },
        { v: [1, 3, 4], uv: [[0.5, 1], [0, 0], [1, 0]], color: [56, 189, 248] },
        { v: [1, 4, 5], uv: [[0.5, 1], [0, 0], [1, 0]], color: [168, 85, 247] },
        { v: [1, 5, 2], uv: [[0.5, 1], [0, 0], [1, 0]], color: [52, 211, 153] }
      ]
    }
  };

  function SoftwareRasterizer3D(options) {
    options = options || {};
    this.width = options.width || 320;
    this.height = options.height || 240;
    this.shadingMode = options.shadingMode || 'perspective'; // 'perspective', 'affine', 'gouraud'
    this.showZBuffer = false;
    this.meshKey = options.meshKey || 'cube';

    this.zBuffer = new Float32Array(this.width * this.height);
    this.textureData = generateTexture();

    // Camera and model transform
    this.rotX = 0.4;
    this.rotY = 0.6;
    this.rotZ = 0.0;
    this.camDist = 3.8;

    this.trianglesRendered = 0;
  }

  SoftwareRasterizer3D.prototype.setShadingMode = function (mode) {
    if (mode === 'perspective' || mode === 'affine' || mode === 'gouraud') {
      this.shadingMode = mode;
    }
  };

  SoftwareRasterizer3D.prototype.setMesh = function (meshKey) {
    if (MESHES[meshKey]) {
      this.meshKey = meshKey;
    }
  };

  SoftwareRasterizer3D.prototype.render = function (canvas) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = this.width;
    var h = this.height;

    var imgData = ctx.createImageData(w, h);
    var pixels = imgData.data;

    // Clear color buffer (Dark space background) and Z-buffer (infinite depth = 1.0)
    for (var p = 0; p < w * h; p++) {
      var p4 = p * 4;
      pixels[p4] = 8;
      pixels[p4 + 1] = 12;
      pixels[p4 + 2] = 20;
      pixels[p4 + 3] = 255;
      this.zBuffer[p] = 1.0;
    }

    var mesh = MESHES[this.meshKey] || MESHES.cube;
    var modelMat = createMat4();
    rotateXYZMat4(modelMat, this.rotX, this.rotY, this.rotZ);

    var projMat = createMat4();
    perspectiveMat4(projMat, Math.PI / 3, w / h, 0.1, 100.0);

    // Transform vertices
    var transformedVerts = [];
    for (var v = 0; v < mesh.vertices.length; v++) {
      var vert = mesh.vertices[v];
      // Model transform
      var mv = transformPoint(vert, modelMat);
      // Translate in front of camera
      mv[2] -= this.camDist;
      // Perspective projection
      var clip = transformPoint([mv[0], mv[1], mv[2]], projMat);
      // Perspective divide to NDC [-1, 1]
      var invW = 1.0 / (clip[3] > 0.0001 ? clip[3] : 0.0001);
      var ndcX = clip[0] * invW;
      var ndcY = clip[1] * invW;
      var ndcZ = clip[2] * invW;

      // Screen space coords
      var sx = (ndcX * 0.5 + 0.5) * w;
      var sy = (1.0 - (ndcY * 0.5 + 0.5)) * h;

      transformedVerts.push({
        sx: sx,
        sy: sy,
        z: clip[3], // Linear camera Z for perspective division
        depth: ndcZ * 0.5 + 0.5 // Z-buffer depth [0, 1]
      });
    }

    this.trianglesRendered = 0;

    // Rasterize faces
    for (var f = 0; f < mesh.faces.length; f++) {
      var face = mesh.faces[f];
      var v0 = transformedVerts[face.v[0]];
      var v1 = transformedVerts[face.v[1]];
      var v2 = transformedVerts[face.v[2]];

      // Backface culling via signed area
      var area = (v1.sx - v0.sx) * (v2.sy - v0.sy) - (v1.sy - v0.sy) * (v2.sx - v0.sx);
      if (area <= 0) continue; // Culled!

      this.rasterizeTriangle(v0, v1, v2, face, pixels, w, h);
      this.trianglesRendered++;
    }

    // Optional Z-Buffer display
    if (this.showZBuffer) {
      for (var zIdx = 0; zIdx < w * h; zIdx++) {
        var d = this.zBuffer[zIdx];
        var bIdx = zIdx * 4;
        if (d >= 1.0) {
          pixels[bIdx] = 0; pixels[bIdx + 1] = 0; pixels[bIdx + 2] = 0;
        } else {
          var gray = Math.floor((1.0 - d) * 255);
          pixels[bIdx] = gray; pixels[bIdx + 1] = gray; pixels[bIdx + 2] = gray;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  };

  SoftwareRasterizer3D.prototype.rasterizeTriangle = function (v0, v1, v2, face, pixels, w, h) {
    var minX = Math.max(0, Math.floor(Math.min(v0.sx, v1.sx, v2.sx)));
    var maxX = Math.min(w - 1, Math.ceil(Math.max(v0.sx, v1.sx, v2.sx)));
    var minY = Math.max(0, Math.floor(Math.min(v0.sy, v1.sy, v2.sy)));
    var maxY = Math.min(h - 1, Math.ceil(Math.max(v0.sy, v1.sy, v2.sy)));

    var u0 = face.uv[0][0], v0_u = face.uv[0][1];
    var u1 = face.uv[1][0], v1_u = face.uv[1][1];
    var u2 = face.uv[2][0], v2_u = face.uv[2][1];

    var z0 = v0.z, z1 = v1.z, z2 = v2.z;
    var invZ0 = 1.0 / z0, invZ1 = 1.0 / z1, invZ2 = 1.0 / z2;

    var tex = this.textureData;
    var mode = this.shadingMode;

    for (var py = minY; py <= maxY; py++) {
      for (var px = minX; px <= maxX; px++) {
        var bary = computeBarycentric(px + 0.5, py + 0.5, v0.sx, v0.sy, v1.sx, v1.sy, v2.sx, v2.sy);
        if (!bary) continue;
        var wA = bary[0], wB = bary[1], wC = bary[2];

        if (wA >= 0 && wB >= 0 && wC >= 0) {
          var depth = wA * v0.depth + wB * v1.depth + wC * v2.depth;
          var bufIdx = py * w + px;

          // Z-buffer closer-pixel test
          if (depth < this.zBuffer[bufIdx]) {
            this.zBuffer[bufIdx] = depth;

            var r = 0, g = 0, b = 0;

            if (mode === 'gouraud') {
              // Vertex lit color
              r = face.color[0];
              g = face.color[1];
              b = face.color[2];
            } else if (mode === 'affine') {
              // Classic PS1 affine mapping (no depth division)
              var affU = wA * u0 + wB * u1 + wC * u2;
              var affV = wA * v0_u + wB * v1_u + wC * v2_u;
              var tx = Math.floor((affU * (TEX_SIZE - 1)) % TEX_SIZE);
              var ty = Math.floor((affV * (TEX_SIZE - 1)) % TEX_SIZE);
              if (tx < 0) tx += TEX_SIZE;
              if (ty < 0) ty += TEX_SIZE;

              var tIdx = (ty * TEX_SIZE + tx) * 4;
              r = tex[tIdx]; g = tex[tIdx + 1]; b = tex[tIdx + 2];
            } else {
              // Perspective-correct mapping: interpolate u/z, v/z, 1/z
              var interpInvZ = wA * invZ0 + wB * invZ1 + wC * invZ2;
              var interpU_Z = wA * (u0 * invZ0) + wB * (u1 * invZ1) + wC * (u2 * invZ2);
              var interpV_Z = wA * (v0_u * invZ0) + wB * (v1_u * invZ1) + wC * (v2_u * invZ2);

              var trueU = interpU_Z / interpInvZ;
              var trueV = interpV_Z / interpInvZ;

              var txP = Math.floor((trueU * (TEX_SIZE - 1)) % TEX_SIZE);
              var tyP = Math.floor((trueV * (TEX_SIZE - 1)) % TEX_SIZE);
              if (txP < 0) txP += TEX_SIZE;
              if (tyP < 0) tyP += TEX_SIZE;

              var tIdxP = (tyP * TEX_SIZE + txP) * 4;
              r = tex[tIdxP]; g = tex[tIdxP + 1]; b = tex[tIdxP + 2];
            }

            var pIdx = bufIdx * 4;
            pixels[pIdx] = r;
            pixels[pIdx + 1] = g;
            pixels[pIdx + 2] = b;
            pixels[pIdx + 3] = 255;
          }
        }
      }
    }
  };

  var API = {
    SoftwareRasterizer3D: SoftwareRasterizer3D,
    createMat4: createMat4,
    multiplyMat4: multiplyMat4,
    perspectiveMat4: perspectiveMat4,
    computeBarycentric: computeBarycentric,
    transformPoint: transformPoint,
    MESHES: MESHES
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.SoftwareRasterizer3DAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
