# Deload Planner for Hevy

Live at **https://hevy.lucafchala.com/deload** (hub: https://hevy.lucafchala.com). Part of a small set of free, open-source Hevy tools.

Know **when** to deload and **how**. Reads your Hevy history, tells you whether a deload is due (and why),
then turns any routine into a deload whose cuts depend on how many reps you normally do.

**[Try it: hevy.lucafchala.com/deload](https://hevy.lucafchala.com/deload)** · [Launch video](brag-output/brag.mp4)

![Desktop](docs/screenshot-desktop.png)

<img src="docs/screenshot-mobile.png" alt="Mobile layout" width="280">

## Features

- **Auto deload.** Scores weeks since your last deload vs *your own* usual block length, the share of lifts whose
  estimated 1RM is falling, and volume ramps. Result: not yet / Light / Standard / Deep, with plain-language reasons.
- **Rep-zone-aware plans.** Low-rep (1-5) lifts keep their reps and only lose weight; 6-12 and 13+ lose weight and reps.
- **Reduce sets** option (Light ~80%, Standard ~⅔, Deep ~½ of working sets, minimum 2, warm-ups kept).
- **Personalised.** Rep zones from your last 8 weeks, plate step inferred per exercise (barbell 2.5 kg, cable stacks etc.).
- **Chart + backtest.** Weekly volume with detected deloads and a strength index; replay "what would it have said" for past weeks.
- **Demo mode** (no account needed), **mobile friendly**, **CLI and agent skill** for scripts and Claude.
- **RPE signal.** If you log RPE, a rising RPE at the same lifts counts toward the score.
- **Deload labels and manual marks.** Weeks titled/noted "deload"/"descarga" are detected; tap a chart bar to mark or unmark a week.
- **Return-to-normal week** (original sets/reps, ~95% of pre-deload weight) next to the deload week.
- **Save to Hevy** into a "Deload" folder, one routine at a time or all at once (never touches your existing routines).
- **kg / lb** and **English / Português**; **shareable result card** (PNG).

## Quick start

```
npm start          # http://localhost:8000, demo data loads automatically
npm test           # 39 unit tests
```

No dependencies, no build step. Node 20+. Static files, so it also works on GitHub Pages (Settings, Pages, branch root).

### Using your real Hevy data

1. Get an API key (Hevy Pro): https://developers.hevy.com/
2. Open the **Hevy** tab, paste the key, **Connect & analyze**.
3. Hosted version (below) proxies the API on the same origin, so there is nothing to configure. If you host the static files
   elsewhere and the browser blocks the call (CORS), deploy the Worker and paste its URL under *Connection settings*
   (set `ALLOWED_ORIGIN` in `wrangler.toml` to your site's origin).

The proxy only forwards `/v1/*` with your `api-key` header; it stores and logs nothing. Run your own copy.
Direct browser calls to the Hevy API are **not verified** by this project; the Worker path is tested locally and in unit tests.

### Deploy on Cloudflare (your domain)

One Worker serves the site and proxies the API, so site and API share an origin. Prefer to hand it to an agent? See [docs/COWORK_DEPLOY_PROMPT.md](docs/COWORK_DEPLOY_PROMPT.md).

```
npm install
npx wrangler login                 # or export CLOUDFLARE_API_TOKEN=... (Workers Scripts: Edit, plus Zone/DNS if using a custom domain)
# edit wrangler.toml: uncomment routes and set your hostname, e.g. hevy.yourdomain.com
npm run deploy
```

The domain must be a zone in your Cloudflare account; `custom_domain = true` creates the DNS record and certificate.
Local preview of the exact deployment: `npm run worker:dev`.

### CLI and AI agents

```
node bin/deload.mjs workouts.json                                  # recommendation + backtest (JSON)
node bin/deload.mjs workouts.json --routine r.json --preset deep --sets   # plus a deload plan
```

`.claude/skills/deload-coach/SKILL.md` is a playbook for Claude: pull history through the Hevy MCP, run the CLI,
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
≥40% of lifts over the last 3 weeks vs the 3 before (+2; ≥25% +1), last week's volume >115% of the recent average (+1).
Score ≤1 none, 2 Light, 3-5 Standard, ≥6 Deep. A deload week is detected from your labels/marks, or as volume ≤65% of the median of your last 4 loading weeks, but only if volume comes back (≥75%) within 3 weeks; a drop that never recovers is a layoff, not a deload. A lift only counts for the strength signal if it was trained in at least 2 weeks of each comparison window. The block length is the median of your last few blocks. History before a break of 3+ empty weeks is ignored, and you choose how far back to analyse (1, 3, 6, 12, 24, 36 months or all time; default 6).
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

## Project layout

See [CONTRIBUTING.md](CONTRIBUTING.md). Short version: `index.html` is the hub, `deload/` is the tool (pure logic in `deload/src/`, UI in `deload/index.html` + `styles.css` + `src/app.js`), `shared/` holds the theme, `bin/` CLI, `worker/` proxy, `test/`.

## Built for Hevy Labs

Entry for the Hevy Labs developer competition (Utility / Niche Solution / Insight / Data Visualization). Licensed MIT.
