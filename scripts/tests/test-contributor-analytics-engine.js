const test = require("node:test");
const assert = require("node:assert/strict");
const eng = require("../../assets/standalone/js/contributor-analytics-engine.js");

test("normalizeGithubHandle deduplicates URLs, @ prefixes, and casing", () => {
  assert.equal(eng.normalizeGithubHandle("https://github.com/Babin123456"), "babin123456");
  assert.equal(eng.normalizeGithubHandle("https://www.github.com/Babin123456/ArcadeVerse"), "babin123456");
  assert.equal(eng.normalizeGithubHandle("@Babin123456"), "babin123456");
  assert.equal(eng.normalizeGithubHandle("  babin123456 "), "babin123456");
});

test("aggregateProfiles merges duplicate handles without double-counting games", () => {
  const profiles = eng.aggregateProfiles({
    contributors: [
      { name: "Babin Bid", github: "Babin123456", commits: 20, platformPRs: 3, qualityPRs: 2, mechanicsBonus: 1 }
    ],
    games: [
      { id: "g1", title: "Game One", category: "Arcade", github: "https://github.com/Babin123456" },
      { id: "g1", title: "Game One", category: "Arcade", github: "@Babin123456" },
      { id: "g2", title: "Game Two", category: "Puzzle", github: "babin123456" }
    ],
    features: [
      { id: "f1", title: "Quick Pill", github: "Babin123456" }
    ]
  });
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].gamesCount, 2);
  assert.equal(profiles[0].featuresCount, 1);
  assert.equal(profiles[0].platformPRs, 4);
  assert.equal(profiles[0].categories.Arcade, 1);
  assert.equal(profiles[0].categories.Puzzle, 1);
});

test("SVG renderers emit valid accessible SVG markup for empty and populated data", () => {
  const bar = eng.renderCategoryBarSvg({ Arcade: 4, Puzzle: 2 }, 320, 160);
  const donut = eng.renderDonutSvg({ Arcade: 4, Puzzle: 2 }, 160);
  const emptyBar = eng.renderCategoryBarSvg({}, 320, 160);
  assert.ok(bar.startsWith("<svg") && bar.includes('role="img"'));
  assert.ok(donut.startsWith("<svg") && donut.includes("stroke-dasharray"));
  assert.ok(emptyBar.includes("No data"));
});

test("csvSafeCell neutralizes spreadsheet formula injection and escapes quotes", () => {
  assert.equal(eng.csvSafeCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(eng.csvSafeCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(eng.csvSafeCell('Hello, "World"'), '"Hello, ""World"""');
});

test("exportCsv, exportMarkdown, and exportJson produce valid structured output", () => {
  const profiles = eng.aggregateProfiles({
    games: [{ id: "g1", title: "Alpha", category: "Arcade", github: "alice" }]
  });
  const csv = eng.exportCsv(profiles);
  const md = eng.exportMarkdown(profiles[0]);
  const json = JSON.parse(eng.exportJson(profiles));
  assert.ok(csv.includes("Name,Handle,Games"));
  assert.ok(md.includes("### alice"));
  assert.equal(json.count, 1);
});
