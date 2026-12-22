// Auto-deload: reads Hevy workout history (GET /v1/workouts shape) and recommends
// whether to deload, which preset, and personal settings (rep zones, plate steps).
//
// Signals (each is a heuristic, not a diagnosis):
//  1. Weeks of continuous loading since the last deload, vs YOUR usual block length
//     (default 6 weeks, clamped to 4-8; block length is individual, so it is learned from your history).
//  2. Performance regression: share of exercises whose estimated 1RM fell recently.
//  3. Effort drift: average RPE on the same lifts rising between two windows.
//  4. Volume ramp: last full week well above the recent average.
//
// A "deload week" is, in priority order: marked by the user, labelled in the workout title/notes
// ("deload", "descarga"...), or detected from a volume drop (<= 65% of the previous 3 weeks, so a week off counts too).
import { zoneForReps, setReps } from './deload.js';
import { LB } from './units.js';

const DAY = 86400000;
// The Monday of the person's own week (local calendar), as a key: that date at 00:00 UTC. In UTC days, a Sunday 21:30 session
// in Brazil counted in the next week. Keys stay whole weeks apart across DST and match the marks already saved.
// To show one as a date, format it with timeZone 'UTC'.
export const weekStart = (d) => {
  const t = new Date(d); const day = (t.getDay() + 6) % 7;
  return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate() - day);
};
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const epley = (w, r) => w * (1 + r / 30);
const working = (s) => s.type !== 'warmup' && Number.isFinite(s.weight_kg) && s.weight_kg > 0 && Number.isFinite(s.reps) && s.reps > 0;

const DELOAD_RE = /deload|descarga|descarreg|semana leve/i;
export const isLabelledDeload = (w) => DELOAD_RE.test(w.title ?? '') || DELOAD_RE.test(w.description ?? '') || (w.exercises ?? []).some((e) => DELOAD_RE.test(e.notes ?? ''));

const emptyWeek = (start) => ({ start, volume: 0, sessions: 0, labelled: 0, e1rm: new Map(), rpe: new Map() });

export function weeklySummary(workouts) {
  const weeks = new Map();
  for (const w of workouts) {
    const k = weekStart(w.start_time);
    const wk = weeks.get(k) ?? emptyWeek(k);
    wk.sessions++;
    if (isLabelledDeload(w)) wk.labelled++;
    for (const ex of w.exercises ?? []) for (const s of ex.sets ?? []) {
      const id = ex.exercise_template_id ?? ex.title;
      if (s.type !== 'warmup' && Number.isFinite(s.rpe)) (wk.rpe.get(id) ?? wk.rpe.set(id, []).get(id)).push(s.rpe);
      if (!working(s)) continue;
      wk.volume += s.weight_kg * s.reps;
      if (s.reps <= 12) wk.e1rm.set(id, Math.max(wk.e1rm.get(id) ?? 0, epley(s.weight_kg, s.reps)));
    }
    weeks.set(k, wk);
  }
  if (!weeks.size) return [];
  const keys = [...weeks.keys()].sort((a, b) => a - b); // fill empty weeks (volume 0) between first and last
  const out = [];
  for (let t = keys[0]; t <= keys[keys.length - 1]; t += 7 * DAY) out.push(weeks.get(t) ?? emptyWeek(t));
  return out;
}

/**
 * The current training period: weeks after the last long break (3+ empty weeks in a row, followed by training).
 * Old history before a break says nothing about today's block, and the empty weeks would look like "deloads".
 * A break at the very end (not training right now) is kept as is.
 * @template {{sessions:number}} W
 * @param {W[]} weeks
 * @param {number} [minBreak]
 * @returns {W[]}
 */
export function splitPeriods(weeks, minBreak = 3) {
  const out = []; let from = 0, run = 0;
  weeks.forEach((w, i) => {
    if (w.sessions === 0) { run++; return; }
    if (run >= minBreak) { if (i - run > from) out.push([from, i - run]); from = i; }
    run = 0;
  });
  out.push([from, weeks.length]);
  return out;
}

export function currentPeriod(weeks, minBreak = 3) {
  let start = 0, run = 0;
  weeks.forEach((w, i) => {
    if (w.sessions === 0) { run++; return; }
    if (run >= minBreak) start = i;
    run = 0;
  });
  return weeks.slice(start);
}

/**
 * Indexes (into `weeks`) of deload weeks.
 * @param {{add?: number[], remove?: number[]}} [marks]  week-start timestamps the user marked / unmarked
 */
