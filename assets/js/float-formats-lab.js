/**
 * Interactive IEEE-754 Half/BFloat16/Float32/Float64 Precision & Rounding Lab (#2710)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FloatFormatsLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function float32ToBits(val) {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setFloat32(0, val, false);
    return new DataView(buf).getUint32(0, false);
  }

  function bitsToFloat32(bits) {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setUint32(0, bits >>> 0, false);
    return new DataView(buf).getFloat32(0, false);
  }

  function float32ToBFloat16Bits(val) {
    return (float32ToBits(val) >>> 16) & 0xffff;
  }

  function bfloat16BitsToFloat(bf16) {
    return bitsToFloat32((bf16 & 0xffff) << 16);
  }

  function float16BitsToFloat(h) {
    const s = (h & 0x8000) ? -1 : 1;
    const e = (h >> 10) & 0x1f;
    const m = h & 0x03ff;
    if (e === 0) return s * Math.pow(2, -14) * (m / 1024);
    if (e === 31) return m === 0 ? s * Infinity : NaN;
    return s * Math.pow(2, e - 15) * (1 + m / 1024);
  }

  function mountFloatFormatsLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    const bf16 = float32ToBFloat16Bits(3.14159);
    container.innerHTML = `<div class="ffl-lab"><h2>IEEE-754 Float Formats Lab</h2><p>pi in BF16: 0x${bf16.toString(16)} (${bfloat16BitsToFloat(bf16).toFixed(4)})</p></div>`;
    return { bf16 };
  }

  return { float32ToBits, bitsToFloat32, float32ToBFloat16Bits, bfloat16BitsToFloat, float16BitsToFloat, mountFloatFormatsLab };
}));
