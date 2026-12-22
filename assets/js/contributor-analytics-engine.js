(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeContributorAnalyticsEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PALETTE = Object.freeze([
    "#38bdf8", "#10b981", "#f59e0b", "#a78bfa",
    "#f43f5e", "#14b8a6", "#fb923c", "#60a5fa"
  ]);

  const BADGE_TIERS = Object.freeze([
    { name: "Arcade Explorer", minGames: 1, minScore: 100 },
    { name: "Junior Game Crafter", minGames: 2, minScore: 250 },
    { name: "Arcade Developer", minGames: 3, minScore: 500 },
    { name: "Senior Arcade Developer", minGames: 5, minScore: 900 },
    { name: "Hyper Game Developer", minGames: 7, minScore: 1500 },
    { name: "Veteran Game Developer", minGames: 10, minScore: 2500 },
    { name: "Master Game Architect", minGames: 15, minScore: 4000 },
    { name: "Grandmaster Game Designer", minGames: 25, minScore: 7000 },
    { name: "Mythic Game Creator", minGames: 35, minScore: 12000 },
    { name: "Legendary Game Architect", minGames: 50, minScore: 20000 }
  ]);

  function normalizeGithubHandle(input) {
    if (!input || typeof input !== "string") return "";
    return input
      .trim()
      .replace(/^https?:\/\/(?:www\.)?github\.com\//i, "")
      .replace(/^@+/, "")
      .replace(/\/.*$/, "")
      .trim()
      .toLowerCase();
  }

  function escapeXml(input) {
    return String(input == null ? "" : input)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function csvSafeCell(value) {
    let str = String(value == null ? "" : value);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function calculateScore(profile) {
    const p = profile || {};
    return (
      (p.gamesCount || 0) * 100 +
      (p.mechanicsBonus || 0) * 25 +
      (p.platformPRs || 0) * 50 +
      (p.qualityPRs || 0) * 25 +
      (p.commits || 0) * 5 +
      (p.bonusPts || 0)
    );
  }

  function computeTierProgress(gamesCount, score) {
    let current = { name: "New Contributor", minGames: 0, minScore: 0 };
    let next = BADGE_TIERS[0];
    for (let i = 0; i < BADGE_TIERS.length; i++) {
      const tier = BADGE_TIERS[i];
      if (gamesCount >= tier.minGames) {
        current = tier;
        next = BADGE_TIERS[i + 1] || null;
      }
    }
    if (!next) {
      return { currentTier: current.name, nextTier: null, gamesToNext: 0, scoreToNext: 0, progressPct: 100 };
    }
    const span = Math.max(1, next.minGames - current.minGames);
    const pct = Math.max(0, Math.min(100, Math.round(((gamesCount - current.minGames) / span) * 100)));
    return {
      currentTier: current.name,
      nextTier: next.name,
      gamesToNext: Math.max(0, next.minGames - gamesCount),
      scoreToNext: Math.max(0, next.minScore - score),
      progressPct: pct
    };
  }

  function aggregateProfiles(options) {
    const opts = options || {};
    const games = Array.isArray(opts.games) ? opts.games : [];
    const features = Array.isArray(opts.features) ? opts.features : [];
    const contributors = Array.isArray(opts.contributors) ? opts.contributors : [];
    const map = new Map();

    function ensure(handle, displayName) {
      const key = normalizeGithubHandle(handle);
      if (!key || key.includes("bot")) return null;
      if (!map.has(key)) {
        map.set(key, {
          handle: key,
          name: displayName || handle || key,
          role: "Contributor",
          games: [],
          features: [],
          categories: {},
          commits: 0,
          mechanicsBonus: 0,
          platformPRs: 0,
          qualityPRs: 0,
          bonusPts: 0
        });
      }
      const entry = map.get(key);
      if (displayName && entry.name === key) entry.name = displayName;
      return entry;
    }

    for (let i = 0; i < contributors.length; i++) {
      const c = contributors[i];
      const entry = ensure(c.github || c.login, c.name);
      if (!entry) continue;
      entry.role = c.role || entry.role;
      entry.commits = Math.max(entry.commits, Number(c.commits) || 0);
      entry.mechanicsBonus = Math.max(entry.mechanicsBonus, Number(c.mechanicsBonus) || 0);
      entry.platformPRs = Math.max(entry.platformPRs, Number(c.platformPRs) || 0);
      entry.qualityPRs = Math.max(entry.qualityPRs, Number(c.qualityPRs) || 0);
      entry.bonusPts = Math.max(entry.bonusPts, Number(c.bonusPts) || 0);
    }

    const seenGames = new Set();
    for (let i = 0; i < games.length; i++) {
      const g = games[i];
      const entry = ensure(g.github || g.author, g.author);
      if (!entry) continue;
      const gKey = entry.handle + "::" + String(g.id || g.title || i).toLowerCase();
      if (seenGames.has(gKey)) continue;
      seenGames.add(gKey);
      entry.games.push(g.title || g.id || "Untitled");
      const cat = String(g.category || "Arcade");
      entry.categories[cat] = (entry.categories[cat] || 0) + 1;
    }

    const seenFeatures = new Set();
    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      const entry = ensure(f.github || f.author, f.author);
      if (!entry) continue;
      const fKey = entry.handle + "::" + String(f.id || f.title || i).toLowerCase();
      if (seenFeatures.has(fKey)) continue;
      seenFeatures.add(fKey);
      entry.features.push(f.title || f.id || "Untitled Feature");
    }

    const profiles = [];
    map.forEach(function (entry) {
      const gamesCount = entry.games.length;
      const featuresCount = entry.features.length;
      const totalPlatformPRs = entry.platformPRs + featuresCount;
      const score = calculateScore({
        gamesCount: gamesCount,
        mechanicsBonus: entry.mechanicsBonus,
        platformPRs: totalPlatformPRs,
        qualityPRs: entry.qualityPRs,
        commits: entry.commits,
        bonusPts: entry.bonusPts
      });
      const mechanicsRatio = gamesCount > 0 ? Number((entry.mechanicsBonus / gamesCount).toFixed(2)) : 0;
      profiles.push({
        handle: entry.handle,
        name: entry.name,
        role: entry.role,
        gamesCount: gamesCount,
        featuresCount: featuresCount,
        commits: entry.commits,
        mechanicsBonus: entry.mechanicsBonus,
        mechanicsRatio: mechanicsRatio,
        platformPRs: totalPlatformPRs,
        qualityPRs: entry.qualityPRs,
        bonusPts: entry.bonusPts,
        score: score,
        categories: entry.categories,
        tier: computeTierProgress(gamesCount, score)
      });
    });

    profiles.sort(function (a, b) { return b.score - a.score; });
    return profiles;
  }

  function renderCategoryBarSvg(categories, width, height) {
    const entries = Object.entries(categories || {}).sort(function (a, b) { return b[1] - a[1]; });
    const w = Math.max(220, Number(width) || 360);
    const h = Math.max(120, Number(height) || 180);
    if (entries.length === 0) {
      return '<svg class="av-analytics-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="No category data"><text x="50%" y="50%" text-anchor="middle" fill="#94a3b8" font-size="13">No data</text></svg>';
    }
    const maxVal = Math.max.apply(null, entries.map(function (e) { return e[1]; }));
    const pad = 28;
    const barGap = 8;
    const barW = Math.max(12, (w - pad * 2 - barGap * (entries.length - 1)) / entries.length);
    const innerH = h - pad * 2;
    let body = "";
    entries.forEach(function (pair, idx) {
      const label = pair[0];
      const count = pair[1];
      const bh = Math.max(4, (count / maxVal) * innerH);
      const x = pad + idx * (barW + barGap);
      const y = h - pad - bh;
      const fill = PALETTE[idx % PALETTE.length];
      body += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="4" fill="' + fill + '"><title>' + escapeXml(label + ": " + count) + '</title></rect>';
      body += '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#94a3b8" font-size="10">' + escapeXml(label.slice(0, 6)) + '</text>';
    });
    return '<svg class="av-analytics-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Category breakdown bar chart">' + body + '</svg>';
  }

  function renderDonutSvg(categories, size) {
    const entries = Object.entries(categories || {}).sort(function (a, b) { return b[1] - a[1]; });
    const s = Math.max(120, Number(size) || 180);
    const r = s * 0.36;
    const c = 2 * Math.PI * r;
    const total = entries.reduce(function (acc, e) { return acc + e[1]; }, 0);
    if (total === 0) {
      return '<svg class="av-analytics-svg" viewBox="0 0 ' + s + ' ' + s + '" role="img" aria-label="Empty donut chart"><circle cx="' + (s / 2) + '" cy="' + (s / 2) + '" r="' + r.toFixed(1) + '" fill="none" stroke="#334155" stroke-width="16"/></svg>';
    }
    let offset = 0;
    let body = "";
    entries.forEach(function (pair, idx) {
      const frac = pair[1] / total;
      const len = frac * c;
      const color = PALETTE[idx % PALETTE.length];
      body += '<circle cx="' + (s / 2) + '" cy="' + (s / 2) + '" r="' + r.toFixed(1) + '" fill="none" stroke="' + color + '" stroke-width="16" stroke-dasharray="' + len.toFixed(2) + ' ' + c.toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + (s / 2) + ' ' + (s / 2) + ')"><title>' + escapeXml(pair[0] + ": " + pair[1]) + '</title></circle>';
      offset += len;
    });
    body += '<text x="50%" y="50%" dy="0.35em" text-anchor="middle" fill="currentColor" font-size="16" font-weight="700">' + total + '</text>';
    return '<svg class="av-analytics-svg" viewBox="0 0 ' + s + ' ' + s + '" role="img" aria-label="Category breakdown donut chart">' + body + '</svg>';
  }

  function exportCsv(profiles) {
    const headers = ["Name", "Handle", "Games", "Features", "Commits", "PlatformPRs", "QualityPRs", "Score", "Tier"];
    const rows = [headers.join(",")];
    (Array.isArray(profiles) ? profiles : []).forEach(function (p) {
      rows.push([
        csvSafeCell(p.name),
        csvSafeCell(p.handle),
        csvSafeCell(p.gamesCount),
        csvSafeCell(p.featuresCount),
        csvSafeCell(p.commits),
        csvSafeCell(p.platformPRs),
        csvSafeCell(p.qualityPRs),
        csvSafeCell(p.score),
        csvSafeCell(p.tier ? p.tier.currentTier : "")
      ].join(","));
    });
    return rows.join("\r\n");
  }

  function exportMarkdown(profile) {
    if (!profile) return "";
    const cats = Object.entries(profile.categories || {})
      .map(function (e) { return "- **" + e[0] + ":** " + e[1]; })
      .join("\n") || "- None";
    return [
      "### " + profile.name + " (`@" + profile.handle + "`)",
      "",
      "| Metric | Value |",
      "| --- | --- |",
      "| Games | " + profile.gamesCount + " |",
      "| Features | " + profile.featuresCount + " |",
      "| Commits | " + profile.commits + " |",
      "| Score | " + profile.score + " pts |",
      "| Tier | " + (profile.tier ? profile.tier.currentTier : "New Contributor") + " |",
      "",
      "#### Categories",
      cats
    ].join("\n");
  }

  function exportJson(profiles) {
    return JSON.stringify({
      generatedAt: new Date().toISOString(),
      count: Array.isArray(profiles) ? profiles.length : 0,
      profiles: Array.isArray(profiles) ? profiles : []
    }, null, 2);
  }

  return {
    PALETTE: PALETTE,
    BADGE_TIERS: BADGE_TIERS,
    normalizeGithubHandle: normalizeGithubHandle,
    escapeXml: escapeXml,
    csvSafeCell: csvSafeCell,
    calculateScore: calculateScore,
    computeTierProgress: computeTierProgress,
    aggregateProfiles: aggregateProfiles,
    renderCategoryBarSvg: renderCategoryBarSvg,
    renderDonutSvg: renderDonutSvg,
    exportCsv: exportCsv,
    exportMarkdown: exportMarkdown,
    exportJson: exportJson
  };
});
