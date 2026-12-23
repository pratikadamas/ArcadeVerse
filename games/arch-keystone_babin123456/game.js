(() => {
  const canvas = document.getElementById('arch-canvas');
  const ctx = canvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    name: `Span ${i + 1}`,
    target: [1, 2, 2, 3, 2, 2, 1],
    initial: [1, 1, 3, 2, 1, 3, 1].map((v, idx) => ((v + i + idx) % 3) + 1)
  }));

  const state = {
    levelIdx: 0,
    stones: [],
    struck: false,
    collapsed: false,
    collapseT: 0
  };

  const el = {
    spanLabel: document.getElementById('span-label'),
    marginVal: document.getElementById('margin-val'),
    frameVal: document.getElementById('frame-val'),
    slotList: document.getElementById('slot-list'),
    btnStrike: document.getElementById('btn-strike'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function computeMargin() {
    const t = LEVELS[state.levelIdx].target;
    let err = 0;
    for (let i = 0; i < 7; i++) {
      err += Math.abs(state.stones[i] - t[i]);
    }
    return Math.max(0, Math.round(100 - err * 16));
  }

  function renderSlotButtons() {
    el.slotList.innerHTML = '';
    state.stones.forEach((val, idx) => {
      const btn = document.createElement('button');
      btn.className = 'slot-btn';
      btn.textContent = idx === 3 ? `Key: T${val}` : `V${idx + 1}: T${val}`;
      btn.disabled = state.struck;
      btn.addEventListener('click', () => {
        if (state.struck) return;
        state.stones[idx] = (state.stones[idx] % 3) + 1;
        renderSlotButtons();
        updateHUD();
      });
      el.slotList.appendChild(btn);
    });
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.stones = [...LEVELS[idx].initial];
    state.struck = false;
    state.collapsed = false;
    state.collapseT = 0;
    el.btnStrike.disabled = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Adjust voussoir blocks, then strike centering to test load.';
    renderSlotButtons();
    updateHUD();
  }

  function updateHUD() {
    const margin = computeMargin();
    el.spanLabel.textContent = `${state.levelIdx + 1} / ${LEVELS.length}`;
    el.marginVal.textContent = `${margin}%`;
    el.frameVal.textContent = state.struck ? 'REMOVED' : 'LOCKED';
  }

  function strikeCentering() {
    if (state.struck) return;
    state.struck = true;
    el.btnStrike.disabled = true;
    renderSlotButtons();
    updateHUD();
    const margin = computeMargin();
    if (margin >= 68) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Arch holds! Thrust line stays inside masonry (${margin}% margin).`;
      el.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
    } else {
      state.collapsed = true;
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Arch collapsed! Thrust margin ${margin}% is too low. Reset and rebalance.`;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = 370;
    const rInner = 150;
    const rOuter = 225;

    if (state.collapsed && state.collapseT < 1) {
      state.collapseT = Math.min(1, state.collapseT + 0.03);
    }

    // Timber centering
    if (!state.struck) {
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, rInner - 4, Math.PI, 0);
      ctx.stroke();
    }

    // Voussoirs
    const count = 7;
    const stepA = Math.PI / count;
    for (let i = 0; i < count; i++) {
      const a0 = Math.PI + i * stepA;
      const a1 = a0 + stepA;
      const drop = state.collapsed ? state.collapseT * (90 + (i === 3 ? 60 : 20)) : 0;
      ctx.save();
      ctx.translate(0, drop);
      ctx.fillStyle = i === 3 ? '#eab308' : `hsl(32, 18%, ${30 + state.stones[i] * 8}%)`;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, a0, a1);
      ctx.arc(cx, cy, rInner, a1, a0, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Catenary thrust line
    if (!state.collapsed) {
      const margin = computeMargin();
      ctx.strokeStyle = margin >= 68 ? '#22c55e' : '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const a = Math.PI + t * Math.PI;
        const wobble = (100 - margin) * 0.45 * Math.sin(t * Math.PI * 3);
        const r = (rInner + rOuter) / 2 + wobble;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    requestAnimationFrame(draw);
  }

  el.btnStrike.addEventListener('click', strikeCentering);
  el.btnReset.addEventListener('click', () => loadLevel(state.levelIdx));
  el.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'r' || e.key === 'R') loadLevel(state.levelIdx);
  });

  loadLevel(0);
  requestAnimationFrame(draw);
})();

/* Issue #4593: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4593() {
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
  window.__avHiDpi_4593 = { getDpr, scaleCanvases, scheduleScale };
})();
