"use strict";
const names = ["Salt", "Dawn", "Quay", "Reef", "Pier"];
const colors = ["#d76b51", "#2f9291", "#7b638d", "#ce8345", "#5580af"];
function schedule(level, random = Math.random) {
  const cues = [];
  while (cues.length < 3 + level) {
    let next = Math.floor(random() * names.length);
    if (next === cues.at(-1)) next = (next + 1) % names.length;
    cues.push(next);
  }
  return { level, cues, entered: [], strikes: 0, replays: 0, status: "" };
}
function answer(game, id) {
  const position = game.entered.length;
  if (position >= game.cues.length || game.strikes >= 3) return game;
  if (id !== game.cues[position]) {
    const valid = game.cues.includes(id);
    const status = valid
      ? "Out of sequence. Try this position again."
      : "That tower was not in the watch.";
    return { ...game, strikes: game.strikes + 1, status };
  }
  return {
    ...game,
    entered: [...game.entered, id],
    status: "Signal confirmed.",
  };
}
function wage(game) {
  return game.entered.length === game.cues.length
    ? Math.max(
        20,
        game.cues.length * 30 - 15 * game.strikes - 20 * game.replays,
      )
    : 0;
}
const screenUI = (id) => document.getElementById(id);
const panel = document.querySelector("dialog");
const lights = screenUI("stations");
let game = schedule(0),
  gold = 0;
let phase = "labels",
  cursor = 0,
  remaining = 0,
  started = 0,
  alarm = null;
function tower(index) {
  const color = colors[index];
  const floor = 130 + [12, 2, 19, 0, 15][index];
  return (
    '<svg viewBox="0 0 100 ' +
    floor +
    '" aria-hidden="true">' +
    '<path d="M25 124L35 51H65L75 124Z" fill="#ffecd1"/>' +
    '<path d="M32 70H68L70 84H30ZM28 99H72L74 114H26Z" fill="' +
    color +
    '"/>' +
    '<path d="M44 124V109Q50 103 56 109V124Z" fill="#2a2940"/>' +
    '<rect x="26" y="45" width="48" height="8" rx="2" fill="#28293f"/>' +
    '<rect class="lens" x="35" y="23" width="30" height="22" stroke="#28293f" stroke-width="4"/>' +
    '<path d="M27 22L50 6L73 22Z" fill="' +
    color +
    '"/>' +
    '<path class="ray" d="M50 34L-16 14V51ZM50 34L116 14V51Z" fill="#ffed8b"/>' +
    '<path d="M13 125H87" stroke="#192540" stroke-width="6"/></svg>'
  );
}
function createStations() {
  names.forEach((name, i) => {
    const button = document.createElement("button");
    button.innerHTML = tower(i) + "<span>" + (i + 1) + " " + name + "</span>";
    button.setAttribute("aria-label", i + 1 + " " + name);
    button.onclick = () => input(i);
    lights.append(button);
  });
}
function paint() {
  const listening = phase === "recall";
  lights.classList.toggle("dark", phase !== "labels");
  Array.from(lights.children).forEach((lamp, id) => {
    lamp.disabled = !listening;
    lamp.classList.toggle(
      "glow",
      phase === "flash" && game.cues[cursor] === id,
    );
  });
  screenUI("replay").disabled = !listening;
  document.querySelector("output").textContent =
    "Watch " +
    (game.level + 1) +
    "/6 · Errors " +
    game.strikes +
    "/3 · " +
    gold +
    " gold";
  const tape = screenUI("tape");
  tape.replaceChildren();
  game.cues.forEach((_, i) => {
    const cell = document.createElement("span");
    cell.textContent = i < game.entered.length ? game.entered[i] + 1 : "-";
    tape.append(cell);
  });
  let caption = "Memorize towers 1 to 5 from left to right.";
  if (phase === "flash")
    caption = "Flash " + (cursor + 1) + " of " + game.cues.length;
  if (phase === "gap") caption = "Watch the lamps.";
  if (listening) caption = game.status || "Repeat the sequence from memory.";
  screenUI("caption").textContent = caption;
}
function arm() {
  if (phase === "recall" || panel.open) return;
  started = performance.now();
  alarm = setTimeout(advance, remaining);
}
function advance() {
  alarm = null;
  if (phase === "flash") {
    phase = "gap";
    remaining = 310;
  } else {
    if (phase === "gap") cursor++;
    phase = cursor === game.cues.length ? "recall" : "flash";
    remaining = 780 - game.level * 60;
  }
  paint();
  arm();
}
function playback() {
  clearTimeout(alarm);
  cursor = 0;
  phase = "labels";
  remaining = 2100;
  paint();
  arm();
}
function modal(title, copy, label, done) {
  if (alarm !== null) {
    clearTimeout(alarm);
    remaining = Math.max(0, remaining - (performance.now() - started));
    alarm = null;
  }
  panel.querySelector("h2").textContent = title;
  panel.querySelector("p").textContent = copy;
  screenUI("launch").textContent = label;
  screenUI("launch").onclick = () => {
    panel.close();
    done();
  };
  panel.oncancel = (e) => e.preventDefault();
  panel.showModal();
}
function begin(n) {
  game = schedule(n);
  playback();
}
function reset() {
  gold = 0;
  begin(0);
}
function input(index) {
  if (phase !== "recall" || panel.open) return;
  game = answer(game, index);
  paint();
  if (game.strikes === 3) {
    modal(
      "Watch missed",
      game.status + " Replay this schedule with a fresh error allowance.",
      "Retry",
      () => {
        game = {
          ...game,
          entered: [],
          strikes: 0,
          replays: game.replays + 1,
          status: "",
        };
        playback();
      },
    );
  } else if (wage(game)) {
    gold += wage(game);
    if (game.level === 5)
      modal(
        "Dawn at the market",
        "Six watches completed for " + gold + " gold.",
        "New night",
        reset,
      );
    else
      modal(
        "Watch complete",
        "Earned " + wage(game) + " gold. Next watch adds a signal.",
        "Next watch",
        () => begin(game.level + 1),
      );
  }
}
function pause() {
  if (!panel.open)
    modal(
      "Watch paused",
      "Your place in the schedule is saved.",
      "Resume",
      arm,
    );
}
function help() {
  modal(
    "How to play",
    "Tower labels fade before the first flash. Remember the flashing towers in order, then tap them or press 1 to 5 from left to right.\n\nA wrong guess leaves the next slot open. Three mistakes restart the watch. S replays the same schedule and clears your answers. Each flash earns 30 gold, minus 15 per error and 20 per replay, with a minimum of 20 per watch.\n\nP pauses and R restarts the night.",
    "Continue",
    arm,
  );
}
screenUI("replay").onclick = () => {
  game = { ...game, replays: game.replays + 1, entered: [], status: "" };
  playback();
};
screenUI("pause").onclick = pause;
screenUI("reset").onclick = reset;
screenUI("help").onclick = help;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
document.addEventListener("keydown", (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (panel.open) {
    if (key === "p" && screenUI("launch").textContent === "Resume")
      screenUI("launch").click();
    return;
  }
  if (/^[1-5]$/.test(key)) input(Number(key) - 1);
  const keys = { h: "help", p: "pause", s: "replay", r: "reset" };
  if (Object.hasOwn(keys, key)) {
    e.preventDefault();
    screenUI(keys[key]).click();
  }
});
createStations();
remaining = 2100;
paint();
help();
