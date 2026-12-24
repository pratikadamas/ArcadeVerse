(() => {
  const canvas = document.getElementById('cryo-canvas');
  const ctx = canvas.getContext('2d');

  const RUNS = Array.from({ length: 10 }, (_, i) => ({ targetT: 4.0 + i * 0.8 }));
  const state = { runIdx: 0, temp: 4.2, lhe: 90, ln2: 90, amps: 0, lastTime: performance.now() };

  const el = {
    runLabel: document.getElementById('run-label'),
    tempVal: document.getElementById('temp-val'),
    lheVal: document.getElementById('lhe-val'),
    fieldVal: document.getElementById('field-val'),
    ampSlider: document.getElementById('amp-slider'),
    ampReadout: document.getElementById('amp-readout'),
    btnLn2: document.getElementById('btn-ln2'),
    btnLhe: document.getElementById('btn-lhe'),
    btnLock: document.getElementById('btn-lock'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadRun(idx) {
    state.runIdx = idx; state.temp = 4.2; state.lhe = 90; state.ln2 = 90;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Target Field: ${RUNS[idx].targetT.toFixed(1)} T (keep coil < 5.5 K).`;
    updateHUD();
  }

  function updateHUD() {
    el.runLabel.textContent = `${state.runIdx + 1} / ${RUNS.length}`;
    el.tempVal.textContent = `${state.temp.toFixed(2)} K`;
    el.lheVal.textContent = `${Math.round(state.lhe)}%`;
    el.fieldVal.textContent = `${(state.amps * 0.8).toFixed(1)} T`;
    el.ampReadout.textContent = `${state.amps}`;
  }

  function step(dt) {
    state.ln2 = Math.max(0, state.ln2 - dt * 2.5);
    state.lhe = Math.max(0, state.lhe - dt * (1.2 + state.amps * 0.25));
    const heat = (state.amps * 0.04) + (state.ln2 < 20 ? 0.15 : 0) + (state.lhe < 20 ? 0.35 : 0);
    const cool = state.lhe > 15 ? 0.28 : 0;
    state.temp = Math.max(4.0, Math.min(12.0, state.temp + (heat - cool) * dt));
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    // Outer vacuum jacket
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 6;
    ctx.strokeRect(cx - 170, cy - 160, 340, 320);

    // LHe bath
    const h = (state.lhe / 100) * 260;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.fillRect(cx - 140, cy + 130 - h, 280, h);

    // Superconducting coil
    ctx.strokeStyle = state.temp > 5.5 ? '#ef4444' : '#22d3ee';
    ctx.lineWidth = 10;
    ctx.strokeRect(cx - 75, cy - 75, 150, 150);

    requestAnimationFrame(draw);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  el.btnLn2.addEventListener('click', () => { state.ln2 = 100; });
  el.btnLhe.addEventListener('click', () => { state.lhe = 100; });
  el.ampSlider.addEventListener('input', (e) => { state.amps = Number(e.target.value); updateHUD(); });

  el.btnLock.addEventListener('click', () => {
    const field = state.amps * 0.8;
    const target = RUNS[state.runIdx].targetT;
    if (state.temp > 5.5) {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'Thermal quench! Top off LHe/LN2 to cool coil below 5.5 K.';
    } else if (field >= target) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Field locked at ${field.toFixed(1)} T without quench!`;
      el.btnNext.disabled = state.runIdx >= RUNS.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Field ${field.toFixed(1)} T is below target ${target.toFixed(1)} T.`;
    }
  });

  el.btnReset.addEventListener('click', () => loadRun(0));
  el.btnNext.addEventListener('click', () => { if (state.runIdx < RUNS.length - 1) loadRun(state.runIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadRun(0);
  requestAnimationFrame(draw);
  requestAnimationFrame(loop);
})();


/* Dynamic prefers-reduced-motion Observer & Shake/Flash Governor (#4676: Cryostat Trap) */
(function initMotionSafety_4676() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_reduced_motion_4676";
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  let override = null;
  let lastFlashAt = 0;
  let btn = null;
  let destroyed = false;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "true") override = true;
    else if (saved === "false") override = false;
  } catch (_) {}

  function isReduced() { return override !== null ? override : Boolean(mq && mq.matches); }
  function apply() {
    const r = isReduced();
    document.documentElement.classList.toggle("av-reduced-motion", r);
    if (btn) {
      btn.setAttribute("aria-pressed", r ? "true" : "false");
      btn.textContent = r ? "Motion: Reduced" : "Motion: Full";
    }
  }
  function capShake(amp, dur) {
    if (isReduced()) return { amplitude: 0, durationMs: 0 };
    return { amplitude: Math.min(Math.max(0, Number(amp || 0)), 12), durationMs: Math.min(Math.max(0, Number(dur || 0)), 450) };
  }
  function allowFlash() {
    if (isReduced()) return false;
    const now = Date.now();
    if (now - lastFlashAt < 334) return false;
    lastFlashAt = now;
    return true;
  }
  function toggle() {
    override = !isReduced();
    try { window.localStorage.setItem(STORAGE_KEY, override ? "true" : "false"); } catch (_) {}
    apply();
  }
  function onMessage(e) { if (e && e.data && e.data.type === "ARCADEVERSE_TEARDOWN") teardown(); }
  function teardown() {
    destroyed = true;
    if (mq && typeof mq.removeEventListener === "function") mq.removeEventListener("change", apply);
    window.removeEventListener("message", onMessage);
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
  }
  function init() {
    if (destroyed) return;
    if (!document.getElementById("av-motion-btn-4676")) {
      btn = document.createElement("button");
      btn.id = "av-motion-btn-4676";
      btn.type = "button";
      btn.className = "av-motion-toggle-btn";
      btn.setAttribute("aria-label", "Toggle reduced motion for Cryostat Trap");
      btn.addEventListener("click", toggle);
      document.body.appendChild(btn);
      apply();
    }
    if (mq && typeof mq.addEventListener === "function") mq.addEventListener("change", apply);
    window.addEventListener("message", onMessage);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  window.__avMotionGovernor_4676 = { isReduced, capShake, allowFlash, toggle, teardown };
})();
