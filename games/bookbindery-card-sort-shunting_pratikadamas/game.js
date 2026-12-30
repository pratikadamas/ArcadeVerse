(() => {
  "use strict";

  const TRACK_COUNT = 3;
  const MAX_CAPACITY = 4;

  const hudRound = document.getElementById("hud-round");
  const hudScore = document.getElementById("hud-score");
  const hudShunts = document.getElementById("hud-shunts");
  const hudNext = document.getElementById("hud-next");
  const statusText = document.getElementById("status-text");
  const exitCardsEl = document.getElementById("exit-cards");
  const tracksGridEl = document.getElementById("tracks-grid");

  const btnExit = document.getElementById("btn-exit");
  const btnHow = document.getElementById("btn-how");
  const btnCloseHow = document.getElementById("btn-close-how");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const howModal = document.getElementById("how-modal");

  const state = {
    round: 1,
    score: 0,
    shunts: 0,
    paused: false,
    tracks: [[], [], []],
    exited: [],
    totalCards: 6,
    nextExpected: 1,
    selectedTrack: -1
  };

  function startRound(roundNum) {
    state.round = roundNum;
    state.totalCards = Math.min(9, 5 + roundNum);
    state.exited = [];
    state.nextExpected = 1;
    state.selectedTrack = -1;
    state.tracks = [[], [], []];

    const deck = [];
    for (let i = 1; i <= state.totalCards; i += 1) deck.push(i);
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }

    deck.forEach((card, idx) => {
      const t = idx % TRACK_COUNT;
      if (state.tracks[t].length < MAX_CAPACITY) {
        state.tracks[t].push(card);
      } else {
        const fallback = state.tracks.find((tr) => tr.length < MAX_CAPACITY);
        if (fallback) fallback.push(card);
      }
    });

    statusText.textContent = "Select a source track (1-3), then a destination track or Exit.";
    renderAll();
  }

  function renderAll() {
    hudRound.textContent = String(state.round);
    hudScore.textContent = String(state.score);
    hudShunts.textContent = String(state.shunts);
    hudNext.textContent = state.nextExpected <= state.totalCards ? "#" + state.nextExpected : "Done";

    exitCardsEl.innerHTML = "";
    state.exited.forEach((num) => {
      const chip = document.createElement("span");
      chip.className = "exit-chip";
      chip.textContent = "#" + num;
      exitCardsEl.appendChild(chip);
    });

    tracksGridEl.innerHTML = "";
    state.tracks.forEach((track, idx) => {
      const col = document.createElement("div");
      col.className = "track-col";
      if (idx === state.selectedTrack) col.classList.add("selected");
      if (track.length >= MAX_CAPACITY) col.classList.add("full");
      col.setAttribute("tabindex", "0");
      col.setAttribute("role", "button");
      col.setAttribute("aria-label", "Siding Track " + (idx + 1));

      const title = document.createElement("div");
      title.className = "track-title";
      title.innerHTML = "<span>Track " + (idx + 1) + "</span><span>" + track.length + "/" + MAX_CAPACITY + "</span>";
      col.appendChild(title);

      const stack = document.createElement("div");
      stack.className = "card-stack";
      track.forEach((num, cIdx) => {
        const card = document.createElement("div");
        card.className = "sig-card" + (cIdx === track.length - 1 ? " top-card" : "");
        card.textContent = "#" + num;
        stack.appendChild(card);
      });
      col.appendChild(stack);

      col.addEventListener("click", () => handleTrackClick(idx));
      tracksGridEl.appendChild(col);
    });
  }

  function handleTrackClick(idx) {
    if (state.paused) return;
    if (state.selectedTrack === -1) {
      if (state.tracks[idx].length === 0) {
        statusText.textContent = "Track " + (idx + 1) + " is empty.";
        return;
      }
      state.selectedTrack = idx;
      statusText.textContent = "Selected Track " + (idx + 1) + ". Pick destination track or Send Top to Exit.";
      renderAll();
      return;
    }

    if (state.selectedTrack === idx) {
      state.selectedTrack = -1;
      statusText.textContent = "Selection cleared.";
      renderAll();
      return;
    }

    if (state.tracks[idx].length >= MAX_CAPACITY) {
      statusText.textContent = "Track " + (idx + 1) + " is full (" + MAX_CAPACITY + "/" + MAX_CAPACITY + ")! Move rejected.";
      state.selectedTrack = -1;
      renderAll();
      return;
    }

    const card = state.tracks[state.selectedTrack].pop();
    state.tracks[idx].push(card);
    state.shunts += 1;
    state.selectedTrack = -1;
    statusText.textContent = "Shunted #" + card + " to Track " + (idx + 1) + ".";
    renderAll();
  }

  function sendTopToExit() {
    if (state.paused || state.selectedTrack === -1) return;
    const track = state.tracks[state.selectedTrack];
    if (track.length === 0) return;

    const top = track[track.length - 1];
    if (top !== state.nextExpected) {
      statusText.textContent = "Expected #" + state.nextExpected + " next, not #" + top + ".";
      return;
    }

    track.pop();
    state.exited.push(top);
    state.nextExpected += 1;
    state.score += 50 * state.round;
    state.selectedTrack = -1;

    if (state.exited.length >= state.totalCards) {
      state.score += 150;
      startRound(state.round + 1);
      return;
    }

    statusText.textContent = "Dispatched #" + top + " to Exit Rail.";
    renderAll();
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "1" || e.key === "2" || e.key === "3") {
      handleTrackClick(Number(e.key) - 1);
    } else if (e.key === "e" || e.key === "E" || e.key === "Enter") {
      sendTopToExit();
    }
  });

  btnExit.addEventListener("click", sendTopToExit);

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Resume" : "Pause";
  });

  btnRestart.addEventListener("click", () => {
    state.score = 0;
    state.shunts = 0;
    state.paused = false;
    btnPause.textContent = "Pause";
    startRound(1);
  });

  btnHow.addEventListener("click", () => {
    howModal.hidden = false;
  });

  btnCloseHow.addEventListener("click", () => {
    howModal.hidden = true;
  });

  howModal.addEventListener("click", (e) => {
    if (e.target === howModal) howModal.hidden = true;
  });

  startRound(1);
})();

