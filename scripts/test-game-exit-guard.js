const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(__dirname, "..", "assets", "js", "app.js"), "utf8")
  .replace(/\r\n/g, "\n");

// Pull one top-level function of the app closure out of the source
function fn(name) {
  const start = app.indexOf(`  function ${name}(`);
  assert.ok(start >= 0, `${name} not found`);
  return app.slice(start, app.indexOf("\n  }\n", start) + 4);
}

function sandbox(isGameActive) {
  const context = {
    isGameActive,
    isGameSessionActive: true,
    isConfirmingQuit: false,
    activeGame: { id: "snake" },
    gameModal: { classList: { contains: () => true } },
    asked: [],
    closed: 0,
    showQuitConfirmationModal: (onLeave) => context.asked.push(onLeave),
    hideQuitConfirmationModal: () => {},
    closeControlsLegend: () => {},
    closeGameModal: () => { context.closed += 1; },
  };
  vm.createContext(context);
  vm.runInContext(fn("requestModalClose") + fn("handleGameBeforeUnload"), context);
  return context;
}

test("closing a game in progress asks first, then closes on confirm", () => {
  const ctx = sandbox(true);
  ctx.requestModalClose(false);
  assert.strictEqual(ctx.closed, 0);
  assert.strictEqual(ctx.asked.length, 1);
  ctx.asked[0]();
  assert.strictEqual(ctx.closed, 1);
});

test("an idle game closes straight away", () => {
  const ctx = sandbox(false);
  ctx.requestModalClose(false);
  assert.strictEqual(ctx.closed, 1);
  assert.strictEqual(ctx.asked.length, 0);
});

test("tab close warns only while a game is in progress", () => {
  const event = () => ({ prevented: false, preventDefault() { this.prevented = true; } });
  const busy = event();
  sandbox(true).handleGameBeforeUnload(busy);
  assert.ok(busy.prevented);
  const idle = event();
  sandbox(false).handleGameBeforeUnload(idle);
  assert.ok(!idle.prevented);
});

test("Back and game switching are guarded and GAME_IDLE is handled", () => {
  assert.ok(app.includes('if (type === "GAME_IDLE") {'));
  assert.ok(app.includes("window.history.pushState({ game: activeGame.id }"));
  assert.ok(app.includes("activeGame && activeGame.id !== game.id &&"));
});
