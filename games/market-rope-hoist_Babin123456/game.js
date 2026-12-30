"use strict";
const shipments = [
  { cargo: ["Limes", "Dates"], deck: [5, 5], mass: [1, 1] },
  { cargo: ["Silk", "Tea"], deck: [4, 6], mass: [1, 2] },
  { cargo: ["Cocoa", "Salt"], deck: [7, 5], mass: [3, 2] },
  { cargo: ["Rice", "Olives"], deck: [5, 8], mass: [2, 3] },
  { cargo: ["Iron", "Glass"], deck: [8, 7], mass: [4, 1] },
];
function rig(job) {
  return {
    job,
    length: [0, 0],
    swing: [0, 0],
    turns: 0,
    landed: false,
    message:
      "Lower the crates to the dashed marks. Stay within three notches of balance.",
  };
}
function swingAfterWait(value) {
  return Math.trunc(-value / 2) || 0;
}
function move(state, key) {
  if (state.landed) return state;
  const { job, length, swing, turns } = state;
  const reject = (message) => ({ ...state, message });
  if (key === "w") {
    return {
      ...state,
      swing: swing.map(swingAfterWait),
      turns: turns + 1,
      message: "Brakes held. Sway damped on both lines.",
    };
  }
  if (key === "l") {
    if (length.some((v, i) => v !== job.deck[i]))
      return reject("Both loads must reach the marks before landing.");
    if (swing.some((v) => Math.abs(v) > 1))
      return reject("Too much swing. Wait until each sway is 1 or less.");
    return { ...state, landed: true, message: "Cargo secured." };
  }
  const drop = { a: [1, 0], s: [1, 1], d: [0, 1] }[key];
  if (!drop) return state;
  const next = length.map((v, i) => v + drop[i]);
  if (next.some((v, i) => v > job.deck[i]))
    return reject("Deck stop engaged. Lower only the other crate.");
  if (Math.abs(next[0] - next[1]) > 3)
    return reject("Beam tilting. Lower the higher crate first.");
  const torque = drop[0] * job.mass[0] - drop[1] * job.mass[1];
  const sway = swing.map((v, i) => {
    const kick = drop[i] * (job.mass[i] + 1) + Math.abs(torque);
    const amplitude = Math.min(10, Math.ceil(Math.abs(v) * 0.65) + kick);
    if (!amplitude) return 0;
    return (v === 0 ? (i === 0 ? 1 : -1) : -Math.sign(v)) * amplitude;
  });
  return {
    ...state,
    length: next,
    swing: sway,
    turns: turns + 1,
    message: next.every((v, i) => v === job.deck[i])
      ? "At the marks. Settle both crates, then land."
      : "Load shifted. Watch the two sway readings.",
  };
}
function reward(state) {
  const extra = state.turns - Math.max(...state.job.deck);
  return (
    100 +
    Math.max(0, 60 - extra * 8) -
    state.swing.reduce((total, v) => total + Math.abs(v) * 3, 0)
  );
}
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const byId = (id) => document.getElementById(id);
const panel = document.querySelector("dialog");
let run = 0,
  credits = 0,
  state = rig(shipments[0]);
