"use strict";

(() => {
  const SHIFT_GOAL = 16;
  const MAX_WALKAWAYS = 3;
  const MAX_ROW_LENGTH = 5;
  const MAX_TURNS = 28;
  const BASE_PATIENCE = 7;
  const SIZE_ORDER = {
    small: { label: "Small", points: 10, paid: 8 },
    medium: { label: "Medium", points: 15, paid: 12 },
    large: { label: "Large", points: 20, paid: 16 }
  };
  const ARRIVAL_SIZES = [
    "small", "large", "medium", "small", "medium", "large",
    "large", "small", "medium", "large", "medium", "small"
  ];
  const GUEST_NAMES = [
    "Mira", "Nori", "Asha", "Theo", "Sana", "Ivo",
    "Lina", "Remy", "Noor", "Arin", "Milo", "Esme"
  ];
  const LANE_ORDER = ["garden", "window"];
  const LANE_LABELS = { garden: "Garden Row", window: "Window Row" };
  const elements = {
    served: document.getElementById("served-value"),
    score: document.getElementById("score-value"),
    streak: document.getElementById("streak-value"),
    walked: document.getElementById("walked-value"),
    level: document.getElementById("level-value"),
    turn: document.getElementById("turn-value"),
    gardenQueue: document.getElementById("garden-queue"),
    windowQueue: document.getElementById("window-queue"),
    gardenCount: document.getElementById("garden-count"),
    windowCount: document.getElementById("window-count"),
    sizeButtons: Array.from(document.querySelectorAll(".size-option")),
    eligibility: document.getElementById("eligibility-note"),
    serve: document.getElementById("serve-button"),
    serveLabel: document.getElementById("serve-label"),
    status: document.getElementById("game-status"),
    eventLog: document.getElementById("event-log"),
    helpOverlay: document.getElementById("help-overlay"),
    helpButton: document.getElementById("help-button"),
    helpStart: document.getElementById("help-start"),
    helpClose: document.getElementById("help-close"),
    restart: document.getElementById("restart-button"),
    pause: document.getElementById("pause-button"),
    pauseOverlay: document.getElementById("pause-overlay"),
    resume: document.getElementById("resume-button"),
    resultOverlay: document.getElementById("result-overlay"),
    resultTitle: document.getElementById("result-title"),
    resultCopy: document.getElementById("result-copy"),
    resultEyebrow: document.getElementById("result-eyebrow"),
    resultRestart: document.getElementById("result-restart")
  };

  let game = createNewShift();
  let selectedSize = "small";
  let phaseBeforeHelp = "ready";
  let nextTicketId = 1;
  let arrivalIndex = 0;
  let nextLaneIndex = 0;

  function createNewShift() {
    return {
      phase: "ready",
      lanes: { garden: [], window: [] },
      served: 0,
      score: 0,
      streak: 0,
      walkaways: 0,
      turns: 0,
      paidTotal: 0
    };
  }

  function makeGuest(lane, size, stepsToTable) {
    const ticketId = nextTicketId;
    nextTicketId += 1;
    return {
      ticketId,
      lane,
      size,
      name: GUEST_NAMES[(ticketId - 1) % GUEST_NAMES.length],
      paid: SIZE_ORDER[size].paid,
      waitTurns: 0,
      stepsToTable,
      look: (ticketId - 1) % 4
    };
  }

  function prepareOpeningLine() {
    const firstGuests = [
      { lane: "garden", size: "medium", steps: 0 },
      { lane: "window", size: "medium", steps: 0 },
      { lane: "garden", size: "large", steps: 1 },
      { lane: "window", size: "small", steps: 1 }
    ];
    firstGuests.forEach((entry) => {
      game.lanes[entry.lane].push(makeGuest(entry.lane, entry.size, entry.steps));
    });
    nextLaneIndex = 0;
    arrivalIndex = 0;
  }

  function currentLevel() {
    return Math.min(4, Math.floor(game.served / 4) + 1);
  }

  function patienceLimit() {
    return Math.max(4, BASE_PATIENCE - Math.floor(game.served / 8));
  }

  function getOldestCompatibleWaiting(lanes, size) {
    const candidates = [];
    LANE_ORDER.forEach((laneName) => {
      const firstGuest = lanes[laneName][0];
      if (firstGuest && firstGuest.stepsToTable === 0 && firstGuest.size === size) {
        candidates.push({ lane: laneName, guest: firstGuest });
      }
    });
    return candidates.reduce((oldest, candidate) => {
      if (!oldest || candidate.guest.ticketId < oldest.guest.ticketId) return candidate;
      return oldest;
    }, null);
  }

  function getOldestFrontTicket() {
    return LANE_ORDER.reduce((oldest, laneName) => {
      const guest = game.lanes[laneName][0];
      if (guest && (!oldest || guest.ticketId < oldest.ticketId)) return guest;
      return oldest;
    }, null);
  }

  function addEvent(message) {
    const item = document.createElement("li");
    item.textContent = message;
    elements.eventLog.prepend(item);
    while (elements.eventLog.children.length > 4) {
      elements.eventLog.lastElementChild.remove();
    }
  }

  function setStatus(message) {
    elements.status.textContent = message;
  }

  function createSvgElement(name, attributes) {
    const svgNamespace = "http://www.w3.org/2000/svg";
    const node = document.createElementNS(svgNamespace, name);
    Object.keys(attributes).forEach((key) => node.setAttribute(key, attributes[key]));
    return node;
  }

  function createGuestPortrait(look) {
    const portrait = createSvgElement("svg", {
      viewBox: "0 0 48 48",
      class: "guest-avatar",
      "data-look": String(look),
      "aria-hidden": "true",
      focusable: "false"
    });
    portrait.appendChild(createSvgElement("path", {
      d: "M8 45c1-10 7-15 16-15s15 5 16 15z",
      class: "avatar-shirt"
    }));
    portrait.appendChild(createSvgElement("path", {
      d: "M14 18c0-8 4-13 10-13s10 5 10 13v5c0 7-4 11-10 11s-10-4-10-11z",
      class: "avatar-face"
    }));
    portrait.appendChild(createSvgElement("path", {
      d: "M13 20c-1-10 3-16 11-16 8 0 12 6 11 16l-4-5-2-6-8 3-5 7z",
      class: "avatar-hair"
    }));
    portrait.appendChild(createSvgElement("path", {
      d: "M20 23h.1M28 23h.1M21 28c2 2 4 2 6 0",
      fill: "none",
      stroke: "#46362e",
      "stroke-linecap": "round",
      "stroke-width": "1.7"
    }));
    return portrait;
  }

  function createGuestCard(guest, index, selectedCandidate) {
    const card = document.createElement("li");
    card.className = "guest-ticket";
    card.dataset.ticket = String(guest.ticketId);
    card.dataset.size = guest.size;
    card.dataset.distance = String(guest.stepsToTable);
    card.setAttribute("aria-label", describeGuest(guest, index, selectedCandidate));
    if (index === 0) card.classList.add("is-front");
    if (selectedCandidate && selectedCandidate.guest === guest) card.classList.add("is-eligible");
    if (index > 0) card.classList.add("is-blocked");

    const topLine = document.createElement("div");
    topLine.className = "ticket-topline";
    const ticketNumber = document.createElement("span");
    ticketNumber.className = "ticket-number";
    ticketNumber.textContent = "TICKET " + String(guest.ticketId).padStart(2, "0");
    const paidStamp = document.createElement("span");
    paidStamp.className = "paid-stamp";
    paidStamp.textContent = "PAID";
    topLine.append(ticketNumber, paidStamp);

    const name = document.createElement("span");
    name.className = "guest-name";
    name.textContent = guest.name;

    const order = document.createElement("span");
    order.className = "guest-order";
    order.textContent = SIZE_ORDER[guest.size].label + " tea / $" + guest.paid;

    const distance = document.createElement("span");
    distance.className = "guest-distance";
    distance.textContent = guest.stepsToTable === 0
      ? (index === 0 ? "At the table" : "Ready, line blocked")
      : guest.stepsToTable + (guest.stepsToTable === 1 ? " step to table" : " steps to table");

    card.append(topLine, createGuestPortrait(guest.look), name, order, distance);
    return card;
  }

  function describeGuest(guest, index, selectedCandidate) {
    const position = index === 0 ? "first in line" : "waiting behind another guest";
    const distance = guest.stepsToTable === 0 ? "at the table" : guest.stepsToTable + " steps from the table";
    const eligible = selectedCandidate && selectedCandidate.guest === guest
      ? " This guest is the oldest compatible order for the selected size."
      : "";
    return "Ticket " + guest.ticketId + ", " + guest.name + ", " +
      SIZE_ORDER[guest.size].label + " tea, paid $" + guest.paid + ", " +
      position + ", " + distance + "." + eligible;
  }

  function renderLane(laneName, listElement, countElement, selectedCandidate) {
    const lane = game.lanes[laneName];
    const fragment = document.createDocumentFragment();
    lane.forEach((guest, index) => {
      fragment.appendChild(createGuestCard(guest, index, selectedCandidate));
    });
    for (let index = lane.length; index < MAX_ROW_LENGTH; index += 1) {
      const emptySeat = document.createElement("li");
      emptySeat.className = "empty-seat";
      emptySeat.setAttribute("aria-hidden", "true");
      emptySeat.textContent = "Open place";
      fragment.appendChild(emptySeat);
    }
    listElement.replaceChildren(fragment);
    countElement.textContent = lane.length + " / " + MAX_ROW_LENGTH;
  }

  function updateSizeControls(candidate) {
    elements.sizeButtons.forEach((button) => {
      const size = button.dataset.size;
      const isSelected = size === selectedSize;
      const isAvailable = Boolean(getOldestCompatibleWaiting(game.lanes, size));
      button.classList.toggle("is-selected", isSelected);
      button.classList.toggle("is-available", isAvailable);
      button.setAttribute("aria-pressed", String(isSelected));
      button.disabled = game.phase !== "playing";
      if (candidate && candidate.guest.size === size) {
        button.setAttribute("data-eligible-ticket", String(candidate.guest.ticketId));
      } else {
        button.removeAttribute("data-eligible-ticket");
      }
    });
  }

  function updateEligibility(candidate) {
    if (candidate) {
      elements.eligibility.textContent =
        SIZE_ORDER[selectedSize].label + " tea matches ticket " +
        String(candidate.guest.ticketId).padStart(2, "0") + " in " +
        LANE_LABELS[candidate.lane] + ". This is the oldest compatible row leader.";
      elements.serve.setAttribute("aria-label",
        "Serve " + SIZE_ORDER[selectedSize].label + " tea to ticket " + candidate.guest.ticketId);
      elements.serveLabel.textContent = "Serve this size";
      return;
    }

    const frontGuest = getOldestFrontTicket();
    if (frontGuest && frontGuest.stepsToTable > 0) {
      elements.eligibility.textContent =
        "No guest is at the table yet. Take a turn to let both rows advance.";
    } else if (frontGuest) {
      elements.eligibility.textContent =
        "No first-in-line guest wants " + SIZE_ORDER[selectedSize].label +
        " tea. A matching guest behind them cannot be skipped.";
    } else {
      elements.eligibility.textContent = "The rows are empty. New paid guests will arrive next turn.";
    }
    elements.serveLabel.textContent = "Advance the rows";
    elements.serve.setAttribute("aria-label", "Try to serve " + SIZE_ORDER[selectedSize].label + " tea");
  }

  function updateInterface() {
    const candidate = getOldestCompatibleWaiting(game.lanes, selectedSize);
    renderLane("garden", elements.gardenQueue, elements.gardenCount, candidate);
    renderLane("window", elements.windowQueue, elements.windowCount, candidate);
    elements.served.textContent = game.served + " / " + SHIFT_GOAL;
    elements.score.textContent = String(game.score).padStart(4, "0");
    elements.streak.textContent = String(game.streak);
    elements.walked.textContent = game.walkaways + " / " + MAX_WALKAWAYS;
    elements.level.textContent = String(currentLevel()).padStart(2, "0");
    elements.turn.textContent = "TURN " + String(game.turns).padStart(2, "0");
    elements.pause.disabled = game.phase !== "playing";
    elements.serve.disabled = game.phase !== "playing";
    updateSizeControls(candidate);
    updateEligibility(candidate);
  }

  function setSelectedSize(size) {
    if (!SIZE_ORDER[size] || game.phase !== "playing") return;
    selectedSize = size;
    updateInterface();
    const candidate = getOldestCompatibleWaiting(game.lanes, selectedSize);
    if (candidate) {
      setStatus(SIZE_ORDER[size].label + " tea selected. Ticket " +
        candidate.guest.ticketId + " is the oldest compatible row leader.");
    } else {
      setStatus(SIZE_ORDER[size].label + " tea selected. No first-in-line guest is ready for this size.");
    }
  }

  function loseGuest(guest, reason) {
    game.walkaways += 1;
    game.score = Math.max(0, game.score - 12);
    addEvent("Ticket " + String(guest.ticketId).padStart(2, "0") + " left the " +
      LANE_LABELS[guest.lane] + ": " + reason + ".");
    setStatus("A paid guest walked away. " + game.walkaways + " of " + MAX_WALKAWAYS + " walkaways.");
  }

  function advanceAndAgeGuests() {
    LANE_ORDER.forEach((laneName) => {
      const lane = game.lanes[laneName];
      for (let index = lane.length - 1; index >= 0; index -= 1) {
        const guest = lane[index];
        guest.waitTurns += 1;
        guest.stepsToTable = Math.max(0, guest.stepsToTable - 1);
        if (guest.waitTurns >= patienceLimit()) {
          lane.splice(index, 1);
          loseGuest(guest, "the wait was too long");
        }
      }
    });
  }

  function nextArrival() {
    const laneName = LANE_ORDER[nextLaneIndex];
    nextLaneIndex = (nextLaneIndex + 1) % LANE_ORDER.length;
    const size = ARRIVAL_SIZES[arrivalIndex % ARRIVAL_SIZES.length];
    arrivalIndex += 1;
    const lane = game.lanes[laneName];
    const guest = makeGuest(laneName, size, 2);
    if (lane.length >= MAX_ROW_LENGTH) {
      loseGuest(guest, "the row is full");
      return null;
    }
    lane.push(guest);
    addEvent("Ticket " + String(guest.ticketId).padStart(2, "0") + " joined " +
      LANE_LABELS[laneName] + " with a paid " + SIZE_ORDER[size].label.toLowerCase() + " order.");
    return guest;
  }

  function arrivalsThisTurn() {
    return currentLevel() >= 3 && game.turns > 0 && game.turns % 3 === 0 ? 2 : 1;
  }

  function calculateServicePoints(guest) {
    const speedBonus = Math.max(0, patienceLimit() - guest.waitTurns) * 2;
    const oldest = getOldestFrontTicket();
    const priorityBonus = oldest && oldest.ticketId === guest.ticketId ? 5 : 0;
    const streakBonus = Math.min(20, game.streak * 2);
    return SIZE_ORDER[guest.size].points + speedBonus + priorityBonus + streakBonus;
  }

  function showResult(won) {
    game.phase = won ? "won" : "over";
    elements.resultEyebrow.textContent = won ? "SHIFT COMPLETE" : "SHIFT REPORT";
    elements.resultTitle.textContent = won ? "The table is boarded" : "The line got away";
    elements.resultCopy.textContent = won
      ? "You served " + game.served + " guests and scored " + game.score +
        " points, collecting $" + game.paidTotal + " in paid tea orders. The evening service is in fine order."
      : "You served " + game.served + " of " + SHIFT_GOAL + " guests, scored " +
        game.score + " points, collected $" + game.paidTotal + ", and lost " + game.walkaways + " guests.";
    elements.resultOverlay.hidden = false;
    elements.resultRestart.focus();
    updateInterface();
    setStatus(won ? "Shift complete. " + game.score + " points earned." : "Shift ended. " + game.walkaways + " guests walked away.");
  }

  function finishTurn() {
    game.turns += 1;
    advanceAndAgeGuests();
    if (game.walkaways >= MAX_WALKAWAYS) {
      showResult(false);
      return;
    }
    if (game.turns >= MAX_TURNS) {
      showResult(false);
      return;
    }
    const arrivalCount = arrivalsThisTurn();
    for (let index = 0; index < arrivalCount; index += 1) {
      nextArrival();
      if (game.walkaways >= MAX_WALKAWAYS) {
        showResult(false);
        return;
      }
    }
    updateInterface();
  }

  function serveSelectedSize() {
    if (game.phase !== "playing") return;
    const candidate = getOldestCompatibleWaiting(game.lanes, selectedSize);
    if (!candidate) {
      game.streak = 0;
      game.score = Math.max(0, game.score - 2);
      const blocked = LANE_ORDER.some((laneName) => {
        const head = game.lanes[laneName][0];
        return head && head.size !== selectedSize && game.lanes[laneName].length > 1 &&
          game.lanes[laneName].slice(1).some((guest) => guest.size === selectedSize);
      });
      addEvent(blocked
        ? "No " + SIZE_ORDER[selectedSize].label.toLowerCase() +
          " order at either row front. A guest behind the line cannot be skipped."
        : "No ready row leader matches " + SIZE_ORDER[selectedSize].label.toLowerCase() + " tea.");
      setStatus(blocked
        ? "No service. A matching guest is waiting behind an incompatible row leader."
        : "No service. Choose a size that matches a ready row leader, or let the line advance.");
      finishTurn();
      return;
    }

    const lane = game.lanes[candidate.lane];
    const earned = calculateServicePoints(candidate.guest);
    const guest = lane.shift();
    if (guest !== candidate.guest) {
      throw new Error("Queue order changed before the selected guest could be served.");
    }
    game.served += 1;
    game.streak += 1;
    game.paidTotal += guest.paid;
    game.score += earned;
    addEvent("Served ticket " + String(guest.ticketId).padStart(2, "0") +
      " from " + LANE_LABELS[candidate.lane] + ": " +
      SIZE_ORDER[guest.size].label + " tea, +" + earned + " points.");
    setStatus("Ticket " + guest.ticketId + " served in order. " +
      SIZE_ORDER[guest.size].label + " tea earned " + earned + " points.");

    if (game.served >= SHIFT_GOAL) {
      showResult(true);
      return;
    }
    finishTurn();
  }

  function startShift() {
    if (game.phase === "help") {
      game.phase = "playing";
      elements.helpOverlay.hidden = true;
      elements.helpClose.hidden = true;
      elements.pauseOverlay.hidden = true;
      elements.resultOverlay.hidden = true;
      updateInterface();
      elements.serve.focus();
      setStatus("Shift started. Choose a tea size and serve one order.");
      return;
    }
    if (game.phase !== "ready") return;
    game.phase = "playing";
    elements.helpOverlay.hidden = true;
    elements.helpClose.hidden = true;
    updateInterface();
    elements.serve.focus();
    setStatus("Shift started. Choose a tea size and serve one order.");
  }

  function restartShift() {
    game = createNewShift();
    nextTicketId = 1;
    arrivalIndex = 0;
    nextLaneIndex = 0;
    selectedSize = "small";
    prepareOpeningLine();
    elements.eventLog.replaceChildren();
    addEvent("Four paid guests are boarding. The first tickets are ready at the table.");
    elements.helpOverlay.hidden = true;
    elements.helpClose.hidden = true;
    elements.pauseOverlay.hidden = true;
    elements.resultOverlay.hidden = true;
    game.phase = "playing";
    updateInterface();
    elements.serve.focus();
    setStatus("Fresh shift started. Serve the oldest compatible row leader.");
  }

  function togglePause() {
    if (game.phase === "playing") {
      game.phase = "paused";
      elements.pauseOverlay.hidden = false;
      elements.resume.focus();
      setStatus("Shift paused. Guests will not advance.");
      updateInterface();
      return;
    }
    if (game.phase === "paused") {
      game.phase = "playing";
      elements.pauseOverlay.hidden = true;
      elements.serve.focus();
      setStatus("Service resumed.");
      updateInterface();
    }
  }

  function openHelp() {
    if (game.phase === "over" || game.phase === "won") return;
    phaseBeforeHelp = game.phase;
    game.phase = "help";
    elements.pauseOverlay.hidden = true;
    elements.helpOverlay.hidden = false;
    elements.helpClose.hidden = false;
    elements.helpStart.textContent = phaseBeforeHelp === "ready" ? "Start the shift" : "Resume service";
    elements.helpStart.focus();
    updateInterface();
  }

  function closeHelp() {
    if (game.phase !== "help") return;
    game.phase = phaseBeforeHelp;
    elements.helpOverlay.hidden = true;
    elements.helpClose.hidden = true;
    if (game.phase === "playing") elements.serve.focus();
    if (game.phase === "paused") {
      elements.pauseOverlay.hidden = false;
      elements.resume.focus();
    }
    updateInterface();
  }

  function onDocumentKeydown(event) {
    const target = event.target;
    if (target && target.closest && target.closest("input, textarea, select, [contenteditable='true']")) return;
    const key = event.key.toLowerCase();
    if (game.phase === "playing" && key === "1") {
      event.preventDefault();
      setSelectedSize("small");
    } else if (game.phase === "playing" && key === "2") {
      event.preventDefault();
      setSelectedSize("medium");
    } else if (game.phase === "playing" && key === "3") {
      event.preventDefault();
      setSelectedSize("large");
    } else if (key === "enter" && game.phase === "playing" &&
      !(target && target.closest && target.closest("button, a"))) {
      event.preventDefault();
      serveSelectedSize();
    } else if ((key === "p" || key === "escape") && game.phase !== "help") {
      event.preventDefault();
      togglePause();
    } else if (key === "r") {
      event.preventDefault();
      restartShift();
    } else if (key === "h") {
      event.preventDefault();
      openHelp();
    } else if (key === "escape" && game.phase === "help") {
      event.preventDefault();
      closeHelp();
    }
  }

  elements.sizeButtons.forEach((button) => {
    button.addEventListener("click", () => setSelectedSize(button.dataset.size));
  });
  elements.serve.addEventListener("click", serveSelectedSize);
  elements.restart.addEventListener("click", restartShift);
  elements.pause.addEventListener("click", togglePause);
  elements.resume.addEventListener("click", togglePause);
  elements.helpButton.addEventListener("click", openHelp);
  elements.helpStart.addEventListener("click", startShift);
  elements.helpClose.addEventListener("click", closeHelp);
  elements.resultRestart.addEventListener("click", restartShift);
  document.addEventListener("keydown", onDocumentKeydown);

  prepareOpeningLine();
  updateInterface();
  elements.helpStart.focus();
})();
