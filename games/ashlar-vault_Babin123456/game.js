(() => {
  const canvas = document.getElementById('archCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const stabEl = document.getElementById('stabDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const crownSlider = document.getElementById('crownSlider');
  const buttressSlider = document.getElementById('buttressSlider');
  const crownVal = document.getElementById('crownVal');
  const buttressVal = document.getElementById('buttressVal');
  const strikeBtn = document.getElementById('strikeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  let level = 1;
  let score = 0;
  let targetRatio = 1.0;

  function setupLevel(lvl) {
    targetRatio = 0.75 + (lvl % 5) * 0.18;
    updateHud();
    draw();
  }

  function computeThrustOk() {
    const crown = parseFloat(crownSlider.value);
    const buttress = parseFloat(buttressSlider.value);
    const ratio = buttress / Math.max(0.3, crown);
    const err = Math.abs(ratio - targetRatio);
    return { ok: err < 0.22, err, ratio };
  }

  function updateHud() {
    const { ok } = computeThrustOk();
    levelEl.textContent = `${level} / 10`;
    stabEl.textContent = ok ? 'Safe (Middle Third)' : 'Unstable';
    stabEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const cx = W / 2;
    const baseY = 390;
    const rInner = 165;
    const rOuter = 225;

    // Piers
    const buttressW = 55 * parseFloat(buttressSlider.value);
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - rOuter - buttressW + 60, baseY - 40, buttressW, 80);
    ctx.fillRect(cx + rOuter - 60, baseY - 40, buttressW, 80);

    // Voussoir stones
    const stones = 13;
    for (let i = 0; i < stones; i++) {
      const a0 = Math.PI + (i / stones) * Math.PI;
      const a1 = Math.PI + ((i + 1) / stones) * Math.PI;
      ctx.beginPath();
      ctx.arc(cx, baseY, rOuter, a0, a1);
      ctx.arc(cx, baseY, rInner, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = i === Math.floor(stones / 2) ? '#94a3b8' : '#64748b';
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Catenary line of thrust
    const { ok, ratio } = computeThrustOk();
    const peakOffset = (ratio - targetRatio) * 75;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const ang = Math.PI + t * Math.PI;
      const midR = (rInner + rOuter) / 2 + Math.sin(t * Math.PI) * peakOffset;
      const x = cx + Math.cos(ang) * midR;
      const y = baseY + Math.sin(ang) * midR;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ok ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  function strikeCentering() {
    const { ok } = computeThrustOk();
    if (ok) {
      score += 120 + level * 15;
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    } else {
      score = Math.max(0, score - 25);
      updateHud();
    }
  }

  crownSlider.addEventListener('input', () => { crownVal.textContent = parseFloat(crownSlider.value).toFixed(1); updateHud(); draw(); });
  buttressSlider.addEventListener('input', () => { buttressVal.textContent = parseFloat(buttressSlider.value).toFixed(1); updateHud(); draw(); });
  strikeBtn.addEventListener('click', strikeCentering);
  resetBtn.addEventListener('click', () => { score = 0; level = 1; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); strikeCentering(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupLevel(1);
})();

/* Issue #4595: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4595() {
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
  window.__avHiDpi_4595 = { getDpr, scaleCanvases, scheduleScale };
})();
