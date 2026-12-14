(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SsssDiffusion = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function buildSeparableKernel(radius, variance) {
    const r = Math.max(1, Math.floor(radius));
    const v = Math.max(0.01, variance);
    const weights = [];
    let sum = 0;
    for (let i = -r; i <= r; i++) {
      const w = Math.exp(-(i * i) / (2 * v));
      weights.push(w);
      sum += w;
    }
    return weights.map((w) => w / sum);
  }

  var _modal = null;
  function renderKernel(canvas, radius, variance) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    var k = buildSeparableKernel(radius, variance);
    var maxW = Math.max.apply(null, k);
    var bw = Math.max(4, Math.floor((w - 40) / k.length) - 4);
    for (var i = 0; i < k.length; i++) {
      var barH = (k[i] / maxW) * (h - 40);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(20 + i * (bw + 4), h - 20 - barH, bw, barH);
    }
  }
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-ssss-studio-modal';
    _modal.innerHTML = '<div class="av-ssss-studio"><div class="av-ssss-studio-head"><h2 class="av-ssss-studio-title">Separable Screen-Space Subsurface Scattering</h2><button class="av-ssss-studio-close" aria-label="Close">x</button></div><div class="av-ssss-studio-body"><canvas class="av-ssss-studio-canvas" width="660" height="220"></canvas><div class="av-ssss-studio-controls"><label>Variance <input type="range" min="1" max="12" step="0.5" value="3.5" id="av-ssss-var"></label><span id="av-ssss-info">Radius 6, Variance 3.5</span></div></div><div class="av-ssss-studio-stats"><span>Normalized 1D Separable Weights</span><span>Sum = 1.000</span></div></div>';
    document.body.appendChild(_modal);
    var cvs = _modal.querySelector('canvas');
    var slider = _modal.querySelector('#av-ssss-var');
    _modal.querySelector('.av-ssss-studio-close').addEventListener('click', closeModal);
    slider.addEventListener('input', function () {
      var v = Number(slider.value);
      _modal.querySelector('#av-ssss-info').textContent = 'Radius 6, Variance ' + v.toFixed(1);
      renderKernel(cvs, 6, v);
    });
    renderKernel(cvs, 6, 3.5);
  }

  return { buildSeparableKernel, openModal, closeModal };
}));
