(function () {
  'use strict';

  const GORGES = [
    { name: 'Pine Gorge', target: 50 }, { name: 'Red Canyon', target: 60 },
    { name: 'Granite Chasm', target: 70 }, { name: 'Silver Creek', target: 45 },
    { name: 'Cedar Ravine', target: 75 }, { name: 'Basalt Rift', target: 85 },
    { name: 'Timber Gap', target: 55 }, { name: 'Windy Pass', target: 90 },
    { name: 'Iron Gulch', target: 80 }, { name: 'Eagle Span', target: 95 },
    { name: 'Deep Abyss', target: 105 }, { name: 'Grand Suspension', target: 110 }
  ];

  const canvas = document.getElementById('bridge-canvas');
  const ctx = canvas.getContext('2d');
  const tenSlider = document.getElementById('ten-slider');
  const gorgeLabel = document.getElementById('gorge-label');
  const tensionLabel = document.getElementById('tension-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;

  function render() {
    const g = GORGES[idx];
    const ten = parseInt(tenSlider.value, 10);
    gorgeLabel.textContent = 'Gorge ' + (idx + 1) + ' / ' + GORGES.length + ' (' + g.name + ', Target ' + g.target + ' kN)';
    tensionLabel.textContent = 'Anchor Tension: ' + ten + ' kN';

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const sag = Math.max(10, 120 - ten * 0.8);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(80, 120);
    ctx.quadraticCurveTo(380, 120 + sag, 680, 120);
    ctx.stroke();

    ctx.strokeStyle = '#8b949e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(80, 220);
    ctx.lineTo(680, 220);
    ctx.stroke();
  }

  tenSlider.addEventListener('input', render);

  document.getElementById('cross-btn').addEventListener('click', function () {
    const g = GORGES[idx];
    const ten = parseInt(tenSlider.value, 10);
    if (Math.abs(ten - g.target) <= 10) {
      feedbackMsg.textContent = 'Pack-mule crossed safely! Advancing to next gorge.';
      idx = (idx + 1) % GORGES.length;
      render();
    } else {
      feedbackMsg.textContent = 'Adjust Cable Tension near ' + g.target + ' kN.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  render();
})();


/* Unified Pause Controller, Focus Trap & How-to-Play Overlay (#4650: Catenary Bridge) */
(function initPauseController_4650() {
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
    if (document.getElementById("av-pause-btn-4650")) return;

    hudBtn = document.createElement("button");
    hudBtn.id = "av-pause-btn-4650";
    hudBtn.type = "button";
    hudBtn.className = "av-pause-hud-btn";
    hudBtn.textContent = "Pause";
    hudBtn.setAttribute("aria-label", "Pause or resume Catenary Bridge");
    hudBtn.setAttribute("aria-pressed", "false");
    hudBtn.addEventListener("click", togglePause);
    document.body.appendChild(hudBtn);

    pauseBackdrop = document.createElement("div");
    pauseBackdrop.className = "av-overlay-backdrop";
    pauseBackdrop.setAttribute("role", "dialog");
    pauseBackdrop.setAttribute("aria-modal", "true");
    pauseBackdrop.setAttribute("aria-label", "Catenary Bridge paused");

    const card = document.createElement("div");
    card.className = "av-overlay-card";
    card.innerHTML =
      '<h2 class="av-overlay-title">Catenary Bridge Paused</h2>' +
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
    helpBackdrop.setAttribute("aria-label", "How to play Catenary Bridge");
    const hCard = document.createElement("div");
    hCard.className = "av-overlay-card";
    hCard.innerHTML =
      '<h2 class="av-overlay-title">How to Play - Catenary Bridge</h2>' +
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

  window.__avPauseController_4650 = {
    isPaused: function () { return paused; },
    pause: openPause,
    resume: resume,
    toggle: togglePause,
    openHelp: openHelp,
    closeHelp: closeHelp,
    teardown: teardown,
  };
})();
