(() => {
  const canvas = document.getElementById('dam-canvas');
  const ctx = canvas.getContext('2d');

  const STAGES = Array.from({ length: 10 }, (_, i) => ({ seepage: 0.35 + i * 0.05 }));
  const state = { stageIdx: 0, pump: 60, strut: 50, head: 1.2, lastTime: performance.now() };

  const el = {
    stageLabel: document.getElementById('stage-label'),
    headVal: document.getElementById('head-val'),
    boilVal: document.getElementById('boil-val'),
    pumpSlider: document.getElementById('pump-slider'),
    strutSlider: document.getElementById('strut-slider'),
    pumpReadout: document.getElementById('pump-readout'),
    strutReadout: document.getElementById('strut-readout'),
    btnExcavate: document.getElementById('btn-excavate'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadStage(idx) {
    state.stageIdx = idx; state.head = 1.2;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Draw down water head below 0.6 m and brace walers above 60%.';
    updateHUD();
  }

  function updateHUD() {
    el.stageLabel.textContent = `${state.stageIdx + 1} / ${STAGES.length}`;
    el.headVal.textContent = `${state.head.toFixed(2)} m`;
    el.boilVal.textContent = state.head > 1.5 ? 'HIGH' : state.head > 0.8 ? 'MED' : 'LOW';
    el.pumpReadout.textContent = `${state.pump}`;
    el.strutReadout.textContent = `${state.strut}`;
  }

  function step(dt) {
    const s = STAGES[state.stageIdx];
    const net = s.seepage - (state.pump / 100) * 0.85;
    state.head = Math.max(0.1, Math.min(2.5, state.head + net * dt));
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // River outside
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(0, 140, 180, 300);
    ctx.fillRect(580, 140, 180, 300);

    // Sheet piles
    ctx.fillStyle = '#64748b';
    ctx.fillRect(175, 90, 14, 340);
    ctx.fillRect(571, 90, 14, 340);

    // Cofferdam interior water
    const waterH = state.head * 90;
    ctx.fillStyle = 'rgba(6, 182, 212, 0.55)';
    ctx.fillRect(189, 420 - waterH, 382, waterH);

    // Timber struts
    ctx.strokeStyle = state.strut >= 60 ? '#ca8a04' : '#ef4444';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(189, 170); ctx.lineTo(571, 170); ctx.stroke();

    requestAnimationFrame(draw);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  el.pumpSlider.addEventListener('input', (e) => { state.pump = Number(e.target.value); updateHUD(); });
  el.strutSlider.addEventListener('input', (e) => { state.strut = Number(e.target.value); updateHUD(); });

  el.btnExcavate.addEventListener('click', () => {
    if (state.head <= 0.6 && state.strut >= 60) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Pier footing excavated dry and safe!';
      el.btnNext.disabled = state.stageIdx >= STAGES.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = 'Cannot excavate: lower water head <= 0.6 m and brace >= 60%.';
    }
  });

  el.btnReset.addEventListener('click', () => loadStage(0));
  el.btnNext.addEventListener('click', () => { if (state.stageIdx < STAGES.length - 1) loadStage(state.stageIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadStage(0);
  requestAnimationFrame(draw);
  requestAnimationFrame(loop);
})();


/* Unified Pause Controller, Focus Trap & How-to-Play Overlay (#4660: Cofferdam Pump) */
(function initPauseController_4660() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  let paused = false;
  let helpOpen = false;
  let muted = false;
  let lastFocused = null;
  let destroyed = false;

  let hudBtn = null;
  let pauseBackdrop = null;
  let helpBackdrop = null;

  function getFocusable(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"))
      .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
  }

  function openPause(source) {
    if (destroyed || paused) return;
    paused = true;
    lastFocused = document.activeElement;
    if (pauseBackdrop) pauseBackdrop.classList.add("is-open");
    if (hudBtn) {
      hudBtn.textContent = "Resume";
      hudBtn.setAttribute("aria-pressed", "true");
    }
    const first = getFocusable(pauseBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
    window.dispatchEvent(new CustomEvent("arcadeverse:pause", { detail: { source: source || "user" } }));
  }

  function closeHelp() {
    helpOpen = false;
    if (helpBackdrop) helpBackdrop.classList.remove("is-open");
    const first = getFocusable(pauseBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
  }

  function openHelp() {
    helpOpen = true;
    if (helpBackdrop) helpBackdrop.classList.add("is-open");
    const first = getFocusable(helpBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
  }

  function resume() {
    if (!paused) return;
    paused = false;
    helpOpen = false;
    if (helpBackdrop) helpBackdrop.classList.remove("is-open");
    if (pauseBackdrop) pauseBackdrop.classList.remove("is-open");
    if (hudBtn) {
      hudBtn.textContent = "Pause";
      hudBtn.setAttribute("aria-pressed", "false");
    }
    if (lastFocused && typeof lastFocused.focus === "function") {
      try { lastFocused.focus(); } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("arcadeverse:resume"));
  }

  function togglePause() {
    if (helpOpen) {
      closeHelp();
      return;
    }
    if (paused) resume();
    else openPause("keyboard");
  }

  function trapFocus(event, container) {
    const list = getFocusable(container);
    if (list.length === 0) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeyDown(event) {
    if (destroyed) return;
    const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    if (event.key === "Escape") {
      event.preventDefault();
      if (helpOpen) closeHelp();
      else if (paused) resume();
      else openPause("escape");
      return;
    }

    if (event.key === "p" || event.key === "P") {
      event.preventDefault();
      togglePause();
      return;
    }

    if (event.key === "Tab" && paused) {
      trapFocus(event, helpOpen ? helpBackdrop : pauseBackdrop);
      return;
    }

    if (paused && (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === " ")) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function makeBtn(text, cls, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "av-overlay-btn" + (cls ? " " + cls : "");
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  }

  function buildUi() {
    if (document.getElementById("av-pause-btn-4660")) return;

    hudBtn = document.createElement("button");
    hudBtn.id = "av-pause-btn-4660";
    hudBtn.type = "button";
    hudBtn.className = "av-pause-hud-btn";
    hudBtn.textContent = "Pause";
    hudBtn.setAttribute("aria-label", "Pause or resume Cofferdam Pump");
    hudBtn.setAttribute("aria-pressed", "false");
    hudBtn.addEventListener("click", togglePause);
    document.body.appendChild(hudBtn);

    pauseBackdrop = document.createElement("div");
    pauseBackdrop.className = "av-overlay-backdrop";
    pauseBackdrop.setAttribute("role", "dialog");
    pauseBackdrop.setAttribute("aria-modal", "true");
    pauseBackdrop.setAttribute("aria-label", "Cofferdam Pump paused");

    const card = document.createElement("div");
    card.className = "av-overlay-card";
    card.innerHTML =
      '<h2 class="av-overlay-title">Cofferdam Pump Paused</h2>' +
      '<p class="av-overlay-sub">Press <strong>P</strong> or <strong>Esc</strong> to toggle pause. Active inputs are held cleanly while paused.</p>';

    const actions = document.createElement("div");
    actions.className = "av-overlay-actions";
    actions.appendChild(makeBtn("Resume", "is-primary", resume));
    actions.appendChild(makeBtn("How to Play", "", openHelp));
    actions.appendChild(makeBtn("Restart", "", function () { window.location.reload(); }));
    const muteBtn = makeBtn("Sound: On", "", function () {
      muted = !muted;
      muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
      window.dispatchEvent(new CustomEvent("arcadeverse:mute", { detail: { muted: muted } }));
    });
    actions.appendChild(muteBtn);
    card.appendChild(actions);
    pauseBackdrop.appendChild(card);
    document.body.appendChild(pauseBackdrop);

    helpBackdrop = document.createElement("div");
    helpBackdrop.className = "av-overlay-backdrop";
    helpBackdrop.setAttribute("role", "dialog");
    helpBackdrop.setAttribute("aria-modal", "true");
    helpBackdrop.setAttribute("aria-label", "How to play Cofferdam Pump");
    const hCard = document.createElement("div");
    hCard.className = "av-overlay-card";
    hCard.innerHTML =
      '<h2 class="av-overlay-title">How to Play - Cofferdam Pump</h2>' +
      '<p class="av-overlay-sub">Use keyboard or touch controls to complete the objective and achieve the highest score.</p>' +
      '<ul class="av-shortcut-list">' +
      '<li><strong>Arrows / WASD</strong> - Move or steer</li>' +
      '<li><strong>Space / Enter</strong> - Primary action</li>' +
      '<li><strong>P / Esc</strong> - Pause or close overlay</li>' +
      '</ul>';
    const hActions = document.createElement("div");
    hActions.className = "av-overlay-actions";
    hActions.appendChild(makeBtn("Back to Pause", "is-primary", closeHelp));
    hCard.appendChild(hActions);
    helpBackdrop.appendChild(hCard);
    document.body.appendChild(helpBackdrop);
  }

  function onVisibilityChange() {
    if (document.hidden && !paused) openPause("visibilitychange");
  }

  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") teardown();
  }

  function teardown() {
    destroyed = true;
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("message", onMessage);
    if (hudBtn && hudBtn.parentNode) hudBtn.parentNode.removeChild(hudBtn);
    if (pauseBackdrop && pauseBackdrop.parentNode) pauseBackdrop.parentNode.removeChild(pauseBackdrop);
    if (helpBackdrop && helpBackdrop.parentNode) helpBackdrop.parentNode.removeChild(helpBackdrop);
  }

  function init() {
    if (destroyed) return;
    buildUi();
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.__avPauseController_4660 = {
    isPaused: function () { return paused; },
    pause: openPause,
    resume: resume,
    toggle: togglePause,
    openHelp: openHelp,
    closeHelp: closeHelp,
    teardown: teardown,
  };
})();