export function detectDeloads(weeks, marks = {}) {
  const add = new Set(marks.add ?? []), remove = new Set(marks.remove ?? []);
  const idx = [], flagged = new Set();
  weeks.forEach((w, i) => {
    if (remove.has(w.start)) return;
    let hit = add.has(w.start) || (w.sessions > 0 && w.labelled / w.sessions >= 0.5);
    if (!hit) {
      // baseline = median volume of the last 4 *loading* weeks (trained, not already a deload), so an earlier
      // deload or week off does not drag it down
      const base = median(weeks.slice(0, i).filter((x, j) => x.sessions > 0 && !flagged.has(j)).slice(-4).map((x) => x.volume));
      if (base > 0 && weeks.slice(0, i).filter((x) => x.sessions > 0).length >= 3 && w.volume <= 0.65 * base) {
        // a deload is a dip you come back from: volume is back to >=75% of baseline within 3 weeks.
        // A drop that never recovers is a layoff, not a deload. With <3 weeks after it we cannot tell yet, so count it.
        const after = weeks.slice(i + 1, i + 4);
        hit = after.length < 3 || after.some((x) => x.volume >= 0.75 * base);
      }
    }
    if (hit) { idx.push(i); flagged.add(i); }
  });
  return idx;
}

const STEP_CANDIDATES = [5, 2.5, 1.25, 0.625, 5 * LB, 2.5 * LB, 1.25 * LB]; // kg increments, then lb increments
const fits = (w, step) => Math.abs(w - Math.round(w / step) * step) <= 0.02;

export function inferWeightStep(workouts) {
  const ws = workouts.flatMap((w) => (w.exercises ?? []).flatMap((e) => e.sets ?? [])).filter(working).map((s) => s.weight_kg);
  if (!ws.length) return 2.5;
  return STEP_CANDIDATES.find((st) => ws.filter((w) => fits(w, st)).length / ws.length >= 0.9) ?? 1;
}

