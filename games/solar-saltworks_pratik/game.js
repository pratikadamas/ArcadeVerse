(function () {
  "use strict";

  var CAMPAIGNS = 12;

  var state = {
    campaign: 1,
    haliteTons: 0,
    evapRate: 1.0,
    t: 0,
    p1: { baume: 3.5, vol: 100 },
    p2: { baume: 0, vol: 0 },
    p3: { baume: 0, vol: 0 }
  };

  function updateUI() {
    document.getElementById("ss-campaign").textContent =
      "Campaign " + state.campaign + " / " + CAMPAIGNS;
    document.getElementById("ss-score").textContent = "Halite: " + state.haliteTons + " t";
    document.getElementById("ss-weather").textContent = "Evap: " + state.evapRate.toFixed(1) + "x";

    document.getElementById("ss-b1").textContent = state.p1.baume.toFixed(1) + " Be";
    document.getElementById("ss-v1").textContent = "Vol: " + Math.round(state.p1.vol) + "%";

    document.getElementById("ss-b2").textContent = state.p2.baume.toFixed(1) + " Be";
    document.getElementById("ss-v2").textContent = "Vol: " + Math.round(state.p2.vol) + "%";

    document.getElementById("ss-b3").textContent = state.p3.baume.toFixed(1) + " Be";
    document.getElementById("ss-v3").textContent = "Vol: " + Math.round(state.p3.vol) + "%";
  }

  function tickEvap() {
    state.t++;
    state.evapRate = 0.8 + 0.6 * Math.sin(state.t * 0.15) + 0.6;
    if (state.p1.vol > 0) {
      state.p1.baume = Math.min(22, state.p1.baume + 0.45 * state.evapRate);
      state.p1.vol = Math.max(20, state.p1.vol - 0.5 * state.evapRate);
    }
    if (state.p2.vol > 0) {
      state.p2.baume = Math.min(26, state.p2.baume + 0.35 * state.evapRate);
      state.p2.vol = Math.max(15, state.p2.vol - 0.35 * state.evapRate);
    }
    if (state.p3.vol > 0) {
      state.p3.baume = Math.min(30, state.p3.baume + 0.3 * state.evapRate);
      state.p3.vol = Math.max(10, state.p3.vol - 0.25 * state.evapRate);
    }
    updateUI();
  }

  function init() {
    document.getElementById("ss-intake-btn").addEventListener("click", function () {
      state.p1.baume = 3.5;
      state.p1.vol = 100;
      document.getElementById("ss-status").textContent = "Tidal gate opened: fresh seawater at 3.5 Be.";
      updateUI();
    });

    document.getElementById("ss-to-gyp-btn").addEventListener("click", function () {
      if (state.p1.baume < 16) {
        document.getElementById("ss-status").textContent = "Wait for Concentrator to reach 16 Be!";
        return;
      }
      state.p2.baume = state.p1.baume;
      state.p2.vol = state.p1.vol;
      state.p1.vol = 0;
      state.p1.baume = 0;
      document.getElementById("ss-status").textContent = "Brine routed to Gypsum Settling Pond.";
      updateUI();
    });

    document.getElementById("ss-to-hal-btn").addEventListener("click", function () {
      if (state.p2.baume < 24) {
        document.getElementById("ss-status").textContent = "Wait for Gypsum Pond to reach 24 Be!";
        return;
      }
      state.p3.baume = state.p2.baume;
      state.p3.vol = state.p2.vol;
      state.p2.vol = 0;
      state.p2.baume = 0;
      document.getElementById("ss-status").textContent = "Gypsum isolated! Pure brine in Crystallizer.";
      updateUI();
    });

    document.getElementById("ss-harvest-btn").addEventListener("click", function () {
      if (state.p3.baume < 26) {
        document.getElementById("ss-status").textContent = "Wait for Crystallizer to reach 26 Be!";
        return;
      }
      state.haliteTons += 25;
      state.p3.vol = 0;
      state.p3.baume = 0;
      state.campaign = (state.campaign % CAMPAIGNS) + 1;
      document.getElementById("ss-status").textContent = "Harvested 25t pure Halite! Next campaign ready.";
      updateUI();
    });

    var modal = document.getElementById("ss-help-modal");
    document.getElementById("ss-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("ss-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    updateUI();
    setInterval(tickEvap, 400);
  }

  init();
})();
