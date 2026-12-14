(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BmpDibHeaderLab = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function computeScanlineStride(bpp, width) {
    return Math.floor((bpp * width + 31) / 32) * 4;
  }

  function parseBmpHeader(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 54 || view.getUint16(0, false) !== 0x424d) {
      throw new Error('Invalid BMP signature');
    }
    const fileSize = view.getUint32(2, true);
    const pixelOffset = view.getUint32(10, true);
    const dibSize = view.getUint32(14, true);
    const width = view.getInt32(18, true);
    const rawHeight = view.getInt32(22, true);
    const topDown = rawHeight < 0;
    const height = Math.abs(rawHeight);
    const bpp = view.getUint16(28, true);
    const compression = view.getUint32(30, true);
    const stride = computeScanlineStride(bpp, width);
    return { fileSize, pixelOffset, dibSize, width, height, topDown, bpp, compression, stride };
  }

  function createMinimalBmp(width = 4, height = 4, bpp = 24, topDown = false) {
    const stride = computeScanlineStride(bpp, width);
    const pixelSize = stride * height;
    const total = 54 + pixelSize;
    const buf = new Uint8Array(total);
    const view = new DataView(buf.buffer);
    view.setUint16(0, 0x424d, false);
    view.setUint32(2, total, true);
    view.setUint32(10, 54, true);
    view.setUint32(14, 40, true);
    view.setInt32(18, width, true);
    view.setInt32(22, topDown ? -height : height, true);
    view.setUint16(26, 1, true);
    view.setUint16(28, bpp, true);
    return buf;
  }

  return { computeScanlineStride, parseBmpHeader, createMinimalBmp };
}));
