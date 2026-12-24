(() => {
  const canvas = document.getElementById('skyCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const altEl = document.getElementById('altDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const burnBtn = document.getElementById('burnBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let score = 0;
  let bx = 120;
  let by = 240;
  let vy = 0;
  let bandY = 180;
  let bandH = 110;
  let rafId = null;
  let lastTime = performance.now();

  function setupLevel(lvl) {
    bx = 120;
    by = 230;
    vy = 0;
    bandY = 90 + ((lvl * 47) % 210);
    bandH = Math.max(70, 120 - lvl * 4);
    updateHud();
  }

  function updateHud() {
    levelEl.textContent = `${level} / 10`;
    altEl.textContent = `${Math.round((H - by) * 6)} ft`;
    scoreEl.textContent = `${score}`;
  }

  function pulseBurner() {
    vy = Math.max(-130, vy - 75);
  }

  function step(dt) {
    vy += 110 * dt;
    by = Math.max(40, Math.min(H - 50, by + vy * dt));
    const inBand = by >= bandY && by <= bandY + bandH;
    bx += (inBand ? 140 : 45) * dt;

    if (bx >= W - 80) {
      score += 120 + level * 15;
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    }

    ctx.clearRect(0, 0, W, H);
    // Wind band corridor
    ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
    ctx.fillRect(0, bandY, W, bandH);
    ctx.strokeStyle = '#4ade80';
    ctx.strokeRect(0, bandY, W, bandH);

    // Balloon envelope
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(bx, by - 16, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.fillRect(bx - 7, by + 12, 14, 10);

    updateHud();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    rafId = requestAnimationFrame(loop);
  }

  burnBtn.addEventListener('click', pulseBurner);
  resetBtn.addEventListener('click', () => { level = 1; score = 0; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pulseBurner(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  setupLevel(1);
  rafId = requestAnimationFrame(loop);
})();

/* Issue #4604: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4604() {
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
  window.__avHiDpi_4604 = { getDpr, scaleCanvases, scheduleScale };
})();
