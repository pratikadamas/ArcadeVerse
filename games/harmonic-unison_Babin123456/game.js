(function () {
  "use strict";

  const STAGES = [
    { key: "C3", freq: 130.81, strings: 2, detunes: [0, 18] },
    { key: "E3", freq: 164.81, strings: 2, detunes: [0, -22] },
    { key: "G3", freq: 196.00, strings: 2, detunes: [0, 26] },
    { key: "A3", freq: 220.00, strings: 3, detunes: [0, 16, -20] },
    { key: "C4", freq: 261.63, strings: 3, detunes: [0, -19, 24] },
    { key: "E4", freq: 329.63, strings: 3, detunes: [0, 22, 14] },
    { key: "G4", freq: 392.00, strings: 3, detunes: [0, -25, 18] },
    { key: "A4", freq: 440.00, strings: 3, detunes: [0, 28, -24] },
    { key: "C5", freq: 523.25, strings: 3, detunes: [0, -20, -14] },
    { key: "E5", freq: 659.25, strings: 3, detunes: [0, 19, -27] }
  ];

  const canvas = document.getElementById("scopeCanvas");
  const ctx = canvas.getContext("2d");
  const hudKey = document.getElementById("hudKey");
  const hudStage = document.getElementById("hudStage");
  const hudBeat = document.getElementById("hudBeat");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const stageDesc = document.getElementById("stageDesc");
  const pinDeck = document.getElementById("pinDeck");
  const meterClarity = document.getElementById("meterClarity");
  const barClarity = document.getElementById("barClarity");
  const btnStrike = document.getElementById("btnStrike");
  const btnMute = document.getElementById("btnMute");
  const btnCheck = document.getElementById("btnCheck");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stageIdx = 0;
  let score = 0;
  let cents = [];
  let audioCtx = null;
  let oscNodes = [];
  let gainNode = null;
  let phase = 0;
  let rafId = 0;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function stopAudio() {
    oscNodes.forEach(function (o) { try { o.stop(); o.disconnect(); } catch (e) {} });
    oscNodes = [];
    if (gainNode) { try { gainNode.disconnect(); } catch (e) {} gainNode = null; }
  }

  function strikeKey() {
    ensureAudio();
    if (!audioCtx) return;
    stopAudio();
    const st = STAGES[stageIdx];
    gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.22 / st.strings, audioCtx.currentTime + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 3.2);
    gainNode.connect(audioCtx.destination);

    cents.forEach(function (c) {
      const osc = audioCtx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = st.freq * Math.pow(2, c / 1200);
      osc.connect(gainNode);
      osc.start();
      oscNodes.push(osc);
    });
  }

  function updateOscFreqs() {
    const st = STAGES[stageIdx];
    oscNodes.forEach(function (osc, i) {
      if (audioCtx) {
        osc.frequency.setTargetAtTime(st.freq * Math.pow(2, cents[i] / 1200), audioCtx.currentTime, 0.02);
      }
    });
  }

  function maxBeatHz() {
    const st = STAGES[stageIdx];
    let maxB = 0;
    const f0 = st.freq;
    for (let i = 1; i < cents.length; i++) {
      const fi = f0 * Math.pow(2, cents[i] / 1200);
      maxB = Math.max(maxB, Math.abs(fi - f0));
    }
    return maxB;
  }

  function loadStage(idx) {
    stopAudio();
    stageIdx = idx;
    const st = STAGES[idx];
    cents = st.detunes.slice();
    btnNext.disabled = true;
    hudKey.textContent = st.key + " (" + st.freq.toFixed(0) + " Hz)";
    hudStage.textContent = (idx + 1) + " / " + STAGES.length;
    stageDesc.textContent = (st.strings === 2 ? "Bichord" : "Trichord") + " unison on " + st.key + ". Match free strings to String 1.";
    renderPins();
    updateMetrics();
  }

  function renderPins() {
    pinDeck.innerHTML = "";
    cents.forEach(function (val, i) {
      const card = document.createElement("div");
      card.className = "pin-card" + (i === 0 ? " locked" : "");
      const head = document.createElement("div");
      head.className = "pin-head";
      const label = document.createElement("span");
      label.textContent = i === 0 ? "String 1 (Ref)" : "String " + (i + 1) + " Pin";
      const readout = document.createElement("span");
      readout.id = "pinVal" + i;
      readout.textContent = i === 0 ? "0.0 c" : val.toFixed(1) + " c";
      head.appendChild(label);
      head.appendChild(readout);
      card.appendChild(head);

      if (i > 0) {
        const slider = document.createElement("input");
        slider.type = "range";
        slider.min = "-35";
        slider.max = "35";
        slider.step = "0.5";
        slider.value = String(val);
        slider.addEventListener("input", function () {
          cents[i] = Number(slider.value);
          readout.textContent = cents[i].toFixed(1) + " c";
          updateOscFreqs();
          updateMetrics();
        });
        card.appendChild(slider);
      }
      pinDeck.appendChild(card);
    });
  }

  function updateMetrics() {
    const b = maxBeatHz();
    hudBeat.textContent = b.toFixed(2) + " Hz";
    hudScore.textContent = String(score);
    const clarity = Math.max(0, Math.min(100, Math.round(100 - b * 14)));
    meterClarity.textContent = clarity + "%";
    barClarity.style.width = clarity + "%";
    barClarity.style.background = b <= 0.35 ? "#10b981" : "#f59e0b";
  }

  function drawScope() {
    phase += 0.06;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Center line
    const mid = canvas.height / 2;
    ctx.strokeStyle = "rgba(156,163,175,0.2)";
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(canvas.width, mid); ctx.stroke();

    const st = STAGES[stageIdx];
    const fRef = st.freq;
    ctx.strokeStyle = maxBeatHz() <= 0.35 ? "#10b981" : "#f59e0b";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x < canvas.width; x += 2) {
      const t = x / canvas.width * 0.04;
      let sum = 0;
      for (let i = 0; i < cents.length; i++) {
        const fi = fRef * Math.pow(2, cents[i] / 1200);
        const beatDiff = fi - fRef;
        sum += Math.sin(2 * Math.PI * (6 + beatDiff * 0.8) * t * 10 + phase);
      }
      const y = mid + (sum / cents.length) * 110;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    rafId = requestAnimationFrame(drawScope);
  }

  btnStrike.addEventListener("click", strikeKey);
  btnMute.addEventListener("click", stopAudio);
  btnCheck.addEventListener("click", function () {
    const b = maxBeatHz();
    if (b <= 0.35) {
      score += 150;
      btnNext.disabled = stageIdx >= STAGES.length - 1;
      statusBar.textContent = "Pure unison locked! Beat shimmer " + b.toFixed(2) + " Hz.";
    } else {
      statusBar.textContent = "Beat shimmer still audible (" + b.toFixed(2) + " Hz). Tune closer to 0.0 c.";
    }
    updateMetrics();
  });
  btnNext.addEventListener("click", function () {
    if (stageIdx < STAGES.length - 1) loadStage(stageIdx + 1);
  });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") helpModal.classList.add("hidden");
  });
  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "ARCADEVERSE_TEARDOWN") {
      cancelAnimationFrame(rafId);
      stopAudio();
      if (audioCtx) { try { audioCtx.close(); } catch (err) {} audioCtx = null; }
    }
  });

  loadStage(0);
  drawScope();
})();
