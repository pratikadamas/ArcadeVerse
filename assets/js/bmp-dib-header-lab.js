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

  var _modal = null;
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-bmp-lab-modal';
    _modal.innerHTML = '<div class="av-bmp-lab"><div class="av-bmp-lab-head"><h2 class="av-bmp-lab-title">BMP / DIB Header &amp; 4-Byte Scanline Lab</h2><button class="av-bmp-lab-close" aria-label="Close">x</button></div><div class="av-bmp-lab-body"><div class="av-bmp-lab-controls"><label>Width <input type="number" id="av-bmp-w" value="3" min="1" max="64"></label><label>Height <input type="number" id="av-bmp-h" value="4" min="1" max="64"></label></div><pre class="av-bmp-lab-out" id="av-bmp-out"></pre></div><div class="av-bmp-lab-stats"><span>BITMAPINFOHEADER 40B</span><span>4-Byte Row Stride Alignment</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-bmp-lab-close').addEventListener('click', closeModal);
    function update() {
      var w = Math.max(1, Number(_modal.querySelector('#av-bmp-w').value) || 3);
      var h = Math.max(1, Number(_modal.querySelector('#av-bmp-h').value) || 4);
      var sample = createMinimalBmp(w, h, 24, false);
      _modal.querySelector('#av-bmp-out').textContent = JSON.stringify(parseBmpHeader(sample), null, 2);
    }
    _modal.querySelector('#av-bmp-w').addEventListener('input', update);
    _modal.querySelector('#av-bmp-h').addEventListener('input', update);
    update();
  }

  return { computeScanlineStride, parseBmpHeader, createMinimalBmp, openModal, closeModal };
}));
