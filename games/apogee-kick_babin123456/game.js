(() => {
  const canvas = document.getElementById('orbit-canvas');
  const ctx = canvas.getContext('2d');

  const MISSIONS = [
    { name: 'Intelsat GTO-1', apogee: 35786, perigee: 220, inc: 7.0, targetEcc: 0.03, dvBudget: 1550 },
    { name: 'Kuiper Relay', apogee: 35786, perigee: 280, inc: 5.5, targetEcc: 0.025, dvBudget: 1520 },
    { name: 'MeteoSat-9', apogee: 35786, perigee: 190, inc: 8.2, targetEcc: 0.022, dvBudget: 1560 },
    { name: 'NavStar Geo', apogee: 35786, perigee: 350, inc: 4.0, targetEcc: 0.02, dvBudget: 1490 },
    { name: 'Polar Comms', apogee: 35786, perigee: 240, inc: 9.5, targetEcc: 0.02, dvBudget: 1580 },
    { name: 'TDRS-Delta', apogee: 35786, perigee: 210, inc: 6.5, targetEcc: 0.018, dvBudget: 1540 },
    { name: 'Galileo Geo', apogee: 35786, perigee: 300, inc: 5.0, targetEcc: 0.016, dvBudget: 1510 },
    { name: 'Inmarsat-6', apogee: 35786, perigee: 250, inc: 7.5, targetEcc: 0.015, dvBudget: 1540 },
    { name: 'EchoStar-X', apogee: 35786, perigee: 200, inc: 8.8, targetEcc: 0.014, dvBudget: 1560 },
    { name: 'Viasat-3', apogee: 35786, perigee: 320, inc: 3.5, targetEcc: 0.012, dvBudget: 1480 },
    { name: 'SES-O3b', apogee: 35786, perigee: 260, inc: 6.0, targetEcc: 0.011, dvBudget: 1520 },
    { name: 'Final GEO Lock', apogee: 35786, perigee: 185, inc: 10.0, targetEcc: 0.01, dvBudget: 1600 }
  ];

  const state = {
    missionIdx: 0,
    angle: Math.PI * 0.25,
    apogee: 35786,
    perigee: 220,
    inc: 7.0,
    dv: 1550,
    burning: false,
    burnTimer: 0,
    spin: 60,
    pitch: 0,
    warp: 5,
    finished: false,
    lastTime: performance.now()
  };

  const el = {
    missionLabel: document.getElementById('mission-label'),
    apogeeVal: document.getElementById('apogee-val'),
    perigeeVal: document.getElementById('perigee-val'),
    eccVal: document.getElementById('ecc-val'),
    dvVal: document.getElementById('dv-val'),
    phaseLabel: document.getElementById('phase-label'),
    spinLabel: document.getElementById('spin-label'),
    pitchLabel: document.getElementById('pitch-label'),
    incLabel: document.getElementById('inc-label'),
    spinSlider: document.getElementById('spin-slider'),
    pitchSlider: document.getElementById('pitch-slider'),
    warpSelect: document.getElementById('warp-select'),
    btnBurn: document.getElementById('btn-burn'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    missionBrief: document.getElementById('mission-brief'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function calcEcc(apogee, perigee) {
    const ra = apogee + 6371;
    const rp = perigee + 6371;
    return Math.abs(ra - rp) / (ra + rp);
  }

  function loadMission(idx) {
    state.missionIdx = idx;
    const m = MISSIONS[idx];
    state.angle = Math.PI * 0.25;
    state.apogee = m.apogee;
    state.perigee = m.perigee;
    state.inc = m.inc;
    state.dv = m.dvBudget;
    state.burning = false;
    state.burnTimer = 0;
    state.finished = false;
    el.btnBurn.disabled = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Mission ${m.name}: Ignite near apogee (top) with pitch near 0 deg.`;
    el.missionBrief.textContent = `${m.name} — Target eccentricity < ${m.targetEcc.toFixed(3)} at 35,786 km.`;
    updateHUD();
  }

  function updateHUD() {
    const ecc = calcEcc(state.apogee, state.perigee);
    el.missionLabel.textContent = `${state.missionIdx + 1} / ${MISSIONS.length}`;
    el.apogeeVal.textContent = `${Math.round(state.apogee).toLocaleString()} km`;
    el.perigeeVal.textContent = `${Math.round(state.perigee).toLocaleString()} km`;
    el.eccVal.textContent = ecc.toFixed(3);
    el.dvVal.textContent = `${Math.round(state.dv)} m/s`;
    el.spinLabel.textContent = `${state.spin} RPM`;
    el.pitchLabel.textContent = `${state.pitch.toFixed(1)} deg`;
    el.incLabel.textContent = `${state.inc.toFixed(1)} deg`;
    const distToApogee = Math.abs(Math.sin(state.angle - Math.PI));
    if (state.burning) el.phaseLabel.textContent = 'AKM BURN ACTIVE';
    else if (distToApogee < 0.22 && Math.cos(state.angle) < 0) el.phaseLabel.textContent = 'APOGEE WINDOW';
    else el.phaseLabel.textContent = 'COAST TO APOGEE';
  }

  function triggerBurn() {
    if (state.burning || state.finished || state.dv <= 0) return;
    state.burning = true;
    state.burnTimer = 4.2;
    el.btnBurn.disabled = true;
  }

  function step(dt) {
    const m = MISSIONS[state.missionIdx];
    const angularRate = (0.18 + 0.12 * (1 - calcEcc(state.apogee, state.perigee))) * state.warp;
    state.angle = (state.angle + angularRate * dt) % (Math.PI * 2);

    if (state.burning) {
      const burnDt = Math.min(dt, state.burnTimer);
      state.burnTimer -= burnDt;
      const dvUsed = 340 * burnDt;
      state.dv = Math.max(0, state.dv - dvUsed);

      const apogeeAlign = Math.max(0, -Math.cos(state.angle));
      const pitchEff = Math.cos((state.pitch * Math.PI) / 180);
      const spinEff = state.spin >= 45 && state.spin <= 95 ? 1.0 : 0.78;
      const gain = dvUsed * 24.5 * apogeeAlign * pitchEff * spinEff;

      state.perigee = Math.min(state.apogee, state.perigee + gain);
      state.inc = Math.max(0, state.inc - dvUsed * 0.0045 * apogeeAlign);

      if (state.burnTimer <= 0 || state.dv <= 0) {
        state.burning = false;
        state.finished = true;
        const ecc = calcEcc(state.apogee, state.perigee);
        if (ecc <= m.targetEcc) {
          el.statusBanner.className = 'status-banner ok';
          el.statusBanner.textContent = `Orbit circularized! Final e = ${ecc.toFixed(3)}.`;
          el.btnNext.disabled = state.missionIdx >= MISSIONS.length - 1;
        } else {
          el.statusBanner.className = 'status-banner bad';
          el.statusBanner.textContent = `Missed target (e = ${ecc.toFixed(3)} > ${m.targetEcc}). Reset and burn closer to apogee.`;
        }
      }
    }
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2 + 40;

    // Target GEO circle
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, 185, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Current transfer orbit
    const ecc = calcEcc(state.apogee, state.perigee);
    const rx = 185 * (1 - ecc * 0.45);
    const ry = 185;
    const focusOffset = ry * ecc * 0.55;

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - focusOffset, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Earth
    const grad = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, 28);
    grad.addColorStop(0, '#60a5fa');
    grad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();

    // Spacecraft
    const sx = cx + rx * Math.sin(state.angle);
    const sy = (cy - focusOffset) + ry * Math.cos(state.angle);
    ctx.fillStyle = state.burning ? '#f59e0b' : '#f8fafc';
    ctx.beginPath();
    ctx.arc(sx, sy, state.burning ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();

    if (state.burning) {
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    draw();
    requestAnimationFrame(loop);
  }

  el.spinSlider.addEventListener('input', (e) => { state.spin = Number(e.target.value); });
  el.pitchSlider.addEventListener('input', (e) => { state.pitch = Number(e.target.value); });
  el.warpSelect.addEventListener('change', (e) => { state.warp = Number(e.target.value); });
  el.btnBurn.addEventListener('click', triggerBurn);
  el.btnReset.addEventListener('click', () => loadMission(state.missionIdx));
  el.btnNext.addEventListener('click', () => {
    if (state.missionIdx < MISSIONS.length - 1) loadMission(state.missionIdx + 1);
  });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); triggerBurn(); }
    if (e.key === 'r' || e.key === 'R') loadMission(state.missionIdx);
    if (e.key === 'a' || e.key === 'ArrowLeft') {
      state.pitch = Math.max(-25, state.pitch - 1);
      el.pitchSlider.value = state.pitch;
    }
    if (e.key === 'd' || e.key === 'ArrowRight') {
      state.pitch = Math.min(25, state.pitch + 1);
      el.pitchSlider.value = state.pitch;
    }
  });

  loadMission(0);
  requestAnimationFrame(loop);
})();

/* Issue #4545: HiDPI DevicePixelRatio Canvas Scaling & Lifecycle Guard */
(function initHiDpiCanvas_4545() {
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
  window.__avHiDpi_4545 = { getDpr, scaleCanvases, scheduleScale };
})();
