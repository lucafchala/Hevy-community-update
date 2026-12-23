# Deload Planner

Part of [Hevy tools](../../README.md). Live: **https://hevy.lucafchala.com/deload**

Know **when** to deload and **how**. Reads your Hevy history, tells you whether a deload is due (and why),
then turns any routine into a deload whose cuts depend on how many reps you normally do.

[![Watch the demo](../../docs/media/deload-demo.gif)](../../marketing/deload-video/deload-vertical-en.mp4)

<sub>Click for the full 38-second video with narration. [Em português](../../marketing/deload-video/deload-vertical-pt.mp4).</sub>

## How it works

A guided four-step flow, nothing is shown until you connect or open the demo:

1. **Connect** with Hevy, or try the demo (`/deload/?demo`).
2. **Check**: is a deload due? A verdict with plain-language reasons; the chart and backtest are one tap away.
3. **Program**: your Hevy folders and routines, or your recent workouts.
4. **Plan**: tabs per routine day, every exercise as a card with each set before and after, and the change in weight, sets and **total volume** (load × reps × sets).

## Features

- **Auto deload.** Scores weeks since your last deload vs *your own* usual block length, the share of lifts whose
  estimated 1RM is falling, volume ramps and (if you log it) rising RPE. Result: not yet / Light / Standard / Deep.
- **Rep-zone-aware plans.** Low-rep (1-5) lifts keep their reps and only lose weight; 6-12 and 13+ lose weight and reps.
- **Custom profile.** Pick the cuts yourself: load, reps, sets, or one **total volume** slider that scales the three together.
  Optionally cut each rep range differently.
- **Return-to-normal week** (original sets/reps, ~95% of pre-deload weight) next to the deload week.
- **Personalised.** Rep zones from your recent training, plate step inferred per exercise (barbell 2.5 kg, cable stacks etc.).
- **Save to Hevy** into a "Deload" folder, one routine at a time or the whole program at once. Your existing routines are never touched.
  If "Save all" stops halfway, pressing it again sends only the routines still missing. If the folder can't be opened, the copy goes
  next to the original routine and the message says so.
- **Deload labels and manual marks.** Weeks titled "deload"/"descarga" are detected; tap a week on the chart (or press Enter on it) to mark or unmark it.
- **Chart + backtest**, **shareable result card** (PNG), **kg / lb**, **English / Português**, **mobile friendly**, **CLI and agent skill**.

### Using your real Hevy data

