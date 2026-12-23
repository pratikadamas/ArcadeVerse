#!/usr/bin/env node
/**
 * ArcadeVerse Static Game Lifecycle & Memory Leak Auditor (#4453)
 * Usage:
 *   node scripts/audit-game-lifecycle.js
 *   node scripts/audit-game-lifecycle.js --json
 *   node scripts/audit-game-lifecycle.js --fail-on-error
 */
const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const GAMES_DIR = path.join(ROOT_DIR, "games");
const CDN_RE = /https?:\/\/(?:cdn\.|unpkg\.com|fonts\.googleapis\.com|cdnjs\.)/i;

function auditGameFile(gameSlug, source) {
  const issues = [];
  const hasAudioCtx = /new\s+(?:window\.)?(?:AudioContext|webkitAudioContext)/.test(source);
  const hasAudioClose = /\.close\s*\(/.test(source);
  const hasTeardown = source.includes("ARCADEVERSE_TEARDOWN");
  const hasRaf = /requestAnimationFrame\s*\(/.test(source);
  const hasCancelRaf = /cancelAnimationFrame\s*\(/.test(source);
  const hasResize = /addEventListener\s*\(\s*["']resize["']/.test(source);
  const hasAvResize = source.includes("AV_RESIZE");
  const hasCdn = CDN_RE.test(source);

  if (hasAudioCtx && !hasTeardown) {
    issues.push({ code: "MISSING_TEARDOWN", severity: "error", message: "Creates AudioContext without ARCADEVERSE_TEARDOWN listener" });
  }
  if (hasAudioCtx && !hasAudioClose) {
    issues.push({ code: "UNCLOSED_AUDIO_CTX", severity: "warn", message: "Creates AudioContext without .close() call" });
  }
  if (hasRaf && !hasCancelRaf) {
    issues.push({ code: "UNCANCELLED_RAF", severity: "warn", message: "Uses requestAnimationFrame without cancelAnimationFrame" });
  }
  if (hasResize && !hasAvResize) {
    issues.push({ code: "MISSING_AV_RESIZE", severity: "warn", message: "Listens to window resize without AV_RESIZE protocol" });
  }
  if (hasCdn) {
    issues.push({ code: "EXTERNAL_CDN", severity: "error", message: "Contains external CDN URL" });
  }

  return { game: gameSlug, issues: issues };
}

function auditAllGames(baseDir = GAMES_DIR) {
  if (!fs.existsSync(baseDir)) {
    return { total: 0, flagged: 0, errors: 0, warnings: 0, results: [] };
  }
  const entries = fs.readdirSync(baseDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  const results = [];
  let errors = 0;
  let warnings = 0;

  for (const entry of entries) {
    const jsPath = path.join(baseDir, entry.name, "game.js");
    if (!fs.existsSync(jsPath)) continue;
    const source = fs.readFileSync(jsPath, "utf8");
    const report = auditGameFile(entry.name, source);
    if (report.issues.length > 0) {
      results.push(report);
      for (const issue of report.issues) {
        if (issue.severity === "error") errors++;
        else warnings++;
      }
    }
  }

  return {
    total: entries.length,
    flagged: results.length,
    errors: errors,
    warnings: warnings,
    results: results
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { auditGameFile, auditAllGames };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const asJson = args.includes("--json");
  const failOnError = args.includes("--fail-on-error");
  const summary = auditAllGames();

  if (asJson) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`[Audit] Scanned ${summary.total} games — ${summary.flagged} flagged (${summary.errors} errors, ${summary.warnings} warnings).`);
    for (const item of summary.results.slice(0, 25)) {
      console.log(`  - ${item.game}: ${item.issues.map((i) => i.code).join(", ")}`);
    }
  }

  if (failOnError && summary.errors > 0) {
    process.exit(1);
  }
}
