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

  return { isInvertedStable, stepRk4 };
}));
