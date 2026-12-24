const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "../..", file), "utf8");

test("hub iframe has a default accessible name", () => {
  const tag = read("index.html").match(/<iframe id="game-iframe"[^>]*>/)[0];
  assert.match(tag, /title="ArcadeVerse Game"/);
  assert.match(tag, /aria-label="ArcadeVerse Game"/);
});

test("launching a game names the frame after it", () => {
  const app = read("assets/js/app.js");
  assert.ok(app.includes("const frameLabel = `${game.title} — ArcadeVerse Game`;"));
  assert.ok(app.includes("gameIframe.title = frameLabel;"));
  assert.ok(app.includes('gameIframe.setAttribute("aria-label", frameLabel);'));
});

test("comparison frames are named", () => {
  const source = read("features/game-comparison_Babin123456/feature.js");
  const frames = source.match(/<iframe id="compare-iframe-[12]"[^\n]*/g);
  assert.strictEqual(frames.length, 2);
  frames.forEach((frame) => assert.match(frame, /title="[^\n]*ArcadeVerse Game"/));
});
