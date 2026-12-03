# Adding a Game to ArcadeVerse

This guide describes the `game.json` manifest and the steps for adding a game.
[CONTRIBUTING.md](CONTRIBUTING.md) remains the source of the contribution rules.

## Folder and file names

Each game lives in its own folder:

```text
games/<game-name>_<github-username>/
├── index.html
├── style.css
├── game.js
└── game.json
```

- Use lowercase letters, numbers and hyphens, with one underscore between the game name and your
  username, for example `games/cyber-pong_janedoe`. The validator warns about other folder names.
- The four files above are required. The validator rejects extra files such as a README. The only
  other entries it tolerates are dotfiles and the asset folders listed in
  `scripts/validate-games.js`; CONTRIBUTING.md asks you not to add those.

## `game.json` fields

The validator (`scripts/validate-games.js`) checks the manifest, and the registry builder
(`scripts/build-registry.js`) turns it into a catalog entry.

### Required

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | Must be unique across games (case and extra spaces are ignored). No `"`, `<` or `>`. |
| `category` | string | See [Categories](#categories). No `"`, `<` or `>`. |
| `description` | string | Short summary of the gameplay. No `"`, `<` or `>`. |
| `author` | string | Your name. No `"`, `<` or `>`. A contributor override can replace it in the catalog. |
| `github` | string | Your GitHub username, without `@`. |

### Optional

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `id` | string | folder name | Must be unique across games. |
| `lucideIcon` | string | `gamepad-2` | Kebab-case Lucide name from the allow-list `LUCIDE_ICON_WHITELIST` in `scripts/build-registry.js`. Other names fall back to `gamepad-2`. |
| `tags` | array of strings | `["Arcade"]` | |
| `role` | string | `Arcade Developer` | Shown with the contributor. |
| `difficulty` | string | not set | The scaffolder offers `Easy`, `Medium`, `Hard` and `Expert`. |
| `featured` | boolean | `false` | |
| `stars` | number | `25` | |
| `releaseDate` | string | not set | |

Some existing manifests also contain fields such as `controls`, `instructions` or `version`. The
registry builder does not copy them into the catalog, so show controls and rules inside the game.

### Categories

`Action`, `Adventure`, `Arcade`, `Card`, `Casual`, `Physics`, `Platformer`, `Puzzle`, `Racing`,
`Retro`, `Rhythm`, `Simulation`, `Sports`, `Strategy`

Matching ignores case. For a compound value such as `Puzzle / Logic`, the part before the slash is
used. A few aliases are mapped (`Runner` becomes `Arcade`, `Defense` becomes `Strategy`). Any other
value, including `Shooter` and `Survival` from the scaffolder prompt, is listed as `Arcade`.

## Minimal manifest

```json
{
  "title": "Your Game Title",
  "category": "Arcade",
  "description": "Short description of your game mechanics and objective.",
  "author": "Your Full Name",
  "github": "your-github-username"
}
```

## Add a new game, step by step

1. Create a branch, for example `feat/your-game-name`. Do not open the pull request from `main`.
2. Create the folder and files. Either copy the layout above or run the scaffolder, which asks a few
   questions and writes all four files:

   ```bash
   npm run create-game
   ```

3. Write the game in plain HTML, CSS and JavaScript. No external CDNs or frameworks, and no emojis
   in the interface. Include visible instructions: controls, goal, scoring, and restart or pause.
4. Fill in `game.json` using the tables above.
5. Catalog registration is automatic. A GitHub Actions workflow rebuilds
   `assets/js/games-registry.js` after your pull request is merged. Do not edit that file,
   `index.html` or `leaderboard.html` to register a game.
6. Validate:

   ```bash
   npm run validate
   ```

7. Test locally. Open `games/<your-folder>/index.html` in a browser and play it through. To see the
   card in the hub before merging, run `npm run build` and open the root `index.html`, then discard
   the generated change before committing:

   ```bash
   git checkout -- assets/js/games-registry.js
   ```

8. Commit only your game folder and open the pull request.

```bash
git add games/<your-folder>/
git commit -m "feat(game): add <game-name>"
```