// Per-exercise loading increment: barbells load in 2.5/5 (or 5 lb), cable stacks in odd steps.
export function inferWeightSteps(workouts) {
  const byEx = new Map();
  for (const w of workouts) for (const ex of w.exercises ?? []) for (const s of ex.sets ?? []) {
    if (!working(s)) continue;
    const id = ex.exercise_template_id ?? ex.title;
    (byEx.get(id) ?? byEx.set(id, []).get(id)).push(s.weight_kg);
  }
  return Object.fromEntries([...byEx].map(([id, ws]) => [id, STEP_CANDIDATES.find((st) => ws.filter((w) => fits(w, st)).length / ws.length >= 0.9) ?? 1]));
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

const best = (ws) => { const m = new Map(); for (const w of ws) for (const [id, v] of w.e1rm) m.set(id, Math.max(m.get(id) ?? 0, v)); return m; };
const rpeOf = (ws, id) => { const v = ws.flatMap((w) => w.rpe.get(id) ?? []); return v.length >= 4 ? mean(v) : null; };
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * @param {import('./types.js').Workout[]} workouts  Hevy GET /v1/workouts shape
 * @param {number} [now]  epoch ms (injectable for tests/backtests)
 * @param {{marks?: {add?: number[], remove?: number[]}}} [opts]
 * @returns {import('./types.js').Analysis}
 */
export function analyze(workouts, now = Date.now(), opts = {}) {
  const weeks = currentPeriod(weeklySummary(workouts));
  const thisWeek = weekStart(now);
  const full = weeks.filter((w) => w.start < thisWeek); // completed weeks only
  const common = { weightStep: inferWeightStep(workouts), weightSteps: inferWeightSteps(workouts), zones: personalZones(workouts, now) };
  const reasons = [], items = []; let score = 0;
  const why = (code, params, text) => { items.push({ code, ...params }); reasons.push(text); };
  const wk = (n) => `${n} ${n === 1 ? 'week' : 'weeks'}`;

  if (full.length < 4) {
    why('need_history', {}, 'Need at least 4 weeks of history to personalise.');
    return { due: false, score: 0, preset: null, reasons, reasonItems: items, deloadWeeks: [], ...common };
  }

  const deloads = detectDeloads(full, opts.marks);
  // Weeks off since the last workout: the history ends there, so they are not in `full` yet. They are rest, exactly as they
  // will count once the next workout is logged; without them someone two weeks into a break was told a deload is due.
  for (let s = full[full.length - 1].start + 7 * DAY; s < thisWeek; s += 7 * DAY) {
    deloads.push(full.length); full.push(emptyWeek(s));
  }
  const isDeload = new Set(deloads);
  const lastDeload = deloads.length ? deloads[deloads.length - 1] : -1;
  const weeksSince = full.length - 1 - lastDeload; // loading weeks since (or since start)
  // usual block = median of your last few block lengths (gaps under 3 weeks are clusters of marks / consecutive off weeks)
  const gaps = deloads.slice(1).map((d, i) => d - deloads[i]).filter((g) => g >= 3).slice(-4);
  const typical = Math.min(8, Math.max(4, Math.round(median(gaps) ?? 6)));
  const trained = full.slice(lastDeload + 1).filter((w) => w.sessions > 0).length;

  if (weeksSince >= typical) { score += 2; why('block_over', { n: weeksSince, typical }, `${wk(weeksSince)} since your last deload; your usual block is ~${typical}.`); }
  else if (weeksSince >= typical - 1) { score += 1; why('block_soon', { n: weeksSince, typical }, `${wk(weeksSince)} into a ~${typical}-week block; a deload is coming up.`); }
  else why('block_ok', { n: weeksSince, typical }, `${wk(weeksSince)} into a ~${typical}-week block.`);
  if (weeksSince >= 8) { score += 1; why('long_block', {}, 'Over 8 weeks without a deload.'); }

  // windows of loading weeks only (deload weeks have artificially low loads/RPE)
  const loading = full.filter((_, i) => !isDeload.has(i)).slice(-6);
  const recent = loading.slice(-3), before = loading.slice(-6, -3);
  // Until 3 loading weeks have passed since the last deload (or week off), `recent` still holds the tired weeks from before it:
  // counting them told people who had just deloaded, as advised, to deload again.
  const fresh = weeksSince >= recent.length;

  // noise guard: a lift only counts if it was trained in at least 2 different weeks of each window
  const freq = (ws, id) => ws.filter((w) => w.e1rm.has(id)).length;
  const a = best(recent), b = best(before);
  const shared = [...a.keys()].filter((id) => b.has(id) && freq(recent, id) >= 2 && freq(before, id) >= 2);
  if (fresh && shared.length >= 3) {
    const down = shared.filter((id) => a.get(id) < 0.98 * b.get(id)).length, share = down / shared.length;
    if (share >= 0.4) { score += 2; why('strength_down', { down, total: shared.length }, `Estimated strength is down on ${down} of ${shared.length} lifts.`); }
    else if (share >= 0.25) { score += 1; why('strength_dip', { down, total: shared.length }, `Estimated strength dipped on ${down} of ${shared.length} lifts.`); }
  }

  // effort drift: same lifts, same-ish loading, but RPE higher
  const diffs = [...new Set([...recent, ...before].flatMap((w) => [...w.rpe.keys()]))]
    .map((id) => [rpeOf(recent, id), rpeOf(before, id)]).filter(([x, y]) => x != null && y != null).map(([x, y]) => x - y);
  if (fresh && diffs.length >= 3) {
    const shift = r1(mean(diffs));
    if (shift >= 1) { score += 2; why('rpe_up', { shift }, `Effort is up ${shift} RPE points on the same lifts (sets are closer to failure).`); }
    else if (shift >= 0.5) { score += 1; why('rpe_rise', { shift }, `Effort crept up ${shift} RPE points on the same lifts.`); }
  }

  const lastVol = full[full.length - 1].volume;
  const prior = full.slice(0, -1).filter((w, j) => w.sessions > 0 && !isDeload.has(j)).slice(-4);
  const base = prior.length >= 3 ? mean(prior.map((w) => w.volume)) : 0;
  if (!isDeload.has(full.length - 1) && base > 0 && lastVol > 1.15 * base) { const pct = Math.round((lastVol / base - 1) * 100); score += 1; why('volume_ramp', { pct }, `Last week's volume was ${pct}% above your recent average.`); }

  const preset = score <= 1 ? null : score <= 2 ? 'light' : score <= 5 ? 'standard' : 'deep';
  return { due: preset !== null, score, preset, typicalBlock: typical, weeksSince, trainingWeeks: trained, reasons, reasonItems: items, deloadWeeks: deloads.map((i) => full[i].start), ...common };
}
