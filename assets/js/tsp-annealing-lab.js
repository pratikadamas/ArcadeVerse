(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeTspAnnealingLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function tourLength(cities, tour) {
    var total = 0;
    var n = tour.length;
    for (var i = 0; i < n; i++) {
      total += dist(cities[tour[i]], cities[tour[(i + 1) % n]]);
    }
    return total;
  }

  function nearestNeighborTour(cities) {
    var n = cities.length;
    if (n === 0) return [];
    var used = new Uint8Array(n);
    var tour = [0];
    used[0] = 1;
    for (var step = 1; step < n; step++) {
      var last = tour[tour.length - 1];
      var bestIdx = -1;
      var bestD = Infinity;
      for (var i = 0; i < n; i++) {
        if (used[i]) continue;
        var d = dist(cities[last], cities[i]);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      tour.push(bestIdx);
      used[bestIdx] = 1;
    }
    return tour;
  }

  function reverseSegment(tour, i, j) {
    while (i < j) {
      var tmp = tour[i];
      tour[i] = tour[j];
      tour[j] = tmp;
      i++;
      j--;
    }
  }

  /**
   * Perform one improving 2-Opt swap. Returns true if improved.
   */
  function twoOptStep(cities, tour) {
    var n = tour.length;
    for (var i = 0; i < n - 1; i++) {
      for (var j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        var a = cities[tour[i]];
        var b = cities[tour[i + 1]];
        var c = cities[tour[j]];
        var d = cities[tour[(j + 1) % n]];
        var before = dist(a, b) + dist(c, d);
        var after = dist(a, c) + dist(b, d);
        if (after + 1e-9 < before) {
          reverseSegment(tour, i + 1, j);
          return true;
        }
      }
    }
    return false;
  }

  function solveTwoOpt(cities, tour, maxPasses) {
    var passes = maxPasses || 200;
    for (var p = 0; p < passes; p++) {
      if (!twoOptStep(cities, tour)) break;
    }
    return tour;
  }

  function annealingStep(cities, tour, temp, rng) {
    var n = tour.length;
    if (n < 4) return false;
    var rand = rng || Math.random;
    var i = Math.floor(rand() * (n - 2));
    var j = i + 2 + Math.floor(rand() * (n - i - 2));
    if (i === 0 && j === n - 1) return false;

    var a = cities[tour[i]];
    var b = cities[tour[i + 1]];
    var c = cities[tour[j]];
    var d = cities[tour[(j + 1) % n]];
    var dE = dist(a, c) + dist(b, d) - (dist(a, b) + dist(c, d));

    if (dE < 0 || rand() < Math.exp(-dE / Math.max(1e-6, temp))) {
      reverseSegment(tour, i + 1, j);
      return true;
    }
    return false;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    cities: [],
    tour: [],
    history: [],
    temp: 80.0,
    mode: "2opt",
    rafId: null
  };

  function initCities() {
    state.cities = [];
    state.tour = [];
    state.history = [];
    state.temp = 80.0;
    for (var i = 0; i < 24; i++) {
      state.cities.push({
        x: 30 + Math.random() * 360,
        y: 30 + Math.random() * 240
      });
      state.tour.push(i);
    }
  }

  function renderView() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("tal-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (state.mode === "2opt") {
      twoOptStep(state.cities, state.tour);
    } else if (state.mode === "sa") {
      for (var k = 0; k < 12; k++) {
        annealingStep(state.cities, state.tour, state.temp);
      }
      state.temp = Math.max(0.1, state.temp * 0.985);
    }

    var len = tourLength(state.cities, state.tour);
    state.history.push(len);
    if (state.history.length > 120) state.history.shift();

    // Draw tour
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var i = 0; i < state.tour.length; i++) {
      var c = state.cities[state.tour[i]];
      if (i === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    }
    ctx.closePath();
    ctx.stroke();

    // Draw cities
    ctx.fillStyle = "#f59e0b";
    for (var j = 0; j < state.cities.length; j++) {
      ctx.beginPath();
      ctx.arc(state.cities[j].x, state.cities[j].y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    var statsEl = document.getElementById("tal-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Tour Length: " + len.toFixed(1) + " | Temp: " + state.temp.toFixed(2);
    }
    state.rafId = requestAnimationFrame(renderView);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    initCities();

    var modal = document.createElement("div");
    modal.className = "tal-modal";
    modal.innerHTML =
      '<div class="tal-panel">' +
      '  <div class="tal-header">' +
      '    <h2 class="tal-title">TSP 2-Opt & Simulated Annealing Lab</h2>' +
      '    <button class="tal-close-btn" id="tal-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="tal-body">' +
      '    <canvas id="tal-canvas" width="420" height="300"></canvas>' +
      '    <div class="tal-controls">' +
      '      <div class="tal-group">' +
      '        <button class="tal-btn tal-active" data-mode="2opt">2-Opt Local Search</button>' +
      '        <button class="tal-btn" data-mode="sa">Simulated Annealing</button>' +
      '        <button class="tal-btn" id="tal-nn-btn">Nearest Neighbor</button>' +
      '        <button class="tal-btn" id="tal-reset-btn">Randomize Cities</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="tal-stats"><span id="tal-stats-text">Ready</span><span>Click canvas to add city</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var canvas = document.getElementById("tal-canvas");
    canvas.addEventListener("click", function (e) {
      var rect = canvas.getBoundingClientRect();
      var x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      var y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      state.cities.push({ x: x, y: y });
      state.tour.push(state.cities.length - 1);
    });

    modal.querySelectorAll(".tal-btn[data-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".tal-btn[data-mode]").forEach(function (b) {
          b.classList.remove("tal-active");
        });
        btn.classList.add("tal-active");
        state.mode = btn.getAttribute("data-mode");
        state.temp = 80.0;
      });
    });

    document.getElementById("tal-nn-btn").addEventListener("click", function () {
      state.tour = nearestNeighborTour(state.cities);
    });
    document.getElementById("tal-reset-btn").addEventListener("click", initCities);
    document.getElementById("tal-close-btn").addEventListener("click", closeModal);
    renderView();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    tourLength: tourLength,
    nearestNeighborTour: nearestNeighborTour,
    twoOptStep: twoOptStep,
    solveTwoOpt: solveTwoOpt,
    annealingStep: annealingStep,
    openModal: openModal,
    closeModal: closeModal
  };
});
