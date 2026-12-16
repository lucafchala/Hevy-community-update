// Auto-deload: reads Hevy workout history (GET /v1/workouts shape) and recommends
// whether to deload, which preset, and personal settings (rep zones, weight step).
//
// Signals (each is a heuristic, not a diagnosis):
//  1. Weeks of continuous loading since the last detected deload, vs YOUR usual block length
//     (default 6 weeks, clamped to 4-8; block length is individual, so it is learned from your history).
//  2. Performance regression: share of exercises whose estimated 1RM fell recently
//     (stalled/declining performance is a commonly cited reason to deload early).
//  3. Volume ramp: last full week well above the recent average (rapid load increases).
import { zoneForReps, setReps } from './deload.js';

const DAY = 86400000;
export const weekStart = (d) => { // Monday 00:00 UTC
  const t = new Date(d); const day = (t.getUTCDay() + 6) % 7;
  return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - day);
};
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const epley = (w, r) => w * (1 + r / 30);
const working = (s) => s.type !== 'warmup' && Number.isFinite(s.weight_kg) && s.weight_kg > 0 && Number.isFinite(s.reps) && s.reps > 0;

export function weeklySummary(workouts) {
  const weeks = new Map();
  for (const w of workouts) {
    const k = weekStart(w.start_time);
    const wk = weeks.get(k) ?? { start: k, volume: 0, sessions: 0, e1rm: new Map() };
    wk.sessions++;
    for (const ex of w.exercises ?? []) for (const s of ex.sets ?? []) {
      if (!working(s)) continue;
      wk.volume += s.weight_kg * s.reps;
      if (s.reps <= 12) {
        const id = ex.exercise_template_id ?? ex.title;
        wk.e1rm.set(id, Math.max(wk.e1rm.get(id) ?? 0, epley(s.weight_kg, s.reps)));
      }
    }
    weeks.set(k, wk);
  }
  if (!weeks.size) return [];
  // fill empty weeks (volume 0) between first and last
  const keys = [...weeks.keys()].sort((a, b) => a - b);
  const out = [];
  for (let t = keys[0]; t <= keys[keys.length - 1]; t += 7 * DAY) out.push(weeks.get(t) ?? { start: t, volume: 0, sessions: 0, e1rm: new Map() });
  return out;
}

// A deload week: much lighter than the preceding 3 weeks (<= 65%), after real training.
export function detectDeloads(weeks) {
  const idx = [];
  for (let i = 3; i < weeks.length; i++) {
    const prev = mean(weeks.slice(i - 3, i).map((w) => w.volume));
    if (prev > 0 && weeks[i].volume <= 0.65 * prev) idx.push(i);
  }
  return idx;
}

export function inferWeightStep(workouts) {
  const ws = workouts.flatMap((w) => (w.exercises ?? []).flatMap((e) => e.sets ?? [])).filter(working).map((s) => s.weight_kg);
  if (!ws.length) return 2.5;
  for (const step of [5, 2.5, 1.25, 1]) if (ws.filter((w) => Math.abs(w / step - Math.round(w / step)) < 1e-6).length / ws.length >= 0.9) return step;
  return 1;
}

// Per-exercise loading increment: barbells load in 2.5/5, cable stacks in odd steps.
export function inferWeightSteps(workouts) {
  const byEx = new Map();
  for (const w of workouts) for (const ex of w.exercises ?? []) for (const s of ex.sets ?? []) {
    if (!working(s)) continue;
    const id = ex.exercise_template_id ?? ex.title;
    (byEx.get(id) ?? byEx.set(id, []).get(id)).push(s.weight_kg);
  }
  const fits = (w, step) => Math.abs(w - Math.round(w / step) * step) <= 0.02;
  return Object.fromEntries([...byEx].map(([id, ws]) => {
    const step = [5, 2.5, 1.25, 0.625].find((st) => ws.filter((w) => fits(w, st)).length / ws.length >= 0.9) ?? 1;
    return [id, step];
  }));
}

