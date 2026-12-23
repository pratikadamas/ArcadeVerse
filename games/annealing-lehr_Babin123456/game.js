(function () {
  "use strict";
  const TARGETS = [
    [520, 390, 120], [540, 410, 130], [500, 350, 110], [560, 420, 140], [510, 370, 100],
    [550, 430, 125], [490, 340, 115], [575, 445, 135], [530, 385, 105], [585, 455, 145]
  ];
  const canvas = document.getElementById("lehrCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudStress = document.getElementById("hudStress");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const z1Range = document.getElementById("z1Range");
  const z2Range = document.getElementById("z2Range");
  const z3Range = document.getElementById("z3Range");
  const z1Val = document.getElementById("z1Val");
  const z2Val = document.getElementById("z2Val");
  const z3Val = document.getElementById("z3Val");
  const btnCheck = document.getElementById("btnCheck");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 0;
  let score = 0;

  function calcStress() {
    const t = TARGETS[stage];
    const e1 = Math.abs(Number(z1Range.value) - t[0]);
    const e2 = Math.abs(Number(z2Range.value) - t[1]);
    const e3 = Math.abs(Number(z3Range.value) - t[2]);
    return Math.min(100, Math.round((e1 + e2 + e3) / 4.2));
  }

  function mapY(temp) { return 360 - ((temp - 50) / 600) * 320; }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const t = TARGETS[stage];
    const xs = [120, 410, 700];

    // Ideal curve
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(xs[0], mapY(t[0]));
    ctx.lineTo(xs[1], mapY(t[1]));
    ctx.lineTo(xs[2], mapY(t[2]));
    ctx.stroke();
    ctx.setLineDash([]);

    // Actual curve
    const stress = calcStress();
    ctx.strokeStyle = stress <= 10 ? "#10b981" : "#f97316";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(xs[0], mapY(Number(z1Range.value)));
    ctx.lineTo(xs[1], mapY(Number(z2Range.value)));
    ctx.lineTo(xs[2], mapY(Number(z3Range.value)));
    ctx.stroke();

    hudStage.textContent = (stage + 1) + " / 10";
    hudStress.textContent = stress + "%";
    hudScore.textContent = String(score);
  }

  function sync() {
    z1Val.textContent = z1Range.value + " C";
    z2Val.textContent = z2Range.value + " C";
    z3Val.textContent = z3Range.value + " C";
    draw();
  }

  z1Range.addEventListener("input", sync);
  z2Range.addEventListener("input", sync);
  z3Range.addEventListener("input", sync);
  btnCheck.addEventListener("click", function () {
    const s = calcStress();
    if (s <= 10) {
      score += 120;
      btnNext.disabled = stage >= 9;
      statusBar.textContent = "Annealed cleanly! Residual stress: " + s + "%.";
    } else {
      statusBar.textContent = "Too much stress (" + s + "%). Match the dashed curve closer.";
    }
    draw();
  });
  btnNext.addEventListener("click", function () { if (stage < 9) { stage++; btnNext.disabled = true; draw(); } });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});
  sync();
})();

/* Issue #4544: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4544() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  let rafId = 0;
  let destroyed = false;
  function getDpr() {
    const raw = Number(window.devicePixelRatio || 1);
    if (!Number.isFinite(raw) || raw < 1) return 1;
    return Math.min(raw, 2);
  }
  function scaleCanvases() {
    if (destroyed) return;
    const dpr = getDpr();
    const list = document.querySelectorAll("canvas");
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (!c || typeof c.getBoundingClientRect !== "function") continue;
      const rect = c.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || c.clientWidth || c.width || 300));
      const h = Math.max(1, Math.round(rect.height || c.clientHeight || c.height || 150));
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.style.width = w + "px";
        c.style.height = h + "px";
      }
      const ctx = typeof c.getContext === "function" ? c.getContext("2d") : null;
      if (ctx && typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }
  function scheduleScale() {
    if (destroyed || rafId) return;
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    rafId = raf(function () {
      rafId = 0;
      scaleCanvases();
    });
  }
  function onMessage(event) {
    const type = event && event.data && event.data.type;
    if (type === "AV_RESIZE") {
      scheduleScale();
    } else if (type === "ARCADEVERSE_TEARDOWN") {
      destroyed = true;
      if (rafId) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else clearTimeout(rafId);
        rafId = 0;
      }
      window.removeEventListener("resize", scheduleScale);
      window.removeEventListener("message", onMessage);
    }
  }
  window.addEventListener("resize", scheduleScale, { passive: true });
  window.addEventListener("message", onMessage);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleScale, { once: true });
  } else {
    scheduleScale();
  }
  window.__avHiDpi_4544 = { getDpr, scaleCanvases, scheduleScale };
})();
