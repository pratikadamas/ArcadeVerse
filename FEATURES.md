# ArcadeVerse Features Guide

ArcadeVerse organizes standalone platform features (UI/UX enhancements, VFX engines, accessibility helpers, algorithms, audio/physics/graphics labs, and tools) inside the `features/` directory — mirroring the `games/` convention.

## Folder Structure

Every feature lives in its own self-contained folder named `<feature-slug>_<github-username>`:

```text
features/<feature-slug>_<github-username>/
├── feature.json   # Required metadata manifest
├── feature.js     # Pure Vanilla JS module (UMD export)
├── feature.css    # Optional pure CSS3 styles
├── feature.html   # Optional pure HTML5 markup/preview
└── test.js        # Optional node:test unit test
```

- **Do NOT edit** `assets/js/games-registry.js`, `assets/js/leaderboard.js`, or root HTML files for standalone feature contributions.
- **Zero external dependencies:** Pure Vanilla HTML5 / CSS3 / JavaScript, SVG/Lucide icons only (zero Unicode emojis), zero external CDNs or Google Fonts.
- **Accessibility:** Honor `prefers-reduced-motion: reduce` and expose a clean `stop()` / `destroy()` teardown API when using animations or listeners.

## Required `feature.json` Fields

```json
{
  "title": "Feature Title",
  "category": "UI",
  "description": "Concise description of what this feature adds.",
  "author": "Your Name",
  "github": "your-github-username",
  "target": "hub",
  "enabled": true
}
```

| Field | Required | Description |
| --- | --- | --- |
| `title` | Yes | Human-readable feature name |
| `category` | Yes | e.g., `UI`, `UX`, `A11y`, `VFX`, `Animation`, `Algorithms`, `Audio`, `Physics`, `Graphics`, `Tools` |
| `description` | Yes | Short summary of what the feature provides |
| `author` | Yes | Contributor display name |
| `github` | Yes | Canonical GitHub username (no `@` or full URL) |
| `target` | Yes | Platform area (e.g., `hub`, `leaderboard`, `docs`, `modal`, `catalog`) |
| `enabled` | No | Boolean flag (defaults to `true`) |

## Validation & Automatic Leaderboard Scoring

Run these checks locally before opening a Pull Request:

```bash
node scripts/validate-features.js
node --test scripts/test-features-registry.js
node scripts/build-registry.js --check
```

When merged, `scripts/build-registry.js` automatically:
1. Discovers `features/*/feature.json` and populates `FEATURES_REGISTRY` in `assets/js/games-registry.js`.
2. Normalizes GitHub handles to prevent duplicate contributor entries.
3. Awards **`+50 pts`** per verified feature toward `platformPRs` on top of existing `scripts/contributor-overrides.json` baselines (zero lost points).
