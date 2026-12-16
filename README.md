# Hevy Deload Planner

Entry for Hevy Labs. Turns any Hevy routine into a deload routine, with weight and rep cuts that depend on
how many reps you normally do.

## How it works

Each exercise is classified by the median reps of its working sets (warm-ups ignored; rep ranges use the midpoint).
You pick one deload style; the ratios come from the exercise's zone:

| Usual reps | Light | Standard (recommended) | Deep |
|---|---|---|---|
| 1-5 (strength) | weight −10%, reps same | weight −15%, reps same | weight −20%, reps same |
| 6-12 (moderate) | −10% / −10% | −10% / −20% | −15% / −30% |
| 13+ (high rep) | −5% / −15% | −10% / −30% | −15% / −40% |

(weight / reps). Set count is unchanged unless "reduce sets" is on (Light ~80%, Standard ~⅔, Deep ~½ of working sets, minimum 2, trailing sets dropped, warm-ups kept); timed or distance-only exercises are left alone. Weights are rounded
to your plate step and never rounded up above the original.

## Research basis (and honest limits)

- Bell et al. 2023, *Sports Med Open*: Delphi consensus. Deloads are usually about a week and reduce load and/or volume/effort rather than stopping.
- Bosquet et al. 2013, *Med Sci Sports Exerc*: tapering meta-analysis. Cutting volume ~40-60% while keeping intensity works best. Mostly endurance athletes.
- Bickel et al. 2011; Spiering et al. 2021: strength holds through large volume cuts if load stays high. This is why low-rep work keeps its reps and loses only some weight.
- Coleman et al. 2024, *PeerJ*: a one-week deload did not hurt hypertrophy.
- Schoenfeld et al. 2017: similar hypertrophy across ~30-80% 1RM near failure, so high-rep work can lose less weight and more reps.

The exact percentages are a practical synthesis of this evidence, not numbers any single study prescribes.
Direct evidence for deload protocols in lifters is thin. Treat the presets as sensible defaults and adjust to feel.
The citations above are from memory and should be verified before you cite them in a submission.

## Run

```
npm test            # unit tests for the deload logic
python3 -m http.server   # then open http://localhost:8000
```

Needs a Hevy Pro API key (developers.hevy.com). If the browser blocks direct API calls (CORS), use the
paste-JSON / Copy JSON path.

## Auto deload

`src/auto.js` reads workout history and scores three signals: weeks since your last detected deload vs your own usual block length (4-8 wk), the share of lifts whose estimated 1RM (Epley) fell over the last 3 weeks, and a volume ramp. Score maps to: not yet / Light / Standard / Deep. It also infers your plate step and your real per-exercise rep zones. Thresholds are heuristics, not validated.

## Ideas to extend

Use workout history instead of routine reps to classify exercises, add a set-count option, and schedule deloads by tracked fatigue.
