(function () {
  "use strict";

  var RELAYS = [
    { ch: "A", code: ".-" },
    { ch: "S", code: "..." },
    { ch: "O", code: "---" },
    { ch: "R", code: ".-." },
    { ch: "K", code: "-.-" },
    { ch: "N", code: "-." },
    { ch: "M", code: "--" },
    { ch: "G", code: "--." },
    { ch: "D", code: "-.." },
    { ch: "U", code: "..-" },
    { ch: "W", code: ".--" },
    { ch: "P", code: ".--." }
  ];

  var state = {
    relayIdx: 0,
    score: 0,
    mirrorAz: 45,
    sunAz: 45,
    sent: "",
    t: 0,
    flash: 0
  };

  function isLocked() {
    return Math.abs(state.mirrorAz - state.sunAz) <= 8;
  }

  function updateUI() {
    var rel = RELAYS[state.relayIdx];
    document.getElementById("hm-mission").textContent =
      "Relay " + (state.relayIdx + 1) + " / " + RELAYS.length;
    document.getElementById("hm-score").textContent = "Score: " + state.score;
    document.getElementById("hm-az-val").textContent = String(state.mirrorAz);
    document.getElementById("hm-lock-val").textContent = isLocked() ? "LOCKED" : "OFF-AXIS";
    document.getElementById("hm-target-code").textContent = rel.code;
    document.getElementById("hm-target-char").textContent = rel.ch;
    document.getElementById("hm-sent-code").textContent = state.sent || "_";
  }

  function sendSymbol(sym) {
    if (!isLocked()) return;
    state.flash = 10;
    state.sent += sym;
    var rel = RELAYS[state.relayIdx];
    if (state.sent === rel.code) {
      state.score += 100;
      state.sent = "";
      state.relayIdx = (state.relayIdx + 1) % RELAYS.length;
    } else if (!rel.code.startsWith(state.sent)) {
      state.sent = "";
    }
    updateUI();
  }

  function drawScene() {
    var canvas = document.getElementById("hm-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    state.t += 0.015;
    state.sunAz = 45 + Math.sin(state.t) * 28;

    ctx.clearRect(0, 0, w, h);

    // Mountain ridge
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(120, 190);
    ctx.lineTo(280, 240);
    ctx.lineTo(440, 140);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Sun
    var sunX = 100 + (state.sunAz / 90) * 180;
    var sunY = 55;
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 18, 0, Math.PI * 2);
    ctx.fill();

    // Mirror station at (120, 190) -> Distant peak at (440, 140)
    var locked = isLocked();
    ctx.strokeStyle = state.flash > 0 ? "#fef08a" : locked ? "#38bdf8" : "#ef4444";
    ctx.lineWidth = state.flash > 0 ? 4 : 2;
    if (state.flash > 0) state.flash--;

    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(120, 190);
    var errY = (state.mirrorAz - state.sunAz) * 3.0;
    ctx.lineTo(440, 140 + errY);
    ctx.stroke();

    updateUI();
    requestAnimationFrame(drawScene);
  }

  function init() {
    document.getElementById("hm-az").addEventListener("input", function (e) {
      state.mirrorAz = parseInt(e.target.value, 10);
      updateUI();
    });
    document.getElementById("hm-dot-btn").addEventListener("click", function () {
      sendSymbol(".");
    });
    document.getElementById("hm-dash-btn").addEventListener("click", function () {
      sendSymbol("-");
    });
    document.getElementById("hm-clear-btn").addEventListener("click", function () {
      state.sent = "";
      updateUI();
    });

    var modal = document.getElementById("hm-help-modal");
    document.getElementById("hm-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("hm-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    window.addEventListener("keydown", function (e) {
      if (e.key === ".") sendSymbol(".");
      else if (e.key === "-") sendSymbol("-");
    });

    drawScene();
  }

  init();
})();
