(function () {
  'use strict';

  const canvas = document.getElementById('bc-canvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('bc-stage');
  const ventsEl = document.getElementById('bc-vents');
  const modal = document.getElementById('bc-modal');

  let sill = 1;
  let vents = [];

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (vents.length >= 2) {
      const step = 8;
      for (let y = 0; y < canvas.height; y += step) {
        for (let x = 0; x < canvas.width; x += step) {
          let best = 0;
          let bestD = Infinity;
          for (let i = 0; i < vents.length; i++) {
            const d = (x - vents[i].x) ** 2 + (y - vents[i].y) ** 2;
            if (d < bestD) { bestD = d; best = i; }
          }
          ctx.fillStyle = `hsl(${(best * 45) % 360}, 35%, 22%)`;
          ctx.fillRect(x, y, step, step);
        }
      }
    }

    for (const v of vents) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(v.x, v.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    stageEl.textContent = `Sill ${sill} / 10`;
    ventsEl.textContent = `Vents: ${vents.length} / 6`;
  }

  canvas.addEventListener('click', (e) => {
    if (vents.length >= 6) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    vents.push({ x, y });
    draw();
  });

  document.getElementById('bc-cool-btn').addEventListener('click', () => {
    if (vents.length >= 3) {
      sill = (sill % 10) + 1;
      vents = [];
      draw();
    }
  });
  document.getElementById('bc-reset-btn').addEventListener('click', () => { vents = []; draw(); });
  document.getElementById('bc-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('bc-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); document.getElementById('bc-cool-btn').click(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  draw();
})();

/* Issue #4606: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4606() {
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
  window.__avHiDpi_4606 = { getDpr, scaleCanvases, scheduleScale };
})();
