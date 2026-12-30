"use strict";

(() => {
  const POSITION_COUNT = 12;
  const FINAL_ROUND = 8;
  const STARTING_LIVES = 3;
  const MEMORY_ON_MS = 620;
  const MEMORY_GAP_MS = 270;
  const FIRST_FLASH_DELAY_MS = 450;
  const BETWEEN_ROUNDS_MS = 950;
  const MISTAKE_REVEAL_MS = 1150;
  const CORRECT_FLASH_MS = 190;
  const POSITION_NAMES = [
    "12", "1", "2", "3", "4", "5",
    "6", "7", "8", "9", "10", "11"
  ];
  const KEY_TO_POSITION = {
    "1": 1, "2": 2, "3": 3, "4": 4, "5": 5,
    "6": 6, "7": 7, "8": 8, "9": 9, "0": 10,
    q: 11, w: 0
  };
  const ACTIVE_PHASES = ["memorize", "recall", "confirming", "mistake", "between"];
  const elements = {
    round: document.getElementById("round-value"),
    patternDetail: document.getElementById("pattern-detail"),
    score: document.getElementById("score-value"),
    streak: document.getElementById("streak-value"),
    lives: document.getElementById("lives-value"),
    orientation: document.getElementById("orientation-label"),
    orientationText: document.querySelector("#orientation-label span"),
    stage: document.getElementById("clock-stage"),
    clockArt: document.getElementById("clock-art"),
    clockTicks: document.getElementById("clock-ticks"),
    memoryHand: document.getElementById("memory-hand"),
    feedbackHand: document.getElementById("feedback-hand"),
    tickButtons: Array.from(document.querySelectorAll(".tick-button")),
    phaseLabel: document.getElementById("phase-label"),
    feedback: document.getElementById("feedback-line"),
    begin: document.getElementById("begin-button"),
    stepCounter: document.getElementById("step-counter"),
    roundClock: document.getElementById("round-clock"),
    eventLog: document.getElementById("event-log"),
    status: document.getElementById("game-status"),
    helpButton: document.getElementById("help-button"),
    helpOverlay: document.getElementById("help-overlay"),
    helpClose: document.getElementById("help-close"),
    helpStart: document.getElementById("help-start"),
    restart: document.getElementById("restart-button"),
    pause: document.getElementById("pause-button"),
    pauseOverlay: document.getElementById("pause-overlay"),
    resume: document.getElementById("resume-button"),
    resultOverlay: document.getElementById("result-overlay"),
    resultEyebrow: document.getElementById("result-eyebrow"),
    resultTitle: document.getElementById("result-title"),
    resultCopy: document.getElementById("result-copy"),
    resultRestart: document.getElementById("result-restart")
  };

  let game = createSession();
  let phaseBeforeOverlay = "ready";
  let timerHandle = null;
  let timerDueAt = 0;
  let timerRemaining = 0;
  let timerContinuation = null;
  let focusBeforeHelp = null;

  function createSession() {
    return {
      phase: "ready",
      round: 1,
      roundsCleared: 0,
      sequence: [],
      memoryIndex: 0,
      inputIndex: 0,
      highlightedPosition: null,
      feedbackPosition: null,
      lastChoice: null,
      feedbackKind: "",
      cursorPosition: 0,
      score: 0,
      streak: 0,
      bestStreak: 0,
      lives: STARTING_LIVES,
      roundStartedAt: 0,
      mistakesThisRound: 0
    };
  }

  function patternLength(round) {
    return Math.min(8, 2 + Math.floor((round - 1) / 2));
  }

  function clockName(position) {
    return POSITION_NAMES[position] + " o'clock";
  }

  function mirrorPosition(position) {
    return (POSITION_COUNT - position) % POSITION_COUNT;
  }

  function circularDistance(first, second) {
    const directDistance = Math.abs(first - second);
    return Math.min(directDistance, POSITION_COUNT - directDistance);
  }

  function createSequence(length) {
    const sequence = [];
    while (sequence.length < length) {
      const next = Math.floor(Math.random() * POSITION_COUNT);
      if (sequence.length === 0 || sequence[sequence.length - 1] !== next) {
        sequence.push(next);
      }
    }
    return sequence;
  }

  function appendLog(message) {
    const line = document.createElement("li");
    line.textContent = message;
    elements.eventLog.prepend(line);
    while (elements.eventLog.children.length > 4) {
      elements.eventLog.lastElementChild.remove();
    }
  }

  function setStatus(message) {
    elements.status.textContent = message;
  }

  function setFeedback(message, kind) {
    elements.feedback.textContent = message;
    elements.feedback.classList.remove("is-exact", "is-near", "is-miss");
    if (kind) elements.feedback.classList.add("is-" + kind);
  }

  function createSvgTick(index) {
    const angle = (index * 30 - 90) * Math.PI / 180;
    const outerRadius = 168;
    const innerRadius = index % 3 === 0 ? 151 : 158;
    const startX = 200 + Math.cos(angle) * innerRadius;
    const startY = 200 + Math.sin(angle) * innerRadius;
    const endX = 200 + Math.cos(angle) * outerRadius;
    const endY = 200 + Math.sin(angle) * outerRadius;
    const tick = document.createElementNS("http://www.w3.org/2000/svg", "line");
    tick.setAttribute("x1", startX.toFixed(2));
    tick.setAttribute("y1", startY.toFixed(2));
    tick.setAttribute("x2", endX.toFixed(2));
    tick.setAttribute("y2", endY.toFixed(2));
    tick.setAttribute("stroke-width", index % 3 === 0 ? "3" : "1.5");
    if (index % 3 === 0) tick.classList.add("major-tick");
    elements.clockTicks.appendChild(tick);
  }

  function setHand(handElement, position) {
    if (position === null || position === undefined) {
      handElement.classList.remove("is-visible");
      handElement.removeAttribute("data-position");
      handElement.removeAttribute("transform");
      return;
    }
    handElement.setAttribute("transform", "rotate(" + (position * 30) + " 200 200)");
    handElement.dataset.position = String(position);
    handElement.classList.add("is-visible");
  }

  function clearScheduledAction() {
    if (timerHandle !== null) {
      window.clearTimeout(timerHandle);
      timerHandle = null;
    }
    timerDueAt = 0;
    timerRemaining = 0;
    timerContinuation = null;
  }

  function scheduleAction(delay, continuation) {
    clearScheduledAction();
    timerRemaining = delay;
    timerContinuation = continuation;
    timerDueAt = Date.now() + delay;
    timerHandle = window.setTimeout(() => {
      timerHandle = null;
      timerDueAt = 0;
      timerRemaining = 0;
      const nextAction = timerContinuation;
      timerContinuation = null;
      if (nextAction) nextAction();
    }, delay);
  }

  function suspendScheduledAction() {
    if (timerHandle === null) return;
    window.clearTimeout(timerHandle);
    timerHandle = null;
    timerRemaining = Math.max(0, timerDueAt - Date.now());
    timerDueAt = 0;
  }

  function resumeScheduledAction() {
    if (!timerContinuation) return;
    const nextAction = timerContinuation;
    scheduleAction(timerRemaining, nextAction);
  }

  function setPhaseLabel() {
    const length = game.sequence.length || patternLength(game.round);
    if (game.phase === "ready") {
      elements.phaseLabel.textContent = "Ready when you are. Start a calibration round.";
      elements.stepCounter.textContent = "WAITING FOR START";
    } else if (game.phase === "memorize") {
      elements.phaseLabel.textContent = "Memorize the glowing hand positions in order.";
      elements.stepCounter.textContent =
        "PATTERN " + Math.min(game.memoryIndex + 1, length) +
        " / " + length;
    } else if (game.phase === "recall") {
      elements.phaseLabel.textContent = "Now replay the pattern on the mirrored dial.";
      elements.stepCounter.textContent =
        "RECALL " + Math.min(game.inputIndex + 1, length) + " / " + length;
    } else if (game.phase === "confirming") {
      elements.phaseLabel.textContent = "Pattern complete. Locking in your recall.";
      elements.stepCounter.textContent = "PATTERN COMPLETE";
    } else if (game.phase === "mistake") {
      elements.phaseLabel.textContent = "Pattern interrupted. Study the reveal, then try again.";
      elements.stepCounter.textContent = "PATTERN REVEAL";
    } else if (game.phase === "between") {
      elements.phaseLabel.textContent = "Pattern calibrated. Prepare for the next round.";
      elements.stepCounter.textContent = "ROUND CLEARED";
    } else if (game.phase === "help") {
      elements.phaseLabel.textContent = "Calibration briefing is open.";
      elements.stepCounter.textContent = "BRIEFING";
    } else if (game.phase === "paused") {
      elements.phaseLabel.textContent = "Calibration paused.";
      elements.stepCounter.textContent = "CLOCK STOPPED";
    } else {
      elements.phaseLabel.textContent = "Session complete.";
      elements.stepCounter.textContent = "SESSION ENDED";
    }
  }

  function updateTickButtons() {
    elements.tickButtons.forEach((button) => {
      const position = Number(button.dataset.position);
      button.disabled = game.phase !== "recall";
      button.classList.toggle(
        "is-flashing",
        game.phase === "memorize" && game.highlightedPosition === position
      );
      button.classList.toggle("is-cursor", game.phase === "recall" && game.cursorPosition === position);
      button.classList.toggle(
        "is-exact",
        game.lastChoice === position && game.feedbackKind === "exact"
      );
      button.classList.toggle(
        "is-near",
        game.lastChoice === position && game.feedbackKind === "near"
      );
      button.classList.toggle(
        "is-miss",
        game.lastChoice === position && game.feedbackKind === "miss"
      );
    });
  }

  function updateInterface() {
    const length = patternLength(game.round);
    const visiblePhase = game.phase === "paused" || game.phase === "help"
      ? phaseBeforeOverlay
      : game.phase;
    const inverted = visiblePhase === "recall" ||
      visiblePhase === "confirming" || visiblePhase === "mistake";
    elements.round.textContent =
      String(Math.min(game.round, FINAL_ROUND)).padStart(2, "0") + " / " + FINAL_ROUND;
    elements.patternDetail.textContent =
      length + (length === 1 ? " position to remember" : " positions to remember");
    elements.score.textContent = String(game.score).padStart(5, "0");
    elements.streak.textContent = String(game.streak);
    elements.lives.textContent = game.lives + " / " + STARTING_LIVES;
    elements.roundClock.textContent = "ROUND " + String(Math.min(game.round, FINAL_ROUND)).padStart(2, "0");
    elements.stage.dataset.phase = game.phase;
    elements.clockArt.classList.toggle("is-inverted", inverted);
    elements.orientation.classList.toggle("is-inverted", inverted);
    elements.orientationText.textContent = inverted
      ? "ORIENTATION: MIRRORED"
      : "ORIENTATION: NORMAL";
    elements.begin.hidden = game.phase !== "ready";
    elements.pause.disabled = !ACTIVE_PHASES.includes(game.phase);
    elements.helpClose.hidden = phaseBeforeOverlay === "ready";
    setHand(elements.memoryHand, game.phase === "memorize" ? game.highlightedPosition : null);
    setHand(
      elements.feedbackHand,
      (game.phase === "mistake" || game.feedbackPosition !== null)
        ? game.feedbackPosition
        : null
    );
    updateTickButtons();
    setPhaseLabel();
  }

  function focusCurrentControl() {
    if (game.phase === "recall") {
      const cursorButton = elements.tickButtons.find(
        (button) => Number(button.dataset.position) === game.cursorPosition
      );
      if (cursorButton) cursorButton.focus();
      return;
    }
    elements.phaseLabel.focus();
  }

  function beginRound() {
    if (game.phase !== "ready" && game.phase !== "between") return;
    game.sequence = createSequence(patternLength(game.round));
    game.memoryIndex = 0;
    game.inputIndex = 0;
    game.highlightedPosition = null;
    game.feedbackPosition = null;
    game.lastChoice = null;
    game.feedbackKind = "";
    game.mistakesThisRound = 0;
    game.roundStartedAt = Date.now();
    startMemoryPlayback();
  }

  function startMemoryPlayback() {
    game.phase = "memorize";
    game.memoryIndex = 0;
    game.inputIndex = 0;
    game.highlightedPosition = null;
    game.feedbackPosition = null;
    game.lastChoice = null;
    game.feedbackKind = "";
    setFeedback("Watch each light. The face will reverse after the final tick.", "");
    updateInterface();
    setStatus("Round " + game.round + ". Memorize " + game.sequence.length + " clock positions.");
    scheduleAction(FIRST_FLASH_DELAY_MS, showNextMemoryStep);
  }

  function showNextMemoryStep() {
    if (game.phase !== "memorize") return;
    if (game.memoryIndex >= game.sequence.length) {
      game.highlightedPosition = null;
      game.phase = "recall";
      game.cursorPosition = 0;
      setFeedback("Orientation reversed. Enter the mirrored positions in sequence.", "");
      updateInterface();
      setStatus("The clock face is mirrored. Replay the sequence at reflected tick positions.");
      focusCurrentControl();
      return;
    }

    game.highlightedPosition = game.sequence[game.memoryIndex];
    updateInterface();
    scheduleAction(MEMORY_ON_MS, () => {
      game.highlightedPosition = null;
      updateInterface();
      scheduleAction(MEMORY_GAP_MS, () => {
        game.memoryIndex += 1;
        showNextMemoryStep();
      });
    });
  }

  function completeRound() {
    const elapsedSeconds = Math.floor((Date.now() - game.roundStartedAt) / 1000);
    const speedBonus = Math.max(0, 30 - elapsedSeconds * 2);
    const patternPoints = game.sequence.length * 50;
    const roundPoints = game.round * 25;
    const streakPoints = game.streak * 15;
    const earned = patternPoints + roundPoints + streakPoints + speedBonus;
    game.score += earned;
    game.streak += 1;
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    game.roundsCleared += 1;
    appendLog(
      "Round " + game.round + " exact. +" + earned + " points, including " +
      speedBonus + " speed points."
    );
    setFeedback(
      "Exact pattern. +" + earned + " points (" + patternPoints + " pattern, " +
      roundPoints + " round, " + streakPoints + " streak, " + speedBonus + " speed).",
      "exact"
    );

    if (game.roundsCleared >= FINAL_ROUND) {
      showResult(true);
      return;
    }

    game.round += 1;
    game.phase = "between";
    game.feedbackPosition = null;
    updateInterface();
    setStatus("Round cleared. " + earned + " points earned. Round " + game.round + " is next.");
    scheduleAction(BETWEEN_ROUNDS_MS, beginRound);
  }

  function reportChoice(position) {
    const expectedSource = game.sequence[game.inputIndex];
    const expectedMirror = mirrorPosition(expectedSource);
    const distance = circularDistance(position, expectedMirror);
    game.lastChoice = position;
    game.feedbackPosition = expectedSource;

    if (distance === 0) {
      game.feedbackKind = "exact";
      game.inputIndex += 1;
      setFeedback("Exact match: " + clockName(position) + ".", "exact");
      setStatus("Exact reflected position. " + game.inputIndex + " of " + game.sequence.length + " recalled.");
      updateInterface();
      if (game.inputIndex >= game.sequence.length) {
        game.phase = "confirming";
        updateInterface();
        scheduleAction(CORRECT_FLASH_MS, completeRound);
      } else {
        scheduleAction(CORRECT_FLASH_MS, () => {
          game.feedbackPosition = null;
          updateInterface();
        });
      }
      return;
    }

    game.lives -= 1;
    game.streak = 0;
    game.mistakesThisRound += 1;
    game.feedbackKind = distance === 1 ? "near" : "miss";
    if (distance === 1) {
      setFeedback(
        "One tick away. " + clockName(position) + " is adjacent to the exact reflected tick.",
        "near"
      );
      appendLog("One tick away at " + clockName(position) + ". One calibration error.");
    } else {
      setFeedback(
        "Miss. You chose " + clockName(position) + "; the reflected target was " +
        clockName(expectedMirror) + ".",
        "miss"
      );
      appendLog("Miss at " + clockName(position) + ". The reflected target was " + clockName(expectedMirror) + ".");
    }
    game.phase = "mistake";
    updateInterface();
    setStatus(
      (distance === 1 ? "One tick away, but not exact. " : "Incorrect reflected position. ") +
      game.lives + " calibration lives remain."
    );
    scheduleAction(MISTAKE_REVEAL_MS, () => {
      game.feedbackPosition = null;
      if (game.lives <= 0) {
        showResult(false);
        return;
      }
      appendLog("Pattern replayed. Watch again, then retry the same round.");
      startMemoryPlayback();
    });
  }

  function submitPosition(position) {
    if (game.phase !== "recall" || game.inputIndex >= game.sequence.length) return;
    if (!Number.isInteger(position) || position < 0 || position >= POSITION_COUNT) return;
    game.cursorPosition = position;
    reportChoice(position);
  }

  function moveCursor(offset) {
    game.cursorPosition = (game.cursorPosition + offset + POSITION_COUNT) % POSITION_COUNT;
    updateTickButtons();
    const nextButton = elements.tickButtons.find(
      (button) => Number(button.dataset.position) === game.cursorPosition
    );
    if (nextButton) nextButton.focus();
  }

  function trapDialogFocus(event) {
    const activeDialog = game.phase === "help"
      ? elements.helpOverlay
      : game.phase === "paused"
        ? elements.pauseOverlay
        : elements.resultOverlay;
    const focusable = Array.from(
      activeDialog.querySelectorAll("button:not(:disabled):not([hidden])")
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function showResult(won) {
    clearScheduledAction();
    game.phase = won ? "won" : "over";
    game.feedbackPosition = null;
    elements.resultEyebrow.textContent = won ? "CALIBRATION COMPLETE" : "SESSION REPORT";
    elements.resultTitle.textContent = won ? "The pattern is yours" : "The dial slipped away";
    elements.resultCopy.textContent = won
      ? "You cleared all " + FINAL_ROUND + " rounds with " + game.score +
        " points and a best streak of " + game.bestStreak + "."
      : "You reached round " + game.round + ", cleared " + game.roundsCleared +
        " patterns, and scored " + game.score + " points.";
    elements.resultOverlay.hidden = false;
    updateInterface();
    elements.resultRestart.focus();
    setStatus(won
      ? "Calibration complete. Final score " + game.score + "."
      : "Calibration ended. Final score " + game.score + ".");
  }

  function startSession() {
    if (game.phase !== "ready" &&
      !(game.phase === "help" && phaseBeforeOverlay === "ready")) return;
    game.phase = "ready";
    elements.helpOverlay.hidden = true;
    elements.helpClose.hidden = true;
    elements.pauseOverlay.hidden = true;
    elements.resultOverlay.hidden = true;
    beginRound();
    focusCurrentControl();
  }

  function restartSession() {
    clearScheduledAction();
    game = createSession();
    elements.eventLog.replaceChildren();
    appendLog("Dial is aligned. A new calibration sequence is ready.");
    elements.helpOverlay.hidden = true;
    elements.helpClose.hidden = true;
    elements.pauseOverlay.hidden = true;
    elements.resultOverlay.hidden = true;
    beginRound();
    focusCurrentControl();
  }

  function togglePause() {
    if (ACTIVE_PHASES.includes(game.phase)) {
      phaseBeforeOverlay = game.phase;
      suspendScheduledAction();
      game.phase = "paused";
      elements.pauseOverlay.hidden = false;
      updateInterface();
      elements.resume.focus();
      setStatus("Calibration paused. The pattern timer is held.");
      return;
    }
    if (game.phase === "paused") {
      game.phase = phaseBeforeOverlay;
      elements.pauseOverlay.hidden = true;
      updateInterface();
      resumeScheduledAction();
      focusCurrentControl();
      setStatus("Calibration resumed.");
    }
  }

  function openHelp() {
    if (game.phase === "won" || game.phase === "over" || game.phase === "help") return;
    phaseBeforeOverlay = game.phase;
    focusBeforeHelp = document.activeElement;
    suspendScheduledAction();
    game.phase = "help";
    elements.pauseOverlay.hidden = true;
    elements.helpOverlay.hidden = false;
    elements.helpClose.hidden = phaseBeforeOverlay === "ready";
    elements.helpStart.textContent = phaseBeforeOverlay === "ready"
      ? "Begin calibration"
      : "Resume calibration";
    updateInterface();
    elements.helpStart.focus();
  }

  function closeHelp() {
    if (game.phase !== "help") return;
    game.phase = phaseBeforeOverlay;
    elements.helpOverlay.hidden = true;
    elements.helpClose.hidden = true;
    updateInterface();
    resumeScheduledAction();
    if (focusBeforeHelp && typeof focusBeforeHelp.focus === "function") {
      focusBeforeHelp.focus();
    } else {
      focusCurrentControl();
    }
    setStatus(game.phase === "ready" ? "Briefing closed. Start when ready." : "Briefing closed. Calibration resumed.");
  }

  function handleGlobalKeydown(event) {
    const target = event.target;
    if (target && target.closest &&
      target.closest("input, textarea, select, [contenteditable='true']")) return;
    const key = event.key.toLowerCase();

    if (game.phase === "help" || game.phase === "paused" ||
      game.phase === "over" || game.phase === "won") {
      if (key === "tab") trapDialogFocus(event);
      if (key === "escape" && game.phase === "help") {
        event.preventDefault();
        closeHelp();
      } else if ((key === "p" || key === "escape") && game.phase === "paused") {
        event.preventDefault();
        togglePause();
      } else if (key === "r") {
        event.preventDefault();
        restartSession();
      }
      return;
    }

    if (key === "r") {
      event.preventDefault();
      restartSession();
      return;
    }
    if (key === "h") {
      event.preventDefault();
      openHelp();
      return;
    }
    if ((key === "p" || key === "escape") && ACTIVE_PHASES.includes(game.phase)) {
      event.preventDefault();
      togglePause();
      return;
    }
    if (game.phase !== "recall") return;

    if (Object.prototype.hasOwnProperty.call(KEY_TO_POSITION, key)) {
      event.preventDefault();
      submitPosition(KEY_TO_POSITION[key]);
      return;
    }
    if (key === "arrowleft") {
      event.preventDefault();
      moveCursor(-1);
    } else if (key === "arrowright") {
      event.preventDefault();
      moveCursor(1);
    } else if (key === "arrowup") {
      event.preventDefault();
      moveCursor(-3);
    } else if (key === "arrowdown") {
      event.preventDefault();
      moveCursor(3);
    } else if ((key === "enter" || key === " ") &&
      !(target && target.closest && target.closest(".tick-button"))) {
      event.preventDefault();
      submitPosition(game.cursorPosition);
    }
  }

  elements.tickButtons.forEach((button) => {
    button.addEventListener("click", () => {
      submitPosition(Number(button.dataset.position));
    });
  });
  elements.begin.addEventListener("click", startSession);
  elements.restart.addEventListener("click", restartSession);
  elements.pause.addEventListener("click", togglePause);
  elements.resume.addEventListener("click", togglePause);
  elements.helpButton.addEventListener("click", openHelp);
  elements.helpStart.addEventListener("click", () => {
    if (phaseBeforeOverlay === "ready") {
      startSession();
    } else {
      closeHelp();
    }
  });
  elements.helpClose.addEventListener("click", closeHelp);
  elements.resultRestart.addEventListener("click", restartSession);
  document.addEventListener("keydown", handleGlobalKeydown);

  for (let position = 0; position < POSITION_COUNT; position += 1) {
    createSvgTick(position);
  }
  updateInterface();
  elements.helpStart.focus();
})();
