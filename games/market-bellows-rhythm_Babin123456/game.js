"use strict";
const orders = [
  { name: "Keys", ms: 1650, calls: "adbadbda" },
  { name: "Buckles", ms: 1400, calls: "bad-bddaab" },
  { name: "Bells", ms: 1180, calls: "ab-dbbad-bad" },
  { name: "Lanterns", ms: 1000, calls: "dab-baddb-abdb" },
];
const labels = { a: "Left", d: "Right", b: "Both", "-": "Rest" };
function openOrder(index) {
  return {
    index,
    step: 0,
    hits: new Set(),
    heat: 50,
    points: 0,
    chain: 0,
    verdict: "Start with the highlighted beat.",
  };
}
function press(round, side) {
  const hits = new Set(round.hits);
  hits.add(side);
  return { ...round, hits };
}
function finishBeat(round) {
  const call = orders[round.index].calls[round.step];
  const required = call === "b" ? "ad" : call === "-" ? "" : call;
  const correct =
    required.length === round.hits.size &&
    [...required].every((side) => round.hits.has(side));
  const difference = round.hits.size - required.length;
  let heat = round.heat;
  if (correct) heat += Math.sign(50 - heat) * Math.min(4, Math.abs(50 - heat));
  else heat += difference === 0 ? -8 : difference * 10;
  heat = Math.min(100, Math.max(0, heat));
  const safe = heat >= 35 && heat <= 65;
  const chain = safe && correct ? round.chain + 1 : 0;
  const points = round.points + (chain ? 10 + chain * 2 : 0);
  const verdict = !safe
    ? "Heat outside target"
    : correct
      ? "On beat! Chain " + chain
      : difference > 0
        ? "Too much air"
        : difference < 0
          ? "Short pump"
          : "Wrong side";
  return {
    ...round,
    hits: new Set(),
    step: round.step + 1,
    chain,
    points,
    heat,
    verdict,
  };
}
function complete(round) {
  return round.step === orders[round.index].calls.length;
}
function qualified(round) {
  return (
    complete(round) &&
    round.points >= orders[round.index].calls.length * 8 &&
    round.heat >= 35 &&
    round.heat <= 65
  );
}
const screenUI = (id) => document.getElementById(id);
const overlay = document.querySelector("dialog");
const meter = document.querySelector("progress");
let round = openOrder(0);
let total = 0;
let remaining = 0;
let previous = 0;
let timer = null;
function renderHits() {
  for (const key of ["a", "d"])
    screenUI(key).setAttribute("aria-pressed", String(round.hits.has(key)));
}
function render() {
  const { index, step, heat, points, verdict } = round;
  const { name, calls } = orders[index];
  screenUI("ledger").textContent =
    name + " " + (index + 1) + "/4 · " + (total + points) + " points";
  screenUI("temp").textContent = "Heat " + heat + " / Target 35 to 65";
  screenUI("needle").style.left = heat + "%";
  screenUI("result").textContent = verdict;
  screenUI("cue").textContent = complete(round)
    ? "Order finished"
    : labels[calls[step]] + " · " + (step + 1) + " of " + calls.length;
  const tray = screenUI("row");
  tray.replaceChildren();
  for (const key of calls.slice(step, step + 5)) {
    const card = document.createElement("span");
    card.textContent = labels[key];
    tray.append(card);
  }
  renderHits();
}
function startClock() {
  if (timer !== null) return;
  previous = performance.now();
  timer = requestAnimationFrame(frame);
}
function stopClock() {
  cancelAnimationFrame(timer);
  timer = null;
}
function notice(title, body, button, next) {
  stopClock();
  screenUI("title").textContent = title;
  screenUI("text").textContent = body;
  screenUI("go").textContent = button;
  screenUI("go").onclick = () => {
    overlay.close();
    next();
  };
  overlay.oncancel = (e) => e.preventDefault();
  overlay.showModal();
}
function begin(index) {
  round = openOrder(index);
  remaining = orders[index].ms;
  meter.value = 1;
  render();
  startClock();
}
function reset() {
  total = 0;
  begin(0);
}
function settle() {
  if (!qualified(round)) {
    notice(
      "Reheat the metal",
      "Reach " +
        orders[round.index].calls.length * 8 +
        " points and finish in the green band. You scored " +
        round.points +
        " at heat " +
        round.heat +
        ".",
      "Retry",
      () => begin(round.index),
    );
    return;
  }
  total += round.points;
  if (round.index === orders.length - 1) {
    notice(
      "Shift complete",
      "You forged all four orders for " + total + " points.",
      "New shift",
      reset,
    );
  } else {
    notice(
      "Order ready",
      "Earned " +
        round.points +
        " points. The next commission runs at " +
        orders[round.index + 1].ms +
        " ms per beat.",
      "Next order",
      () => begin(round.index + 1),
    );
  }
}
function frame(now) {
  if (overlay.open) return;
  remaining -= Math.max(0, now - previous);
  previous = now;
  while (remaining <= 0) {
    round = finishBeat(round);
    render();
    if (complete(round)) {
      settle();
      return;
    }
    remaining += orders[round.index].ms;
  }
  meter.value = remaining / orders[round.index].ms;
  timer = requestAnimationFrame(frame);
}
function pump(key) {
  if (overlay.open || complete(round)) return;
  round = press(round, key);
  renderHits();
}
function pause() {
  if (overlay.open) return;
  notice(
    "Paused",
    "Your current beat and pump selections are saved.",
    "Resume",
    startClock,
  );
}
function help() {
  notice(
    "How to play",
    "Match the highlighted call before the bar empties. Tap Left (A), Right (D), or both in either order on a Both beat. Do nothing on Rest. Each pump counts once per beat.\n\nExcess air raises heat. Missed calls cool the forge. Accurate beats restore heat toward 50. Keep heat between 35 and 65 to score. Finish in range and average 8 points per beat to advance.\n\nP pauses, H opens instructions and R resets all orders.",
    "Play",
    startClock,
  );
}
for (const key of ["a", "d"]) screenUI(key).onclick = () => pump(key);
screenUI("help").onclick = help;
screenUI("pause").onclick = pause;
screenUI("restart").onclick = reset;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
document.addEventListener("keydown", (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (overlay.open) {
    if (key === "p" && screenUI("go").textContent === "Resume")
      screenUI("go").click();
    return;
  }
  const action = {
    a: () => pump("a"),
    d: () => pump("d"),
    h: help,
    p: pause,
    r: reset,
  };
  if (Object.hasOwn(action, key)) {
    e.preventDefault();
    action[key]();
  }
});
remaining = orders[0].ms;
meter.value = 1;
render();
help();
