# Contributing

Zero dependencies, no build step. Node 20+.

```
npm start        # dev server at http://localhost:8000 (demo data loads automatically)
npm test         # unit tests (node:test)
npm run check    # syntax check of every JS file + tests (what CI runs)
npm run coach -- workouts.json [--routine r.json] [--preset standard] [--sets]
```

## Layout

| Path | Role |
|---|---|
| `deload/src/deload.js` | Pure: presets, rep zones, `deloadExercises`, `toCreateRoutineBody` |
| `deload/src/auto.js` | Pure: weekly summary, deload detection, `analyze` (due? preset? personal zones/steps) |
| `deload/src/series.js`, `src/chart.js` | Weekly series and the SVG chart |
| `deload/src/backtest.js` | Replays `analyze` for past weeks using only data available then |
| `deload/src/demo.js` | Deterministic synthetic history (used by the UI and the tests) |
| `deload/src/app.js`, `deload/index.html`, `deload/styles.css` | UI only; no logic that isn't also reachable from the pure modules |
| `index.html`, `shared/theme.css` | Landing hub (one card per tool) and shared theme |
| `bin/deload.mjs` | CLI for scripts and AI agents |
| `worker/`, `wrangler.toml` | Cloudflare Worker: serves `dist/` and proxies `/v1/*` to the Hevy API |
| `scripts/` | `serve.mjs` (dev server), `build.mjs` (-> `dist/`), `check.mjs` |
| `test/` | `*.test.js`, run with `node --test` |
| `.claude/skills/deload-coach/` | Agent playbook for Claude using the Hevy MCP |

## Guidelines

- Keep logic in the pure modules and test it; `app.js` should only read state and render.
- Changing a ratio or threshold? Update the table in the README and the tests, and say what evidence supports it.
- Never commit real workout exports (`.gitignore` blocks `workouts*.json`). Use `deload/src/demo.js` for fixtures.
- Hevy API shapes are in `deload/src/types.js`; check them against https://api.hevyapp.com/docs when in doubt.

## Adding a tool

Create `<tool>/` with its own `index.html` (absolute asset URLs like `/<tool>/styles.css`, `/shared/theme.css`), add the folder to `TOOLS` in `scripts/build.mjs`, and add a card to the hub `index.html`.