function box(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
function line(x, y, u, v, width, color) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(u, v);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function wheel(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function label(text, x, y, color) {
  ctx.fillStyle = color;
  ctx.font = "bold 18px monospace";
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
}
function harbor() {
  const sky = ctx.createLinearGradient(0, 0, 0, 390);
  sky.addColorStop(0, "#6ecac6");
  sky.addColorStop(1, "#fff0b7");
  box(0, 0, 640, 390, sky);
  wheel(320, 146, 49, "#ffedac");
  for (let i = 0; i < 13; i++) {
    const x = i * 52,
      y = 255 + ((i * 19) % 55);
    box(x, y, 50, 110, "#68a7a0");
    line(x, y, x + 25, y - 20, 8, "#548c85");
    line(x + 25, y - 20, x + 50, y, 8, "#548c85");
    for (let j = 0; j < 3; j++) box(x + 6 + 14 * j, y + 14, 8, 14, "#437a74");
  }
  box(0, 345, 640, 45, "#2e8581");
  for (let i = 0; i < 29; i++)
    box((i * 83) % 640, 350 + ((i * 17) % 37), 28, 2, "#95d5bd");
  for (const x of [20, 600]) {
    box(x, 12, 20, 378, "#704738");
    box(x, 12, 5, 378, "#ac7450");
  }
  box(10, 12, 620, 26, "#54372e");
  for (let i = 0; i < 20; i++)
    box(14 + 31 * i, 17, 30, 13, i % 2 ? "#e37550" : "#ffdf93");
}
function drawRig(i) {
  const x = i ? 480 : 160;
  const mark = 140 + state.job.deck[i] * 25;
  const suspended = 140 + 25 * state.length[i];
  const offset = state.swing[i] * 5;
  const base = suspended + (state.landed ? 9 : 0);
  const ink = "#3c3026";
  const accent = i ? "#ffac72" : "#c5db79";
  for (const leg of [-62, 50]) box(x + leg, mark + 12, 12, 390 - mark, ink);
  box(x - 82, mark + 9, 164, 16, "#835132");
  box(x - 82, mark + 9, 164, 5, "#ffc477");
  ctx.setLineDash([7, 5]);
  line(x - 90, mark, x + 90, mark, 3, ink);
  ctx.setLineDash([]);
  wheel(x, 47, 26, ink);
  wheel(x, 47, 20, "#e6a44e");
  for (let spoke = 0; spoke < 4; spoke++) {
    const angle = state.length[i] * 0.7 + (spoke * Math.PI) / 2;
    line(x, 47, x + Math.cos(angle) * 18, 47 + Math.sin(angle) * 18, 4, ink);
  }
  wheel(x, 47, 6, "#ffdda0");
  line(x, 66, x + offset, base - 62, 4, ink);
  for (const sign of [-1, 1])
    line(x + offset, base - 62, x + offset + sign * 42, base - 44, 3, ink);
  ctx.save();
  ctx.translate(x + offset, base - 22);
  ctx.rotate(offset / 450);
  box(-56, -22, 112, 44, ink);
  box(-52, -18, 104, 36, accent);
  for (const edge of [-46, 40]) box(edge, -18, 6, 36, "#89552f");
  label(state.job.cargo[i], 0, 6, ink);
  ctx.restore();
}
function render() {
  harbor();
  for (let i = 0; i < 2; i++) {
    drawRig(i);
    byId(i ? "starboard" : "port").textContent =
      state.job.cargo[i] +
      " / " +
      state.job.mass[i] +
      " kg\nRope " +
      state.length[i] +
      " of " +
      state.job.deck[i] +
      " · Sway " +
      Math.abs(state.swing[i]);
  }
  byId("log").textContent = state.message;
  byId("tally").textContent =
    "Load " +
    (run + 1) +
    "/5 · " +
    credits +
    " coins\n" +
    state.turns +
    " turns";
}
function show(title, text, button, after) {
  panel.querySelector("h2").textContent = title;
  byId("notes").textContent = text;
  byId("accept").textContent = button;
  byId("accept").onclick = () => {
    panel.close();
    if (after) after();
  };
  panel.oncancel = (e) => e.preventDefault();
  panel.showModal();
}
function explain() {
  show(
    "How to play",
    "Deliver five pairs of market goods. Use A or D to lower one rope by one notch. S lowers both. Keep rope lengths within three notches of each other.\n\nUnequal weights increase sway. Press W to wait with brakes locked. When both ropes reach their targets and both sway values are at most 1, press L to land.\n\nFewer turns and steadier landings earn more coins. P pauses, H shows this guide and R restarts the shift.",
    "Return to hoist",
  );
}
function reset() {
  run = 0;
  credits = 0;
  state = rig(shipments[0]);
  render();
}
function command(key) {
  if (panel.open) return;
  if (key === "h") return explain();
  if (key === "p")
    return show("Hoist paused", "Both brakes are locked.", "Resume");
  if (key === "r") return reset();
  state = move(state, key);
  if (state.landed) {
    const earned = reward(state);
    credits += earned;
    if (run === shipments.length - 1)
      show(
        "Shift complete",
        "Five deliveries earned " + credits + " coins.",
        "New shift",
        reset,
      );
    else
      show(
        "Safe landing",
        "Earned " + earned + " coins in " + state.turns + " turns.",
        "Next delivery",
        () => {
          run++;
          state = rig(shipments[run]);
          render();
        },
      );
  }
  render();
}
document
  .querySelectorAll("[data-cmd]")
  .forEach((button) => (button.onclick = () => command(button.dataset.cmd)));
document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
  const key = e.key.toLowerCase();
  if (panel.open) {
    if (key === "p" && byId("accept").textContent === "Resume")
      byId("accept").click();
    return;
  }
  if (["a", "d", "s", "w", "l", "r", "h", "p"].includes(key)) {
    e.preventDefault();
    command(key);
  }
});
render();
explain();
