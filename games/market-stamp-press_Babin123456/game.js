"use strict";
const blocks = [
  {
    name: "Pomegranate",
    ink: "#ac3446",
    path: "M30 8 22 3 24 14C-4 25 11 55 30 55S64 25 36 14L38 3ZM20 26h5v5h-5ZM34 26h5v5h-5ZM27 36h5v5h-5Z",
  },
  {
    name: "Carp",
    ink: "#146c75",
    path: "M4 12 19 23Q39 5 57 30Q39 55 19 37L4 48 10 30ZM39 25h6v6h-6Z",
  },
  {
    name: "Crown",
    ink: "#895621",
    path: "M5 14 20 26 30 6 40 26 55 14 49 43H11ZM11 47H49V53H11Z",
  },
  {
    name: "Leaf",
    ink: "#366b42",
    path: "M6 54 16 41Q4 10 54 5Q53 53 21 45L10 58ZM17 39 44 15 24 41Z",
  },
  {
    name: "Kite",
    ink: "#674580",
    path: "M30 2 54 22 30 51 6 22ZM30 9V22H14ZM30 22H46L30 42ZM22 49 38 57 38 49 22 57Z",
  },
  {
    name: "Moon",
    ink: "#33497b",
    path: "M37 3A27 27 0 1 0 57 36A22 22 0 0 1 37 3ZM43 9 46 16 54 19 46 22 43 29 40 22 32 19 40 16Z",
  },
];
const commissions = [
  { name: "Fruit seller", proof: [0, 3, 0], step: 0 },
  { name: "Fish stall", proof: [1, 5, 1, 3], step: 1 },
  { name: "Palace tailors", proof: [2, 4, 5, 2], step: -1 },
  { name: "Night parade", proof: [5, 4, 3, 0, 1], step: 2 },
  { name: "Royal charter", proof: [2, 1, 0, 3, 4, 5], step: -2 },
];
function wrap(index) {
  return (index + blocks.length) % blocks.length;
}
function blank(number) {
  return {
    number,
    position: wrap(number + 1),
    prints: [],
    turns: 0,
    corrections: 0,
  };
}
function rotate(sheet, step) {
  return {
    ...sheet,
    position: wrap(sheet.position + step),
    turns: sheet.turns + 1,
  };
}
function imprint(sheet) {
  const task = commissions[sheet.number];
  if (sheet.prints.length >= task.proof.length) return sheet;
  return {
    ...sheet,
    prints: sheet.prints.concat(sheet.position),
    position: wrap(sheet.position + task.step),
  };
}
function clearLast(sheet) {
  if (!sheet.prints.length) return sheet;
  return {
    ...sheet,
    prints: sheet.prints.slice(0, -1),
    corrections: sheet.corrections + 1,
  };
}
function firstError(sheet) {
  const proof = commissions[sheet.number].proof;
  return proof.findIndex((symbol, i) => symbol !== sheet.prints[i]);
}
function price(sheet) {
  if (firstError(sheet) !== -1) return 0;
  return (
    50 * sheet.prints.length +
    Math.max(0, 100 - 4 * sheet.turns - 15 * sheet.corrections)
  );
}
const ui = (id) => document.getElementById(id);
const popup = document.querySelector("dialog");
let sheet = blank(0),
  earnings = 0;
