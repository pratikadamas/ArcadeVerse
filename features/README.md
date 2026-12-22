# ArcadeVerse `features/` Directory

Each standalone platform feature lives in its own self-contained folder:

```text
features/<feature-slug>_<github-username>/
├── feature.json   # Required metadata
├── feature.js     # Pure Vanilla JS module (UMD export)
├── feature.css    # Optional pure CSS3 styles
└── test.js        # Optional node:test unit test
```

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

## Validation & Scoring

- Validate locally: `node scripts/validate-features.js`
- Rebuild registry: `node scripts/build-registry.js`
- Each verified feature under `features/` automatically contributes `+50 pts` toward `platformPRs` on the leaderboard without losing any existing `scripts/contributor-overrides.json` baseline points.
