(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LtcArealight = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function integrateEdge(v1, v2) {
    const cosTheta = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
    const theta = Math.acos(cosTheta);
    const sinTheta = Math.sin(theta);
    const crossZ = v1[0] * v2[1] - v1[1] * v2[0];
    return sinTheta > 1e-6 ? (theta / sinTheta) * crossZ : crossZ;
  }

  function evaluatePolygonIrradiance(vertices) {
    if (!Array.isArray(vertices) || vertices.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      sum += integrateEdge(a, b);
    }
    return Math.max(0, sum / (2 * Math.PI));
  }

  var _modal = null;
  function renderLtc(canvas, dist) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var i = 0; i < w; i++) {
      var xOff = ((i / w) - 0.5) * 3;
      var quad = [[-0.5 - xOff, -0.5, dist], [0.5 - xOff, -0.5, dist], [0.5 - xOff, 0.5, dist], [-0.5 - xOff, 0.5, dist]];
      var irr = evaluatePolygonIrradiance(quad);
      var y = h - 20 - Math.min(1, irr * 2) * (h - 40);
      if (i === 0) ctx.moveTo(i, y);
      else ctx.lineTo(i, y);
    }
    ctx.stroke();
  }
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-ltc-lab-modal';
    _modal.innerHTML = '<div class="av-ltc-lab"><div class="av-ltc-lab-head"><h2 class="av-ltc-lab-title">LTC Polygonal Area-Light BRDF Lab</h2><button class="av-ltc-lab-close" aria-label="Close">x</button></div><div class="av-ltc-lab-body"><canvas class="av-ltc-lab-canvas" width="660" height="220"></canvas><div class="av-ltc-lab-controls"><label>Quad Height Z <input type="range" min="0.2" max="2.5" step="0.1" value="0.8" id="av-ltc-z"></label><span id="av-ltc-out"></span></div></div><div class="av-ltc-lab-stats"><span>Analytic Stokes Edge Integral</span><span>Sphere-Normalized Irradiance</span></div></div>';
    document.body.appendChild(_modal);
    var cvs = _modal.querySelector('canvas');
    var slider = _modal.querySelector('#av-ltc-z');
    _modal.querySelector('.av-ltc-lab-close').addEventListener('click', closeModal);
    function update() {
      var z = Number(slider.value);
      var irr = evaluatePolygonIrradiance([[-0.5, -0.5, z], [0.5, -0.5, z], [0.5, 0.5, z], [-0.5, 0.5, z]]);
      _modal.querySelector('#av-ltc-out').textContent = 'Z=' + z.toFixed(1) + ' | Center Irradiance=' + irr.toFixed(4);
      renderLtc(cvs, z);
    }
    slider.addEventListener('input', update);
    update();
  }

  return { integrateEdge, evaluatePolygonIrradiance, openModal, closeModal };
}));
