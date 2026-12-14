(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.KapitzaPendulum = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function isInvertedStable(amp, freq, length, g = 9.81) {
    const lhs = Math.pow(amp * freq, 2);
    const rhs = 2 * g * length;
    return lhs > rhs;
  }

  function stepRk4(state, dt, params) {
    const { theta, omega, t } = state;
    const { amp, freq, length, damping = 0.05, g = 9.81 } = params;
    const accel = (th, om, time) => {
      const pivotAcc = -amp * freq * freq * Math.cos(freq * time);
      return -((g + pivotAcc) / length) * Math.sin(th) - damping * om;
    };
    const k1t = omega;
    const k1o = accel(theta, omega, t);
    const k2t = omega + 0.5 * dt * k1o;
    const k2o = accel(theta + 0.5 * dt * k1t, k2t, t + 0.5 * dt);
    const k3t = omega + 0.5 * dt * k2o;
    const k3o = accel(theta + 0.5 * dt * k2t, k3t, t + 0.5 * dt);
    const k4t = omega + dt * k3o;
    const k4o = accel(theta + dt * k3t, k4t, t + dt);
    return {
      theta: theta + (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t),
      omega: omega + (dt / 6) * (k1o + 2 * k2o + 2 * k3o + k4o),
      t: t + dt
    };
  }

  var _modal = null;
  function renderKapitza(canvas, amp, freq) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    var st = { theta: Math.PI - 0.15, omega: 0, t: 0 };
    ctx.strokeStyle = isInvertedStable(amp, freq, 0.5) ? '#34d399' : '#f87171';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = 0; x < w; x++) {
      st = stepRk4(st, 0.002, { amp: amp, freq: freq, length: 0.5 });
      var y = h * 0.5 + ((st.theta - Math.PI) / Math.PI) * (h * 0.4);
      if (x === 0) ctx.moveTo(x, Math.max(10, Math.min(h - 10, y)));
      else ctx.lineTo(x, Math.max(10, Math.min(h - 10, y)));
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
    _modal.className = 'av-kapitza-lab-modal';
    _modal.innerHTML = '<div class="av-kapitza-lab"><div class="av-kapitza-lab-head"><h2 class="av-kapitza-lab-title">Kapitza Inverted Pendulum Stabilization Lab</h2><button class="av-kapitza-lab-close" aria-label="Close">x</button></div><div class="av-kapitza-lab-body"><canvas class="av-kapitza-lab-canvas" width="660" height="220"></canvas><div class="av-kapitza-lab-controls"><label>Drive Freq <input type="range" min="10" max="120" value="90" id="av-kap-freq"></label><span id="av-kap-status"></span></div></div><div class="av-kapitza-lab-stats"><span>RK4 Pivot Integration</span><span>Dynamic Upright Stability Threshold</span></div></div>';
    document.body.appendChild(_modal);
    var cvs = _modal.querySelector('canvas');
    var slider = _modal.querySelector('#av-kap-freq');
    _modal.querySelector('.av-kapitza-lab-close').addEventListener('click', closeModal);
    function update() {
      var f = Number(slider.value);
      _modal.querySelector('#av-kap-status').textContent = f + ' rad/s -> ' + (isInvertedStable(0.05, f, 0.5) ? 'STABLE UPRIGHT' : 'UNSTABLE');
      renderKapitza(cvs, 0.05, f);
    }
    slider.addEventListener('input', update);
    update();
  }

  return { isInvertedStable, stepRk4, openModal, closeModal };
}));