// Median working reps per exercise over the last ~8 weeks -> personal zone per exercise.
export function personalZones(workouts, now = Date.now()) {
  const reps = new Map();
  for (const w of workouts) {
    if (now - Date.parse(w.start_time) > 56 * DAY) continue;
    for (const ex of w.exercises ?? []) for (const s of ex.sets ?? []) {
      if (s.type === 'warmup') continue;
      const r = setReps(s); if (r == null) continue;
      const id = ex.exercise_template_id ?? ex.title;
      (reps.get(id) ?? reps.set(id, []).get(id)).push(r);
    }
  }
  return Object.fromEntries([...reps].map(([id, r]) => [id, zoneForReps(median(r))]));
}

/**
 * @param {import('./types.js').Workout[]} workouts  Hevy GET /v1/workouts shape
 * @param {number} [now]  epoch ms (injectable for tests/backtests)
 * @returns {import('./types.js').Analysis}
 */
export function analyze(workouts, now = Date.now()) {
  const weeks = weeklySummary(workouts);
  const thisWeek = weekStart(now);
  const full = weeks.filter((w) => w.start < thisWeek); // completed weeks only
  const reasons = []; let score = 0;

  if (full.length < 4) return { due: false, score: 0, preset: null, reasons: ['Need at least 4 weeks of history to personalise.'], weightStep: inferWeightStep(workouts), zones: personalZones(workouts, now) };

  const deloads = detectDeloads(full);
  const lastDeload = deloads.length ? deloads[deloads.length - 1] : -1;
  const weeksSince = full.length - 1 - lastDeload; // loading weeks since (or since start)
  const gaps = deloads.slice(1).map((d, i) => d - deloads[i]);
  const typical = Math.min(8, Math.max(4, Math.round(median(gaps) ?? 6)));
  const trained = full.slice(lastDeload + 1).filter((w) => w.sessions > 0).length;

  if (weeksSince >= typical) { score += 2; reasons.push(`${weeksSince} weeks since your last deload; your usual block is ~${typical}.`); }
  else if (weeksSince >= typical - 1) { score += 1; reasons.push(`${weeksSince} weeks into a ~${typical}-week block; a deload is coming up.`); }
  else reasons.push(`${weeksSince} weeks into a ~${typical}-week block.`);
  if (weeksSince >= 8) { score += 1; reasons.push('Over 8 weeks without a deload.'); }

  // regression: compare best e1RM in last 3 full weeks vs the 3 before, per exercise
  const recent = full.slice(-3), before = full.slice(-6, -3);
  const best = (ws) => { const m = new Map(); for (const w of ws) for (const [id, v] of w.e1rm) m.set(id, Math.max(m.get(id) ?? 0, v)); return m; };
  const a = best(recent), b = best(before);
  const shared = [...a.keys()].filter((id) => b.has(id));
  if (shared.length >= 3) {
    const down = shared.filter((id) => a.get(id) < 0.98 * b.get(id)).length;
    const share = down / shared.length;
    if (share >= 0.4) { score += 2; reasons.push(`Estimated strength is down on ${down} of ${shared.length} lifts.`); }
    else if (share >= 0.25) { score += 1; reasons.push(`Estimated strength dipped on ${down} of ${shared.length} lifts.`); }
  }

  const lastVol = full[full.length - 1].volume;
  const base = mean(full.slice(-5, -1).map((w) => w.volume));
  if (base > 0 && lastVol > 1.15 * base) { score += 1; reasons.push(`Last week's volume was ${Math.round((lastVol / base - 1) * 100)}% above your recent average.`); }

  const preset = score <= 1 ? null : score === 2 ? 'light' : score <= 4 ? 'standard' : 'deep';
  return { due: preset !== null, score, preset, typicalBlock: typical, weeksSince, trainingWeeks: trained, reasons, weightStep: inferWeightStep(workouts), weightSteps: inferWeightSteps(workouts), zones: personalZones(workouts, now) };
}
