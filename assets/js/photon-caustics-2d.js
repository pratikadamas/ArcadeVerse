(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadePhotonCaustics2D = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function normalize(x, y) {
    var len = Math.sqrt(x * x + y * y) || 1;
    return { x: x / len, y: y / len };
  }

  /**
   * Reflect unit incident vector (dx, dy) about unit normal (nx, ny).
   */
  function reflectVector(dx, dy, nx, ny) {
    var dot = dx * nx + dy * ny;
    return normalize(dx - 2.0 * dot * nx, dy - 2.0 * dot * ny);
  }

  /**
   * Snell's law refraction of unit incident vector (dx, dy) across normal (nx, ny)
   * from medium n1 to n2. Detects Total Internal Reflection (TIR).
   */
  function refractVector(dx, dy, nx, ny, n1, n2) {
    var cosI = -(dx * nx + dy * ny);
    var nNormalX = nx;
    var nNormalY = ny;
    if (cosI < 0) {
      cosI = -cosI;
      nNormalX = -nx;
      nNormalY = -ny;
    }
    var eta = n1 / n2;
    var sin2T = eta * eta * Math.max(0, 1.0 - cosI * cosI);
    if (sin2T > 1.0) {
      var refl = reflectVector(dx, dy, nNormalX, nNormalY);
      return { tir: true, x: refl.x, y: refl.y };
    }
    var cosT = Math.sqrt(1.0 - sin2T);
    var rx = eta * dx + (eta * cosI - cosT) * nNormalX;
    var ry = eta * dy + (eta * cosI - cosT) * nNormalY;
    var u = normalize(rx, ry);
    return { tir: false, x: u.x, y: u.y };
  }

  /**
   * Intersect ray (ox, oy) + t*(dx, dy) with circle (cx, cy, r).
   */
  function intersectCircle(ox, oy, dx, dy, cx, cy, r) {
    var fx = ox - cx;
    var fy = oy - cy;
    var b = 2.0 * (fx * dx + fy * dy);
    var c = fx * fx + fy * fy - r * r;
    var disc = b * b - 4.0 * c;
    if (disc < 0) return null;
    var sq = Math.sqrt(disc);
    var t1 = (-b - sq) * 0.5;
    var t2 = (-b + sq) * 0.5;
    var t = t1 > 1e-3 ? t1 : t2 > 1e-3 ? t2 : -1;
    if (t <= 0) return null;
    var hx = ox + t * dx;
    var hy = oy + t * dy;
    var n = normalize(hx - cx, hy - cy);
    return { t: t, x: hx, y: hy, nx: n.x, ny: n.y };
  }

  /**
   * Trace rays from (sx, sy) inside a circular mirror to form cardioid/nephroid caustics.
   */
  function traceMirrorCaustics(sx, sy, cx, cy, r, numRays) {
    var segments = [];
    var count = numRays || 180;
    for (var i = 0; i < count; i++) {
      var ang = (2.0 * Math.PI * i) / count;
      var dx = Math.cos(ang);
      var dy = Math.sin(ang);
      var hit1 = intersectCircle(sx, sy, dx, dy, cx, cy, r);
      if (!hit1) continue;
      segments.push({ x0: sx, y0: sy, x1: hit1.x, y1: hit1.y });
      var refl = reflectVector(dx, dy, -hit1.nx, -hit1.ny);
      var hit2 = intersectCircle(hit1.x, hit1.y, refl.x, refl.y, cx, cy, r);
      if (hit2) {
        segments.push({ x0: hit1.x, y0: hit1.y, x1: hit2.x, y1: hit2.y });
      }
    }
    return segments;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    mode: "mirror",
    numRays: 220,
    source: { x: 160, y: 170 },
    dragging: false
  };

  function renderCaustics() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("pc2-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    var cx = w * 0.5;
    var cy = h * 0.5;
    var r = 135;

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#050811";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalCompositeOperation = "lighter";
    if (state.mode === "mirror") {
      var segs = traceMirrorCaustics(state.source.x, state.source.y, cx, cy, r, state.numRays);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var i = 0; i < segs.length; i++) {
        ctx.moveTo(segs[i].x0, segs[i].y0);
        ctx.lineTo(segs[i].x1, segs[i].y1);
      }
      ctx.stroke();
    } else {
      var bands = [
        { color: "rgba(239, 68, 68, 0.14)", ior: 1.46 },
        { color: "rgba(34, 197, 94, 0.14)", ior: 1.51 },
        { color: "rgba(59, 130, 246, 0.14)", ior: 1.56 }
      ];
      for (var b = 0; b < bands.length; b++) {
        ctx.strokeStyle = bands[b].color;
        ctx.beginPath();
        for (var k = 0; k < state.numRays; k++) {
          var a = -0.6 + (1.2 * k) / state.numRays;
          var dx = Math.cos(a);
          var dy = Math.sin(a);
          var h1 = intersectCircle(30, state.source.y, dx, dy, cx, cy, r);
          if (!h1) continue;
          ctx.moveTo(30, state.source.y);
          ctx.lineTo(h1.x, h1.y);
          var r1 = refractVector(dx, dy, h1.nx, h1.ny, 1.0, bands[b].ior);
          var h2 = intersectCircle(h1.x, h1.y, r1.x, r1.y, cx, cy, r);
          if (h2) {
            ctx.lineTo(h2.x, h2.y);
            var r2 = refractVector(r1.x, r1.y, -h2.nx, -h2.ny, bands[b].ior, 1.0);
            ctx.lineTo(h2.x + r2.x * 220, h2.y + r2.y * 220);
          }
        }
        ctx.stroke();
      }
    }

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(state.mode === "mirror" ? state.source.x : 30, state.source.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "pc2-modal";
    modal.innerHTML =
      '<div class="pc2-panel">' +
      '  <div class="pc2-header">' +
      '    <h2 class="pc2-title">2D Geometric Optics Caustics Mapper</h2>' +
      '    <button class="pc2-close-btn" id="pc2-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="pc2-body">' +
      '    <canvas id="pc2-canvas" width="420" height="320"></canvas>' +
      '    <div class="pc2-controls">' +
      '      <div class="pc2-group">' +
      '        <div class="pc2-label">Optics Mode</div>' +
      '        <button class="pc2-btn pc2-active" data-mode="mirror">Cardioid Mirror</button>' +
      '        <button class="pc2-btn" data-mode="lens">RGB Dispersive Lens</button>' +
      "      </div>" +
      '      <div class="pc2-group">' +
      '        <div class="pc2-row"><span>Ray Count</span><span class="pc2-val" id="pc2-ray-val">220</span></div>' +
      '        <input class="pc2-slider" id="pc2-rays" type="range" min="60" max="400" step="20" value="220">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="pc2-stats"><span>Snell Law + Additive Flux</span><span>Drag canvas to move light source</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var canvas = document.getElementById("pc2-canvas");
    canvas.addEventListener("mousedown", function (e) {
      state.dragging = true;
      var rect = canvas.getBoundingClientRect();
      state.source.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      state.source.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      renderCaustics();
    });
    window.addEventListener("mousemove", function (e) {
      if (!state.dragging) return;
      var rect = canvas.getBoundingClientRect();
      state.source.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      state.source.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      renderCaustics();
    });
    window.addEventListener("mouseup", function () {
      state.dragging = false;
    });

    var modeBtns = modal.querySelectorAll(".pc2-btn[data-mode]");
    modeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        modeBtns.forEach(function (b) {
          b.classList.remove("pc2-active");
        });
        btn.classList.add("pc2-active");
        state.mode = btn.getAttribute("data-mode");
        renderCaustics();
      });
    });

    document.getElementById("pc2-rays").addEventListener("input", function (e) {
      state.numRays = parseInt(e.target.value, 10);
      document.getElementById("pc2-ray-val").textContent = String(state.numRays);
      renderCaustics();
    });
    document.getElementById("pc2-close-btn").addEventListener("click", closeModal);
    renderCaustics();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    reflectVector: reflectVector,
    refractVector: refractVector,
    intersectCircle: intersectCircle,
    traceMirrorCaustics: traceMirrorCaustics,
    openModal: openModal,
    closeModal: closeModal
  };
});
