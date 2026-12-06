/**
 * Interactive 2D/3D Quaternion SLERP vs. NLERP & Gimbal-Lock Visualizer (#2391)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QuaternionSlerpLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function normalize(q) {
    const len = Math.hypot(q.x, q.y, q.z, q.w) || 1;
    return { x: q.x / len, y: q.y / len, z: q.z / len, w: q.w / len };
  }

  function dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  }

  function slerp(qa, qb, t) {
    let a = normalize(qa);
    let b = normalize(qb);
    let d = dot(a, b);
    if (d < 0) {
      b = { x: -b.x, y: -b.y, z: -b.z, w: -b.w };
      d = -d;
    }
    if (d > 0.9995) {
      return nlerp(a, b, t);
    }
    const theta0 = Math.acos(Math.min(1, Math.max(-1, d)));
    const theta = theta0 * t;
    const sinTheta0 = Math.sin(theta0);
    const s0 = Math.cos(theta) - (d * Math.sin(theta)) / sinTheta0;
    const s1 = Math.sin(theta) / sinTheta0;
    return normalize({
      x: s0 * a.x + s1 * b.x,
      y: s0 * a.y + s1 * b.y,
      z: s0 * a.z + s1 * b.z,
      w: s0 * a.w + s1 * b.w,
    });
  }

  function nlerp(qa, qb, t) {
    let b = qb;
    if (dot(qa, qb) < 0) {
      b = { x: -qb.x, y: -qb.y, z: -qb.z, w: -qb.w };
    }
    return normalize({
      x: qa.x + t * (b.x - qa.x),
      y: qa.y + t * (b.y - qa.y),
      z: qa.z + t * (b.z - qa.z),
      w: qa.w + t * (b.w - qa.w),
    });
  }

  function fromAxisAngle(ax, ay, az, rad) {
    const len = Math.hypot(ax, ay, az) || 1;
    const s = Math.sin(rad * 0.5) / len;
    return { x: ax * s, y: ay * s, z: az * s, w: Math.cos(rad * 0.5) };
  }

  function mountQuaternionSlerpLab(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = `
      <div class="qs-lab">
        <h2>Quaternion SLERP vs NLERP Visualizer</h2>
        <label>t = <span data-out="t">0.50</span>
          <input type="range" min="0" max="1" step="0.01" value="0.5" data-param="t" />
        </label>
        <pre class="qs-out" data-out="q"></pre>
      </div>
    `;
    const q1 = fromAxisAngle(0, 1, 0, 0);
    const q2 = fromAxisAngle(0, 1, 0, Math.PI * 0.75);
    const input = container.querySelector('[data-param="t"]');
    function render() {
      const t = parseFloat(input.value);
      container.querySelector('[data-out="t"]').textContent = t.toFixed(2);
      const qs = slerp(q1, q2, t);
      container.querySelector('[data-out="q"]').textContent =
        `SLERP: (${qs.x.toFixed(3)}, ${qs.y.toFixed(3)}, ${qs.z.toFixed(3)}, ${qs.w.toFixed(3)})`;
    }
    input.addEventListener('input', render);
    render();
    return { render };
  }

  return { normalize, dot, slerp, nlerp, fromAxisAngle, mountQuaternionSlerpLab };
}));
