---
name: deload-coach
description: Decide whether the user needs a deload and build one from their Hevy data. Use when they ask "should I deload?", "plan a deload week", or want a deload routine in Hevy.
---

# Deload coach

Uses the Hevy MCP tools plus this repo's analysis (`tools/deload/bin/deload.mjs`). Do not invent numbers; run the tool.

1. Pull history with `get_user_workouts` (pageSize 10, page 1..N until ~12 weeks are covered). Weights are always kg.
2. Save the combined workouts as a JSON array to a scratch file (never inside the repo; `.gitignore` blocks `workouts*.json`).
3. Run `node tools/deload/bin/deload.mjs <file>`. Read `analysis.due`, `analysis.preset`, `analysis.reasons` and `backtest`.
   - Report the recommendation and the reasons in plain language. If `due` is false, say so and stop unless the user insists.
4. To build the plan, save the chosen routine (from `get_user_routines`, or a recent workout) as JSON and run
   `node tools/deload/bin/deload.mjs <file> --routine <routine.json> [--preset light|standard|deep] [--sets]`.
5. Show before/after per exercise. Only after the user confirms, create the routine with `create_hevy_routine`
   (title "<name> - Deload", notes "Deload week"). Never overwrite their existing routines.

Rules baked into the tool: low-rep (1-5) lifts keep reps and only lose weight; 6-12 and 13+ lose weight and reps;
`--sets` also trims trailing working sets (minimum 2). Thresholds are heuristics, not medical advice.