function mark(index) {
  const { ink, path } = blocks[index];
  return '<path fill-rule="evenodd" fill="' + ink + '" d="' + path + '"/>';
}
function mountBlock(index) {
  const angle = ((index - sheet.position) * Math.PI) / 3;
  const x = 148 + 98 * Math.sin(angle);
  const y = 148 - 98 * Math.cos(angle);
  const edge = sheet.position === index ? "#ffe0a0" : "#74442e";
  return (
    '<g transform="translate(' +
    x +
    " " +
    y +
    ')"><circle r="39" fill="' +
    edge +
    '"/><circle r="33" fill="#fff6dc"/><g transform="translate(-30 -30)">' +
    mark(index) +
    "</g></g>"
  );
}
function drawPress() {
  const current = blocks[sheet.position].name;
  const face = [
    '<svg viewBox="0 0 296 296" role="img" aria-label="Selected block ' +
      current +
      '">',
    '<circle cx="148" cy="148" r="143" fill="#422637"/>',
    '<circle cx="148" cy="148" r="135" stroke="#d88d51" fill="#814a39" stroke-width="4"/>',
    '<circle cx="148" cy="148" r="98" stroke="#3c1f2a" stroke-width="41" fill="none"/>',
  ];
  for (let i = 0; i < blocks.length; i++) face.push(mountBlock(i));
  face.push(
    '<path d="M132 0H164L148 21Z" fill="#ec473b" stroke="white" stroke-width="2"/>',
  );
  face.push(
    '<rect x="86" y="124" width="124" height="48" rx="10" fill="#371d2a"/>',
  );
  face.push(
    '<text x="148" y="153" fill="#ffedba" text-anchor="middle" font-size="16">' +
      current +
      "</text></svg>",
  );
  ui("rotor").innerHTML = face.join("");
}
function strip(id, values, proof) {
  const root = ui(id);
  root.replaceChildren();
  proof.forEach((wanted, i) => {
    const slot = document.createElement("div");
    slot.className = "slot";
    const value = values[i];
    const empty = value === undefined;
    const name = empty ? "blank" : blocks[value].name;
    slot.setAttribute("role", "img");
    slot.setAttribute("aria-label", "Slot " + (i + 1) + ", " + name);
    if (!empty) {
      slot.innerHTML = '<svg viewBox="0 0 60 60">' + mark(value) + "</svg>";
      if (id === "paper")
        slot.classList.add(value === wanted ? "right" : "wrong");
    }
    root.append(slot);
  });
}
function refresh() {
  const job = commissions[sheet.number];
  ui("batch").textContent =
    sheet.number + 1 + " / 5 · " + job.name + " · " + earnings + " coins";
  drawPress();
  strip("order", job.proof, job.proof);
  strip("paper", sheet.prints, job.proof);
  const mistake = firstError(sheet);
  const complete = mistake === -1;
  const drift =
    job.step === 0
      ? "No automatic turn"
      : "Auto advance " + (job.step > 0 ? "+" : "") + job.step;
  let tip = "Ready to deliver for " + price(sheet) + " coins.";
  if (!complete)
    tip =
      mistake < sheet.prints.length
        ? "Correct slot " + (mistake + 1) + " by clearing back to it."
        : "Next impression " + blocks[job.proof[mistake]].name + ".";
  ui("feedback").textContent = tip + " " + drift + ".";
  ui("lift").disabled = !sheet.prints.length;
  ui("ship").disabled = !complete;
  ui("strike").disabled = sheet.prints.length === job.proof.length;
}
function notice(title, text, button, done) {
  ui("headline").textContent = title;
  ui("copy").textContent = text;
  ui("proceed").textContent = button;
  popup.onclose = () => {
    if (done) done();
    ui("cw").focus();
  };
  popup.showModal();
}
function guide() {
  notice(
    "How to play",
    "Reproduce each customer proof from left to right. The red pointer selects the top ink block. Arrow keys or Left and Right cycle the blocks. Press S to stamp.\n\nAfter each stamp the press advances by the displayed number of blocks. U lifts only the last impression and leaves the carousel in place. D delivers an exact match.\n\nEach symbol earns 50 coins. Turns cost 4 bonus coins and corrections cost 15. P pauses and R restarts all five orders.",
    "Start printing",
  );
}
function restart() {
  sheet = blank(0);
  earnings = 0;
  refresh();
}
function deliver() {
  if (firstError(sheet) !== -1) return;
  earnings += price(sheet);
  if (sheet.number + 1 === commissions.length) {
    notice(
      "Market closed",
      "All five proofs delivered. You earned " + earnings + " coins.",
      "Print again",
      restart,
    );
  } else {
    notice(
      "Proof accepted",
      "Your purse holds " + earnings + " coins.",
      "Next customer",
      () => {
        sheet = blank(sheet.number + 1);
        refresh();
      },
    );
  }
}
const bindings = {
  arrowleft: ["ccw", () => (sheet = rotate(sheet, -1))],
  arrowright: ["cw", () => (sheet = rotate(sheet, 1))],
  s: ["strike", () => (sheet = imprint(sheet))],
  u: ["lift", () => (sheet = clearLast(sheet))],
  d: ["ship", deliver],
  p: [
    "hold",
    () => notice("Press paused", "The current proof is safe.", "Resume"),
  ],
  r: ["reset", restart],
  h: ["guide", guide],
};
for (const [id, action] of Object.values(bindings)) {
  ui(id).onclick = () => {
    if (popup.open) return;
    action();
    refresh();
  };
}
document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (popup.open) {
    if (key === "p" && ui("proceed").textContent === "Resume") popup.close();
    return;
  }
  if (!Object.hasOwn(bindings, key)) return;
  event.preventDefault();
  ui(bindings[key][0]).click();
});
refresh();
guide();
