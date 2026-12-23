(() => {
  const canvas = document.getElementById('ridgeCanvas');
  const ctx = canvas.getContext('2d');
  const legEl = document.getElementById('legDisplay');
  const qnhEl = document.getElementById('qnhDisplay');
  const clearEl = document.getElementById('clearDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const qnhSlider = document.getElementById('qnhSlider');
  const qnhVal = document.getElementById('qnhVal');
  const flyBtn = document.getElementById('flyBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let leg = 1;
  let score = 0;
  let ridgeQnh = 29.92;

  function setupLeg(lvl) {
    ridgeQnh = +(29.10 + ((lvl * 0.19) % 1.5)).toFixed(2);
    updateHud();
    draw();
  }

  function isSafe() {
    return Math.abs(parseFloat(qnhSlider.value) - ridgeQnh) <= 0.04;
  }

  function updateHud() {
    const ok = isSafe();
    legEl.textContent = `${leg} / 10`;
    qnhEl.textContent = `${ridgeQnh.toFixed(2)} inHg`;
    clearEl.textContent = ok ? 'Safe' : 'Terrain Risk';
    clearEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // Cloud ceiling
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(0, 0, W, 130);

    // Mountain ridge
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(280, 260);
    ctx.lineTo(460, 195);
    ctx.lineTo(660, 280);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Aircraft path
    const err = (parseFloat(qnhSlider.value) - ridgeQnh) * 90;
    const py = 165 - err;
    ctx.strokeStyle = isSafe() ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, py);
    ctx.lineTo(W - 60, py);
    ctx.stroke();
  }

  function crossRidge() {
    if (isSafe()) {
      score += 120 + leg * 15;
      leg = leg >= 10 ? 1 : leg + 1;
      setupLeg(leg);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  qnhSlider.addEventListener('input', () => { qnhVal.textContent = parseFloat(qnhSlider.value).toFixed(2); updateHud(); draw(); });
  flyBtn.addEventListener('click', crossRidge);
  resetBtn.addEventListener('click', () => { leg = 1; score = 0; setupLeg(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); crossRidge(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupLeg(1);
})();

/* Issue #4540: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4540() {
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
  window.__avHiDpi_4540 = { getDpr, scaleCanvases, scheduleScale };
})();
