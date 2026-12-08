const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { parseTOML } = require("../assets/js/toml-parser-studio.js");

test("parses nested tables, dotted keys, inline tables, array of tables, and RFC 3339 dates", () => {
  const src = `
title = "ArcadeVerse"
date = 2026-12-08T12:00:00Z
a.b.c = 42

[server]
host = "127.0.0.1"
meta = { port = 8080, tls = true }

[[plugins]]
name = "synth"
[[plugins]]
name = "imager"
`;
  const res = parseTOML(src);
  assert.equal(res.ok, true);
  assert.equal(res.data.title, "ArcadeVerse");
  assert.equal(res.data.date, "2026-12-08T12:00:00Z");
  assert.equal(res.data.a.b.c, 42);
  assert.equal(res.data.server.host, "127.0.0.1");
  assert.deepEqual(res.data.server.meta, { port: 8080, tls: true });
  assert.deepEqual(res.data.plugins, [{ name: "synth" }, { name: "imager" }]);
});

test("reports duplicate-key error diagnostics with line number", () => {
  const src = `
key = 1
key = 2
`;
  const res = parseTOML(src);
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 1);
  assert.equal(res.errors[0].line, 3);
  assert.ok(res.errors[0].message.includes("Duplicate key"));
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/toml-parser-studio.js"),
    path.join(__dirname, "../assets/css/toml-parser-studio.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
