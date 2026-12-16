# Contributing

Repo layout and how to add a tool: see the [README](README.md#layout).

Zero dependencies, no build step. Node 20+.

```
npm start        # dev server at http://localhost:8000 (demo data loads automatically)
npm test         # unit tests for every tool and the worker (node:test)
npm run check    # syntax check of every JS file + tests (what CI runs)
npm run coach -- workouts.json [--routine r.json] [--preset standard] [--sets]
```

## Guidelines

- Keep logic in the pure modules and test it; `app.js` should only read state and render.
- Changing a ratio or threshold? Update the table in the tool's README (e.g. `tools/deload/README.md`) and the tests, and say what evidence supports it.
- Never commit real workout exports (`.gitignore` blocks `workouts*.json`). Use `tools/deload/src/demo.js` for fixtures.
- Hevy API shapes are in `tools/deload/src/types.js`; check them against https://api.hevyapp.com/docs when in doubt.
