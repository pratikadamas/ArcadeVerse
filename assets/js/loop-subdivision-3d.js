(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLoopSubdivision3D = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function createTetrahedron() {
    var vertices = [
      [1, 1, 1],
      [1, -1, -1],
      [-1, 1, -1],
      [-1, -1, 1]
    ].map(normalizeVec);
    var faces = [
      [0, 1, 2],
      [0, 3, 1],
      [0, 2, 3],
      [1, 3, 2]
    ];
    return { vertices: vertices, faces: faces };
  }

  function createIcosahedron() {
    var t = (1.0 + Math.sqrt(5.0)) / 2.0;
    var raw = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
    ];
    var vertices = raw.map(normalizeVec);
    var faces = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
    ];
    return { vertices: vertices, faces: faces };
  }

  function normalizeVec(v) {
    var len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  function edgeKey(a, b) {
    return a < b ? a + "_" + b : b + "_" + a;
  }

  /**
   * Perform one step of Loop triangle-mesh subdivision.
   */
  function loopSubdivide(mesh) {
    var verts = mesh.vertices;
    var faces = mesh.faces;
    var edgeMap = Object.create(null);
    var adj = verts.map(function () {
      return [];
    });

    function addAdj(u, v) {
      if (adj[u].indexOf(v) === -1) adj[u].push(v);
    }

    for (var f = 0; f < faces.length; f++) {
      var tri = faces[f];
      for (var i = 0; i < 3; i++) {
        var a = tri[i];
        var b = tri[(i + 1) % 3];
        var c = tri[(i + 2) % 3];
        addAdj(a, b);
        addAdj(b, a);
        var key = edgeKey(a, b);
        if (!edgeMap[key]) {
          edgeMap[key] = { a: Math.min(a, b), b: Math.max(a, b), opp: [c], idx: -1 };
        } else {
          edgeMap[key].opp.push(c);
        }
      }
    }

    // 1. Update existing vertices using Loop's beta weights
    var newVerts = [];
    for (var v = 0; v < verts.length; v++) {
      var neighbors = adj[v];
      var n = neighbors.length;
      var beta = n === 3 ? 3.0 / 16.0 : 3.0 / (8.0 * n);
      var sx = 0;
      var sy = 0;
      var sz = 0;
      for (var k = 0; k < n; k++) {
        var nb = verts[neighbors[k]];
        sx += nb[0];
        sy += nb[1];
        sz += nb[2];
      }
      var selfW = 1.0 - n * beta;
      newVerts.push([
        selfW * verts[v][0] + beta * sx,
        selfW * verts[v][1] + beta * sy,
        selfW * verts[v][2] + beta * sz
      ]);
    }

    // 2. Create edge midpoints
    var keys = Object.keys(edgeMap);
    for (var e = 0; e < keys.length; e++) {
      var ed = edgeMap[keys[e]];
      var va = verts[ed.a];
      var vb = verts[ed.b];
      var pt;
      if (ed.opp.length >= 2) {
        var vc = verts[ed.opp[0]];
        var vd = verts[ed.opp[1]];
        pt = [
          0.375 * (va[0] + vb[0]) + 0.125 * (vc[0] + vd[0]),
          0.375 * (va[1] + vb[1]) + 0.125 * (vc[1] + vd[1]),
          0.375 * (va[2] + vb[2]) + 0.125 * (vc[2] + vd[2])
        ];
      } else {
        pt = [
          0.5 * (va[0] + vb[0]),
          0.5 * (va[1] + vb[1]),
          0.5 * (va[2] + vb[2])
        ];
      }
      ed.idx = newVerts.length;
      newVerts.push(pt);
    }

    // 3. Split each triangle into 4
    var newFaces = [];
    for (var fi = 0; fi < faces.length; fi++) {
      var t = faces[fi];
      var a0 = t[0];
      var b0 = t[1];
      var c0 = t[2];
      var eAB = edgeMap[edgeKey(a0, b0)].idx;
      var eBC = edgeMap[edgeKey(b0, c0)].idx;
      var eCA = edgeMap[edgeKey(c0, a0)].idx;

      newFaces.push([a0, eAB, eCA]);
      newFaces.push([b0, eBC, eAB]);
      newFaces.push([c0, eCA, eBC]);
      newFaces.push([eAB, eBC, eCA]);
    }

    return { vertices: newVerts, faces: newFaces };
  }

  /**
   * Compute V, E, F and Euler characteristic (V - E + F).
   */
  function computeEulerCharacteristic(mesh) {
    var V = mesh.vertices.length;
    var F = mesh.faces.length;
    var edges = Object.create(null);
    var E = 0;
    for (var i = 0; i < F; i++) {
      var tri = mesh.faces[i];
      for (var j = 0; j < 3; j++) {
        var key = edgeKey(tri[j], tri[(j + 1) % 3]);
        if (!edges[key]) {
          edges[key] = true;
          E++;
        }
      }
    }
    return { V: V, E: E, F: F, euler: V - E + F };
  }

  // --- Browser 3D Orbit Studio ---
  var state = {
    modalEl: null,
    cageType: "icosahedron",
    level: 1,
    yaw: 0.5,
    pitch: 0.35,
    dragging: false,
    lastX: 0,
    lastY: 0,
    mesh: null
  };

  function rebuildMesh() {
    var m = state.cageType === "tetrahedron" ? createTetrahedron() : createIcosahedron();
    for (var i = 0; i < state.level; i++) {
      m = loopSubdivide(m);
    }
    state.mesh = m;
  }

  function render3D() {
    if (typeof document === "undefined" || !state.mesh) return;
    var canvas = document.getElementById("ls3-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var cy = Math.cos(state.yaw);
    var sy = Math.sin(state.yaw);
    var cp = Math.cos(state.pitch);
    var sp = Math.sin(state.pitch);
    var scale = Math.min(w, h) * 0.36;
    var cx = w * 0.5;
    var cyScreen = h * 0.5;

    var projected = state.mesh.vertices.map(function (v) {
      var x1 = v[0] * cy - v[2] * sy;
      var z1 = v[0] * sy + v[2] * cy;
      var y2 = v[1] * cp - z1 * sp;
      var z2 = v[1] * sp + z1 * cp;
      var persp = 3.2 / (3.2 - z2 * 0.6);
      return [cx + x1 * scale * persp, cyScreen - y2 * scale * persp, z2];
    });

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1;
    ctx.beginPath();
    var faces = state.mesh.faces;
    for (var i = 0; i < faces.length; i++) {
      var f = faces[i];
      var p0 = projected[f[0]];
      var p1 = projected[f[1]];
      var p2 = projected[f[2]];
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p0[0], p0[1]);
    }
    ctx.stroke();

    var stats = computeEulerCharacteristic(state.mesh);
    var statsEl = document.getElementById("ls3-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Level " +
        state.level +
        " | V: " +
        stats.V +
        " | E: " +
        stats.E +
        " | F: " +
        stats.F +
        " | V-E+F: " +
        stats.euler;
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    rebuildMesh();

    var modal = document.createElement("div");
    modal.className = "ls3-modal";
    modal.innerHTML =
      '<div class="ls3-panel">' +
      '  <div class="ls3-header">' +
      '    <h2 class="ls3-title">Loop Triangle-Mesh Subdivision Studio</h2>' +
      '    <button class="ls3-close-btn" id="ls3-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="ls3-body">' +
      '    <canvas id="ls3-canvas" width="480" height="340"></canvas>' +
      '    <div class="ls3-controls">' +
      '      <div class="ls3-group">' +
      '        <div class="ls3-label">Base Polyhedron</div>' +
      '        <button class="ls3-btn ls3-active" data-cage="icosahedron">Icosahedron</button>' +
      '        <button class="ls3-btn" data-cage="tetrahedron">Tetrahedron</button>' +
      "      </div>" +
      '      <div class="ls3-group">' +
      '        <div class="ls3-label">Subdivision Level (0..3)</div>' +
      '        <input class="ls3-slider" id="ls3-level" type="range" min="0" max="3" step="1" value="1">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="ls3-stats"><span id="ls3-stats-text">Ready</span><span>Drag canvas to orbit 3D</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var canvas = document.getElementById("ls3-canvas");
    canvas.addEventListener("mousedown", function (e) {
      state.dragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
    });
    window.addEventListener("mousemove", function (e) {
      if (!state.dragging) return;
      state.yaw += (e.clientX - state.lastX) * 0.01;
      state.pitch += (e.clientY - state.lastY) * 0.01;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      render3D();
    });
    window.addEventListener("mouseup", function () {
      state.dragging = false;
    });

    var cageBtns = modal.querySelectorAll(".ls3-btn[data-cage]");
    cageBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        cageBtns.forEach(function (b) {
          b.classList.remove("ls3-active");
        });
        btn.classList.add("ls3-active");
        state.cageType = btn.getAttribute("data-cage");
        rebuildMesh();
        render3D();
      });
    });

    document.getElementById("ls3-level").addEventListener("input", function (e) {
      state.level = parseInt(e.target.value, 10);
      rebuildMesh();
      render3D();
    });
    document.getElementById("ls3-close-btn").addEventListener("click", closeModal);
    render3D();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createTetrahedron: createTetrahedron,
    createIcosahedron: createIcosahedron,
    loopSubdivide: loopSubdivide,
    computeEulerCharacteristic: computeEulerCharacteristic,
    openModal: openModal,
    closeModal: closeModal
  };
});