1. Open the tool and press **Connect with Hevy** (OAuth, scopes `read-workout` and `modify-routine`).
2. Or use a personal API key (Hevy Pro, https://developers.hevy.com/) under *Or use a personal API key*.
3. The hosted site proxies the API on the same origin, so there is nothing to configure. If you host the static files
   elsewhere and the browser blocks the call (CORS), deploy the [Worker](../../worker/) and paste its URL under *Other ways to load data*
   (set `ALLOWED_ORIGIN` in `wrangler.toml` to your site's origin).

The proxy only forwards `/v1/*` with your `api-key` or `Authorization` header; it stores and logs nothing. Run your own copy.

### CLI and AI agents

```
node tools/deload/bin/deload.mjs workouts.json                                  # recommendation + backtest (JSON)
node tools/deload/bin/deload.mjs workouts.json --routine r.json --preset deep --sets   # plus a deload plan
```

`../../.claude/skills/deload-coach/SKILL.md` is a playbook for Claude: pull history through the Hevy MCP, run the CLI,
explain the result, and create the routine only after the user confirms.

## How the plan is computed

Each exercise is classified by the median reps of its working sets (warm-ups ignored; rep ranges use the midpoint).
Standard preset shown; Light and Deep scale it.

| Usual reps | Light (w / r) | **Standard** (w / r) | Deep (w / r) |
|---|---|---|---|
| 1-5 | −10% / same | **−15% / same** | −20% / same |
| 6-12 | −10% / −10% | **−10% / −20%** | −15% / −30% |
| 13+ | −5% / −15% | **−10% / −30%** | −15% / −40% |

Weights round to the exercise's own increment and never round up above the original. Timed or distance-only
exercises are left alone.

**Auto-deload score** (heuristic): block length reached (+2, or +1 one week early, +1 more past 8 weeks), strength down on
≥40% of lifts over the last 3 weeks vs the 3 before (+2; ≥25% +1), effort up on the same lifts, by RPE (+2 from 1 point; +1 from 0.5), last week's volume >115% of the recent average (+1). The strength and effort signals wait until 3 loading weeks after a deload,
so the tired weeks before it don't ask for another one. Full weeks off since your last workout count as rest.
Score ≤1 none, 2 Light, 3-5 Standard, ≥6 Deep. A deload week is detected from your labels/marks, or as volume ≤65% of the median of your last 4 loading weeks, but only if volume comes back (≥75%) within 3 weeks; a drop that never recovers is a layoff, not a deload. A lift only counts for the strength signal if it was trained in at least 2 weeks of each comparison window. The block length is the median of your last few blocks. History before a break of 3+ empty weeks is ignored, and you choose how far back to analyse (1, 3, 6, 12, 24, 36 months or all time; default 6).
Weeks run Monday to Sunday in your own time zone. The page loads your latest 120 workouts and says so when there are more.
Needs at least 4 weeks of history; your usual block length is learned from your past deloads (default 6, clamped 4-8).

## Research basis and honest limits

Citations were checked against their abstracts. What each does and does not support:

- Bell et al. 2023, *Sports Medicine - Open* (Delphi consensus, 34 coaches in round 1): defines a deload as a period of
  reduced training stress to mitigate fatigue and enhance preparedness for later training. It is a consensus, not an experiment.
- Bosquet et al. 2007, *Med Sci Sports Exerc* (tapering meta-analysis): a ~41-60% volume reduction with intensity and
  frequency unchanged worked best. Mostly endurance athletes, so applying it to lifting is an extrapolation.
- Bickel et al. 2011, *Med Sci Sports Exerc*, and Spiering et al. 2021, *J Strength Cond Res*: strength is largely kept at
  one-third or one-ninth of training volume if intensity stays high (younger adults). This is why low-rep work keeps its reps.
- Coleman et al. 2024, *PeerJ* (RCT, n=39): a one-week deload mid-program did not change hypertrophy, power or endurance,
  but continuous training gained **more lower-body strength**. So keep deloads short and do not deload without a reason.
- Schoenfeld et al. 2017, *J Strength Cond Res* (meta-analysis): similar hypertrophy for ≤60% vs >60% 1RM; 1RM strength
  favoured heavier loads. Hence high-rep work can shed load and reps, while low-rep work keeps a smaller load cut.

The exact percentages, the 6-week default and every threshold above are **my synthesis, not published prescriptions**.
No study validates this specific algorithm. Treat the output as a sensible default and adjust to how you feel.
This is not medical advice.


## Code map

| Path | Role |
|---|---|
| `src/deload.js` | Pure: presets, rep zones, `deloadExercises`, `returnExercises`, `toCreateRoutineBody` |
| `src/auto.js` | Pure: weekly summary, deload detection, `analyze`, `currentPeriod` |
| `src/programs.js` | Pure: group routines by Hevy folder, per-exercise set summaries, volume load and its change |
| `src/range.js` | Pure: the analysis time range (1/3/6/12/24/36 months, all time) |
| `src/series.js`, `src/chart.js`, `src/backtest.js` | Weekly series, SVG chart, "what would it have said" replay |
| `src/i18n.js`, `src/units.js`, `src/card.js` | English/Português, kg/lb, shareable result card |
| `src/app.js`, `src/oauth.js`, `index.html`, `styles.css` | UI (guided flow) and Hevy sign-in |
| `src/demo.js` | Deterministic synthetic history (UI demo mode and tests) |
| `bin/deload.mjs` | CLI for scripts and AI agents |
| `test/` | Unit tests (`npm test` from the repo root); browser tests are in [`/e2e`](../../e2e/deload.e2e.mjs) (`npm run e2e`) |

## Built for Hevy Labs

Entry for the Hevy Labs developer competition (Utility / Niche Solution / Insight / Data Visualization). Licensed MIT.
