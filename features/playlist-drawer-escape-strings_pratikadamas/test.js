"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("labels containing <img onerror=1> render strictly as literal text", () => {
  const payload = "<img onerror=1>";
  const escaped = mod.escapeHtml(payload);
  assert.equal(escaped, "&lt;img onerror=1&gt;");
  assert.equal(escaped.includes("<img"), false);

  const mockEl = { textContent: "" };
  mod.renderSafeLabel(mockEl, payload);
  assert.equal(mockEl.textContent, payload);
});
