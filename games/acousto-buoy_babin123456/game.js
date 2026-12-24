(() => {
  const canvas = document.getElementById('sonar-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    target: { x: 180 + ((i * 83) % 420), y: 120 + ((i * 67) % 240) },
  }));

  const state = { levelIdx: 0, buoys: [], won: false };

  const els = {
    level: document.getElementById('hud-level'),
    buoys: document.getElementById('hud-buoys'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.buoys = [];
    state.won = false;
    els.btnNext.disabled = true;
    els.status.textContent = 'Deploy 3 hydrophone buoys to triangulate the acoustic source.';
    render();
  }

  canvas.addEventListener('click', (e) => {
    if (state.won) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const lv = LEVELS[state.levelIdx];

    if (state.buoys.length < 3) {
      const dist = Math.hypot(x - lv.target.x, y - lv.target.y);
      state.buoys.push({ x, y, dist });
      if (state.buoys.length === 3) {
        els.status.textContent = 'Click the 3-ring intersection to lock the vessel!';
      }
    } else if (Math.hypot(x - lv.target.x, y - lv.target.y) < 28) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = 'Acoustic source triangulated and locked!';
    } else {
      els.status.textContent = 'Missed intersection! Click where all 3 sonar rings meet.';
    }
    render();
  });

  els.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  function render() {
    const lv = LEVELS[state.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.buoys.textContent = `${state.buoys.length} / 3`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#040a10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const b of state.buoys) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.dist, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.won) {
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(lv.target.x, lv.target.y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  loadLevel(0);
})();

/* Issue #4538: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4538() {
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
  window.__avHiDpi_4538 = { getDpr, scaleCanvases, scheduleScale };
})();
