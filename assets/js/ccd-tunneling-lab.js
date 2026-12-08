(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCcdTunnelingLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * Signed distance and normal from circle (cx, cy, radius) to OBB.
   * box: { x, y, halfW, halfH, angle }
   */
  function circleObbDistance(cx, cy, radius, box) {
    var ang = box.angle || 0;
    var cosA = Math.cos(-ang);
    var sinA = Math.sin(-ang);
    var dx = cx - box.x;
    var dy = cy - box.y;

    var localX = dx * cosA - dy * sinA;
    var localY = dx * sinA + dy * cosA;

    var clampedX = Math.max(-box.halfW, Math.min(box.halfW, localX));
    var clampedY = Math.max(-box.halfH, Math.min(box.halfH, localY));

    var diffX = localX - clampedX;
    var diffY = localY - clampedY;
    var distToBox = Math.sqrt(diffX * diffX + diffY * diffY);

    var lnx = 0;
    var lny = 0;
    if (distToBox > 1e-9) {
      lnx = diffX / distToBox;
      lny = diffY / distToBox;
    } else {
      var penX = box.halfW - Math.abs(localX);
      var penY = box.halfH - Math.abs(localY);
      if (penX < penY) {
        lnx = localX >= 0 ? 1 : -1;
      } else {
        lny = localY >= 0 ? 1 : -1;
      }
    }

    var wCos = Math.cos(ang);
    var wSin = Math.sin(ang);
    return {
      dist: distToBox - radius,
      nx: lnx * wCos - lny * wSin,
      ny: lnx * wSin + lny * wCos
    };
  }

  /**
   * Conservative-Advancement Time-of-Impact (TOI) swept circle/OBB solver.
   */
  function conservativeAdvancementTOI(body, box, dt, maxIter) {
    var iters = maxIter || 64;
    var speed = Math.sqrt(body.vx * body.vx + body.vy * body.vy);
    if (speed < 1e-8) {
      return { hit: false, toi: dt, x: body.x, y: body.y, iterations: 0 };
    }

    var t = 0;
    var x = body.x;
    var y = body.y;
    var tol = 1e-3;

    for (var i = 0; i < iters; i++) {
      var res = circleObbDistance(x, y, body.radius, box);
      if (res.dist <= tol) {
        return {
          hit: true,
          toi: t,
          x: x,
          y: y,
          nx: res.nx,
          ny: res.ny,
          iterations: i + 1
        };
      }
      var stepT = res.dist / speed;
      if (t + stepT >= dt) {
        return {
          hit: false,
          toi: dt,
          x: body.x + body.vx * dt,
          y: body.y + body.vy * dt,
          iterations: i + 1
        };
      }
      t += stepT;
      x = body.x + body.vx * t;
      y = body.y + body.vy * t;
    }

    return {
      hit: false,
      toi: dt,
      x: body.x + body.vx * dt,
      y: body.y + body.vy * dt,
      iterations: iters
    };
  }

  /**
   * Discrete single-step integration (can tunnel at high velocity).
   */
  function stepDiscrete(body, box, dt, restitution) {
    var e = typeof restitution === "number" ? restitution : 0.85;
    var nx = body.x + body.vx * dt;
    var ny = body.y + body.vy * dt;
    var res = circleObbDistance(nx, ny, body.radius, box);
    if (res.dist < 0) {
      nx -= res.nx * res.dist;
      ny -= res.ny * res.dist;
      var vn = body.vx * res.nx + body.vy * res.ny;
      if (vn < 0) {
        body.vx -= (1 + e) * vn * res.nx;
        body.vy -= (1 + e) * vn * res.ny;
      }
      body.x = nx;
      body.y = ny;
      return { collided: true, tunneled: false };
    }
    body.x = nx;
    body.y = ny;
    return { collided: false, tunneled: false };
  }

  /**
   * CCD Conservative-Advancement step (prevents tunneling).
   */
  function stepCCD(body, box, dt, restitution) {
    var e = typeof restitution === "number" ? restitution : 0.85;
    var toiRes = conservativeAdvancementTOI(body, box, dt, 64);
    if (!toiRes.hit) {
      body.x = toiRes.x;
      body.y = toiRes.y;
      return { collided: false, toi: dt, iterations: toiRes.iterations };
    }

    var vn = body.vx * toiRes.nx + body.vy * toiRes.ny;
    if (vn < 0) {
      body.vx -= (1 + e) * vn * toiRes.nx;
      body.vy -= (1 + e) * vn * toiRes.ny;
    }
    var remDt = Math.max(0, dt - toiRes.toi);
    body.x = toiRes.x + body.vx * remDt;
    body.y = toiRes.y + body.vy * remDt;
    return { collided: true, toi: toiRes.toi, iterations: toiRes.iterations };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    velocity: 10000,
    rafId: null,
    discreteBody: null,
    ccdBody: null,
    wallTop: { x: 320, y: 80, halfW: 1, halfH: 55, angle: 0 },
    wallBot: { x: 320, y: 240, halfW: 1, halfH: 55, angle: 0 }
  };

  function resetBodies() {
    state.discreteBody = { x: 40, y: 80, vx: state.velocity, vy: 0, radius: 7 };
    state.ccdBody = { x: 40, y: 240, vx: state.velocity, vy: 0, radius: 7 };
  }

  function renderFrame() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("ccd-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    var dt = 1 / 60;

    stepDiscrete(state.discreteBody, state.wallTop, dt, 0.85);
    stepCCD(state.ccdBody, state.wallBot, dt, 0.85);

    ctx.clearRect(0, 0, w, h);

    // Divider
    ctx.strokeStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Labels
    ctx.fillStyle = "#94a3b8";
    ctx.font = "12px sans-serif";
    ctx.fillText("Discrete Step (Tunnels at high speed)", 14, 22);
    ctx.fillText("CCD Conservative Advancement TOI (Zero Tunneling)", 14, h / 2 + 22);

    // 2px Walls
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(state.wallTop.x - 1, state.wallTop.y - 55, 2, 110);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(state.wallBot.x - 1, state.wallBot.y - 55, 2, 110);

    // Projectiles
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(state.discreteBody.x, state.discreteBody.y, state.discreteBody.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(state.ccdBody.x, state.ccdBody.y, state.ccdBody.radius, 0, Math.PI * 2);
    ctx.fill();

    state.rafId = requestAnimationFrame(renderFrame);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    resetBodies();

    var modal = document.createElement("div");
    modal.className = "ccd-modal";
    modal.innerHTML =
      '<div class="ccd-panel">' +
      '  <div class="ccd-header">' +
      '    <h2 class="ccd-title">2D Rigid-Body CCD (TOI Swept) Lab</h2>' +
      '    <button class="ccd-close-btn" id="ccd-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="ccd-body">' +
      '    <canvas id="ccd-canvas" width="480" height="320"></canvas>' +
      '    <div class="ccd-controls">' +
      '      <div class="ccd-group">' +
      '        <div class="ccd-row"><span>Velocity (px/s)</span><span class="ccd-val" id="ccd-vel-val">10000</span></div>' +
      '        <input class="ccd-slider" id="ccd-vel" type="range" min="500" max="15000" step="500" value="10000">' +
      '        <button class="ccd-btn ccd-btn-primary" id="ccd-fire-btn">Fire Projectiles</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="ccd-stats"><span>Wall Thickness: 2 px</span><span>dt = 1/60s</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("ccd-vel").addEventListener("input", function (e) {
      state.velocity = parseInt(e.target.value, 10);
      document.getElementById("ccd-vel-val").textContent = String(state.velocity);
    });
    document.getElementById("ccd-fire-btn").addEventListener("click", resetBodies);
    document.getElementById("ccd-close-btn").addEventListener("click", closeModal);
    renderFrame();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    circleObbDistance: circleObbDistance,
    conservativeAdvancementTOI: conservativeAdvancementTOI,
    stepDiscrete: stepDiscrete,
    stepCCD: stepCCD,
    openModal: openModal,
    closeModal: closeModal
  };
});
