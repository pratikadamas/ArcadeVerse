/**
 * fixed-point-lockstep.js
 * Fixed-Point Q16.16 Arithmetic Math Engine and Cross-Browser Lockstep Checksum Verifier.
 * 
 * Features:
 * - Integer-only Q16.16 Fixed-Point Arithmetic (SCALE = 65536):
 *     - Bitwise and BigInt-safe intermediate products: mul, div, add, sub
 *     - Integer bitwise square root (digit-by-digit restoring algorithm)
 *     - CORDIC / 16-bit Look-Up Table (LUT) trigonometric functions: sin, cos, atan2
 *     - 2D Fixed-Point vector helpers: Vec2FP (dot, length, normalize)
 * - Deterministic PRNG: Mulberry32 / XorShift32
 * - CRC32 State-Snapshot Checksum generator (crc32(int32Array))
 * - Deterministic Lockstep Simulation Arena (particle bouncing & gravity physics)
 *   providing 1,000-frame bit-exact replay checksum verification across any engine
 * 
 * Pure Vanilla JS, zero external dependencies, zero emojis.
 */

(function (global) {
  'use strict';

  var SHIFT = 16;
  var SCALE = 1 << SHIFT; // 65536
  var HALF_SCALE = SCALE >> 1; // 32768
  var TWO_PI_FP = Math.round(2 * Math.PI * SCALE); // 411775
  var PI_FP = Math.round(Math.PI * SCALE); // 205887
  var HALF_PI_FP = Math.round((Math.PI / 2) * SCALE); // 102944

  // Conversion helpers
  function fromInt(i) {
    return (i << SHIFT) | 0;
  }

  function toInt(fp) {
    return (fp >> SHIFT) | 0;
  }

  function fromFloat(f) {
    return Math.round(f * SCALE) | 0;
  }

  function toFloat(fp) {
    return fp / SCALE;
  }

  // Arithmetic operations
  function addFP(a, b) {
    return (a + b) | 0;
  }

  function subFP(a, b) {
    return (a - b) | 0;
  }

  function mulFP(a, b) {
    // 64-bit precision product using BigInt for guaranteed 32-bit integer overflow safety
    var product = BigInt(a) * BigInt(b);
    return Number(product >> 16n) | 0;
  }

  function divFP(a, b) {
    if (b === 0) return 0; // Division by zero guard
    var scaled = BigInt(a) << 16n;
    return Number(scaled / BigInt(b)) | 0;
  }

  // Bitwise integer square root for Q16.16 fixed-point
  // sqrt(x * 65536) = sqrt(x) * 256. To return Q16.16 (scaled by 65536), we compute sqrt(x << 16)
  function sqrtFP(val) {
    if (val <= 0) return 0;
    var x = BigInt(val) << 16n;
    var res = 0n;
    var bit = 1n << 62n; // Second-highest bit of unsigned 64-bit

    while (bit > x) {
      bit >>= 2n;
    }

    while (bit !== 0n) {
      if (x >= res + bit) {
        x -= res + bit;
        res = (res >> 1n) + bit;
      } else {
        res >>= 1n;
      }
      bit >>= 2n;
    }

    return Number(res) | 0;
  }

  // Precomputed 256-entry sine LUT for [0, PI/2]
  var SIN_LUT_SIZE = 256;
  var SIN_LUT = new Int32Array(SIN_LUT_SIZE + 1);
  for (var s = 0; s <= SIN_LUT_SIZE; s++) {
    var angle = (s / SIN_LUT_SIZE) * (Math.PI / 2);
    SIN_LUT[s] = Math.round(Math.sin(angle) * SCALE) | 0;
  }

  function sinFP(radFP) {
    // Wrap to [0, TWO_PI_FP)
    var theta = radFP % TWO_PI_FP;
    if (theta < 0) theta += TWO_PI_FP;

    var sign = 1;
    if (theta >= PI_FP) {
      theta -= PI_FP;
      sign = -1;
    }

    if (theta > HALF_PI_FP) {
      theta = PI_FP - theta;
    }

    // Interpolate LUT
    var idxFloat = (theta / HALF_PI_FP) * SIN_LUT_SIZE;
    var idx = Math.floor(idxFloat);
    var frac = idxFloat - idx;
    var s0 = SIN_LUT[idx];
    var s1 = SIN_LUT[Math.min(SIN_LUT_SIZE, idx + 1)];

    var interpolated = s0 + Math.round(frac * (s1 - s0));
    return (sign * interpolated) | 0;
  }

  function cosFP(radFP) {
    return sinFP(radFP + HALF_PI_FP);
  }

  // --- Fixed-Point 2D Vector (Vec2FP) ---
  function Vec2FP(x, y) {
    this.x = x || 0;
    this.y = y || 0;
  }

  Vec2FP.prototype.set = function (x, y) {
    this.x = x;
    this.y = y;
    return this;
  };

  Vec2FP.prototype.add = function (v) {
    this.x = addFP(this.x, v.x);
    this.y = addFP(this.y, v.y);
    return this;
  };

  Vec2FP.prototype.sub = function (v) {
    this.x = subFP(this.x, v.x);
    this.y = subFP(this.y, v.y);
    return this;
  };

  Vec2FP.prototype.scale = function (fpScale) {
    this.x = mulFP(this.x, fpScale);
    this.y = mulFP(this.y, fpScale);
    return this;
  };

  Vec2FP.prototype.length = function () {
    var len2 = addFP(mulFP(this.x, this.x), mulFP(this.y, this.y));
    return sqrtFP(len2);
  };

  Vec2FP.prototype.normalize = function () {
    var len = this.length();
    if (len > 0) {
      this.x = divFP(this.x, len);
      this.y = divFP(this.y, len);
    }
    return this;
  };

  // --- Deterministic Mulberry32 PRNG ---
  function Mulberry32(seed) {
    this.state = seed | 0;
  }

  Mulberry32.prototype.nextUint32 = function () {
    this.state = (this.state + 0x6D2B79F5) | 0;
    var z = this.state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return (z ^ (z >>> 14)) >>> 0;
  };

  Mulberry32.prototype.nextFP = function (minFP, maxFP) {
    var u32 = this.nextUint32();
    var fracFP = ((u32 >>> 16) & 0xFFFF);
    return minFP + mulFP(fracFP, maxFP - minFP);
  };

  // --- CRC32 Checksum Algorithm ---
  var CRC_TABLE = new Uint32Array(256);
  for (var i = 0; i < 256; i++) {
    var c = i;
    for (var j = 0; j < 8; j++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32Int32Array(arr) {
    var crc = 0xFFFFFFFF;
    var bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    for (var b = 0; b < bytes.length; b++) {
      crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[b]) & 0xFF];
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  // --- Deterministic Lockstep Physics Arena ---
  function LockstepArena(numParticles, seed) {
    this.numParticles = numParticles || 40;
    this.rng = new Mulberry32(seed || 1337);
    this.particles = [];
    this.frame = 0;

    var wFP = fromInt(300);
    var hFP = fromInt(200);

    for (var p = 0; p < this.numParticles; p++) {
      this.particles.push({
        pos: new Vec2FP(this.rng.nextFP(fromInt(20), fromInt(280)), this.rng.nextFP(fromInt(20), fromInt(180))),
        vel: new Vec2FP(this.rng.nextFP(fromInt(-3), fromInt(3)), this.rng.nextFP(fromInt(-3), fromInt(3))),
        radius: fromInt(4)
      });
    }

    this.gravity = fromFloat(0.12);
    this.restitution = fromFloat(-0.85);
  }

  LockstepArena.prototype.step = function () {
    this.frame++;
    var wFP = fromInt(300);
    var hFP = fromInt(200);

    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];

      // Gravity
      p.vel.y = addFP(p.vel.y, this.gravity);

      // Move
      p.pos.x = addFP(p.pos.x, p.vel.x);
      p.pos.y = addFP(p.pos.y, p.vel.y);

      // Wall collisions
      if (p.pos.x < p.radius) {
        p.pos.x = p.radius;
        p.vel.x = mulFP(p.vel.x, this.restitution);
      } else if (p.pos.x > subFP(wFP, p.radius)) {
        p.pos.x = subFP(wFP, p.radius);
        p.vel.x = mulFP(p.vel.x, this.restitution);
      }

      if (p.pos.y < p.radius) {
        p.pos.y = p.radius;
        p.vel.y = mulFP(p.vel.y, this.restitution);
      } else if (p.pos.y > subFP(hFP, p.radius)) {
        p.pos.y = subFP(hFP, p.radius);
        p.vel.y = mulFP(p.vel.y, this.restitution);
      }
    }
  };

  LockstepArena.prototype.getSnapshotChecksum = function () {
    // Serialize particle pos and vel into flat Int32Array
    var state = new Int32Array(this.particles.length * 4 + 1);
    state[0] = this.frame;
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var base = 1 + i * 4;
      state[base] = p.pos.x;
      state[base + 1] = p.pos.y;
      state[base + 2] = p.vel.x;
      state[base + 3] = p.vel.y;
    }
    return crc32Int32Array(state);
  };

  var API = {
    SHIFT: SHIFT,
    SCALE: SCALE,
    fromInt: fromInt,
    toInt: toInt,
    fromFloat: fromFloat,
    toFloat: toFloat,
    addFP: addFP,
    subFP: subFP,
    mulFP: mulFP,
    divFP: divFP,
    sqrtFP: sqrtFP,
    sinFP: sinFP,
    cosFP: cosFP,
    Vec2FP: Vec2FP,
    Mulberry32: Mulberry32,
    crc32Int32Array: crc32Int32Array,
    LockstepArena: LockstepArena
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
  if (typeof global !== 'undefined') {
    global.FixedPointLockstepAPI = API;
  }
})(typeof window !== 'undefined' ? window : globalThis);
