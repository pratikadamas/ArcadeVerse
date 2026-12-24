'use strict';

(() => {
  const canvas = document.getElementById('as-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudHead = document.getElementById('hud-head');
  const hudStat = document.getElementById('hud-stat');
  const banner = document.getElementById('as-banner');
  const modal = document.getElementById('as-modal');

  const NODES = 9;
  let lvlIdx = 0;
  let heights = [];
  let terrain = [];
  let springY = 140;
  let cisternY = 180;

  function loadLevel(idx) {
    lvlIdx = (idx + 12) % 12;
    springY = 130;
    cisternY = 175 + (lvlIdx % 3) * 15;
    terrain = Array.from({ length: NODES }, (_, i) => {
      const t = i / (NODES - 1);
      return 160 + Math.sin(t * Math.PI) * (170 + (lvlIdx % 4) * 20);
    });
    heights = terrain.map((ty, i) => (i === 0 ? springY : i === NODES - 1 ? cisternY : Math.min(ty, 220)));
    banner.classList.add('hidden');
    hudStat.textContent = 'READY';
    draw();
  }

  function testFlow() {
    let maxDip = 0;
    for (let i = 0; i < NODES; i++) {
      if (heights[i] < springY - 5) {
        hudStat.textContent = 'ABOVE GRADE';
        banner.innerHTML = `<div style="color:#f43f5e">Water Cannot Flow Uphill!</div><div style="font-size:0.95rem;color:#f5f5f4">Lower high arches below spring level</div>`;
        banner.classList.remove('hidden');
        return;
      }
      maxDip = Math.max(maxDip, heights[i] - springY);
    }
    const kPa = Math.round(maxDip * 0.98);
    hudHead.textContent = `${kPa} kPa`;
    if (kPa > 180) {
      hudStat.textContent = 'BURST';
      banner.innerHTML = `<div style="color:#f43f5e">Siphon Pipe Burst! (${kPa} kPa)</div><div style="font-size:0.95rem;color:#f5f5f4">Raise deep siphon arches</div>`;
      banner.classList.remove('hidden');
    } else {
      hudStat.textContent = 'FLOWING';
      banner.innerHTML = `<div>Valley ${lvlIdx + 1} Aqueduct Complete!</div><div style="font-size:0.95rem;color:#f5f5f4">Max Head: ${kPa} kPa — Click Next</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const stepX = 720 / (NODES - 1);
    const startX = 60;

    // Valley terrain
    ctx.fillStyle = '#292018';
    ctx.beginPath();
    ctx.moveTo(0, 480);
    for (let i = 0; i < NODES; i++) ctx.lineTo(startX + i * stepX, terrain[i]);
    ctx.lineTo(840, 480);
    ctx.closePath();
    ctx.fill();

    // Masonry piers
    ctx.strokeStyle = '#a8a29e';
    ctx.lineWidth = 10;
    for (let i = 0; i < NODES; i++) {
      const x = startX + i * stepX;
      if (heights[i] < terrain[i]) {
        ctx.beginPath(); ctx.moveTo(x, heights[i]); ctx.lineTo(x, terrain[i]); ctx.stroke();
      }
    }

    // Channel / Siphon pipe
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let i = 0; i < NODES; i++) {
      const x = startX + i * stepX;
      if (i === 0) ctx.moveTo(x, heights[i]); else ctx.lineTo(x, heights[i]);
    }
    ctx.stroke();

    hudLvl.textContent = `${lvlIdx + 1} / 12`;
  }

  canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const stepX = 720 / (NODES - 1);
    const idx = Math.round((mx - 60) / stepX);
    if (idx > 0 && idx < NODES - 1) {
      heights[idx] = Math.max(80, Math.min(terrain[idx], my));
      draw();
    }
  });

  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { testFlow(); e.preventDefault(); }
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-flow').addEventListener('click', testFlow);
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(lvlIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  loadLevel(0);
})();

/* Issue #4592: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4592() {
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
  window.__avHiDpi_4592 = { getDpr, scaleCanvases, scheduleScale };
})();
