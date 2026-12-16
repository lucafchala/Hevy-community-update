// Hevy Deload Planner - core logic (no dependencies, works in browser and Node).
//
// Idea: a deload should match how the lifter actually trains.
//   - Low-rep (strength) work: keep reps, only reduce the weight.
//   - Moderate-rep work: trim weight a little and reps a little.
//   - High-rep work: trim weight less, cut reps more (the reps are what is fatiguing).
//
// Evidence the ratios are anchored to (verified against abstracts; see README for caveats):
//   * Bell et al. 2023, Sports Med Open - Delphi consensus defining a deload as a period of reduced
//     training stress to mitigate fatigue and enhance preparedness for later training.
//   * Bosquet et al. 2007, Med Sci Sports Exerc - tapering meta-analysis: best results from a
//     ~41-60% volume reduction with intensity and frequency unchanged (mostly endurance athletes).
//   * Bickel et al. 2011; Spiering et al. 2021 - strength is maintained through large volume cuts
//     as long as intensity (load) stays high; hence low-rep work keeps its reps.
//   * Coleman et al. 2024, PeerJ - a one-week deload did not change hypertrophy or power, but the
//     continuously training group gained more lower-body strength. Keep deloads short.
//   * Schoenfeld et al. 2017, J Strength Cond Res - hypertrophy is similar across loads (<=60% vs
//     >60% 1RM); max strength favours heavy loads. So high-rep work can drop load and reps freely,
//     while low-rep work keeps reps and a smaller load drop.

export const ZONES = {
  strength: { label: 'Strength (1-5 reps)', max: 5 },
  moderate: { label: 'Moderate (6-12 reps)', max: 12 },
  high: { label: 'High rep (13+ reps)', max: Infinity },
};

// weight / reps are multipliers applied to the normal prescription.
export const PRESETS = {
  light: {
    label: 'Light',
    blurb: 'Short fatigue dip, e.g. 4-5 week blocks that still feel good.',
    sets: 0.8,
    strength: { weight: 0.9, reps: 1 },
    moderate: { weight: 0.9, reps: 0.9 },
    high: { weight: 0.95, reps: 0.85 },
  },
  standard: {
    label: 'Standard (recommended)',
    blurb: 'Default for a scheduled deload after ~6 weeks of hard training.',
    sets: 0.67,
    strength: { weight: 0.85, reps: 1 },
    moderate: { weight: 0.9, reps: 0.8 },
    high: { weight: 0.9, reps: 0.7 },
  },
  deep: {
    label: 'Deep',
    blurb: 'Accumulated fatigue, poor recovery, or returning from a rough patch.',
    sets: 0.5,
    strength: { weight: 0.8, reps: 1 },
    moderate: { weight: 0.85, reps: 0.7 },
    high: { weight: 0.85, reps: 0.6 },
  },
};

/**
 * A personal profile: one set of multipliers for every lift, chosen by the user instead of by rep zone.
 * @param {{weight?: number, reps?: number, sets?: number, zones?: Record<string, {weight?: number, reps?: number}>}} c
 *   multipliers; each is clamped to a sane range. `zones` overrides weight/reps per rep range
 */
export function customPreset(c = {}) {
  const f = (v, lo, d) => (Number.isFinite(v) ? Math.min(1, Math.max(lo, v)) : d);
  const weight = f(c.weight, 0.5, 0.9), reps = f(c.reps, 0.4, 0.9), sets = f(c.sets, 0.2, 0.67);
  // optional per-zone cuts (c.zones.strength = {weight, reps}); a zone left out uses the profile-wide cut
  const zone = (k) => ({ weight: f(c.zones?.[k]?.weight, 0.5, weight), reps: f(c.zones?.[k]?.reps, 0.4, reps) });
  return { label: 'Custom', sets, strength: zone('strength'), moderate: zone('moderate'), high: zone('high') };
}

export function zoneForReps(reps) {
  if (reps <= ZONES.strength.max) return 'strength';
  if (reps <= ZONES.moderate.max) return 'moderate';
  return 'high';
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Reps for a set: explicit reps, else midpoint of the rep range, else null.
export function setReps(set) {
  if (Number.isFinite(set.reps)) return set.reps;
  const r = set.rep_range;
  if (r && Number.isFinite(r.start) && Number.isFinite(r.end)) return (r.start + r.end) / 2;
  return null;
}

const isWorking = (s) => s.type !== 'warmup';

export function classifyExercise(exercise) {
  const reps = exercise.sets.filter(isWorking).map(setReps).filter((r) => r !== null);
  if (!reps.length) return null; // time/distance based: leave alone
  return zoneForReps(median(reps));
}

export function roundToStep(value, step) {
  if (!step) return value;
  const out = Math.round(value / step) * step;
  return Math.round(out * 1000) / 1000;
}

function scaleRepRange(range, ratio) {
  if (!range) return range;
  const scale = (v) => (Number.isFinite(v) ? Math.max(1, Math.round(v * ratio)) : v);
  return { start: scale(range.start), end: scale(range.end) };
}

// Keep the first N working sets (freshest, usually heaviest); never go below 2 sets when there were 2+.
export function reducedSetCount(n, ratio) {
  if (n <= 1) return n;
  return Math.min(n, Math.max(2, Math.round(n * ratio)));
}

// Returns a new routine exercise list with deload applied (input is not mutated).
// opts: { preset, weightStep (kg), stepOverrides, zoneOverrides, reduceSets: bool }
// reduceSets also drops trailing working sets (preset.sets ratio); weight/rep ratios are unchanged.
/**
 * @param {import('./types.js').Exercise[]} exercises
 * @param {{preset?: import('./types.js').PresetKey, weightStep?: number, stepOverrides?: Record<string, number>,
 *   zoneOverrides?: Record<string, import('./types.js').Zone>, reduceSets?: boolean}} [opts]
 * @returns {(import('./types.js').Exercise & {deload: {zone: string|null, weight: number, reps: number, sets: number}})[]}
 */
export function deloadExercises(exercises, opts = {}) {
  const preset = opts.custom ? customPreset(opts.custom) : PRESETS[opts.preset ?? 'standard'];
  if (!preset) throw new Error(`Unknown preset: ${opts.preset}`);
  if (opts.custom) opts = { ...opts, reduceSets: true }; // the profile's sets slider is the volume cut (100% = keep every set)
  const step = opts.weightStep ?? 2.5;

  return exercises.map((ex) => {
    // personal override (from workout history) wins over the routine's own reps
    const zone = classifyExercise(ex) && (opts.zoneOverrides?.[ex.exercise_template_id] ?? classifyExercise(ex));
    if (!zone) return { ...structuredClone(ex), deload: { zone: null, weight: 1, reps: 1 } };
    const { weight, reps } = preset[zone];
    const exStep = opts.stepOverrides?.[ex.exercise_template_id] ?? step;

    const sets = ex.sets.map((s) => {
      const copy = structuredClone(s);
      if (!isWorking(s)) return copy; // warm-ups untouched
      if (Number.isFinite(copy.weight_kg)) {
        const scaled = roundToStep(copy.weight_kg * weight, exStep);
        // never round a loaded set up to the original or down to zero
        copy.weight_kg = copy.weight_kg > 0 ? Math.min(Math.max(scaled, exStep), copy.weight_kg) : copy.weight_kg;
      }
      if (reps !== 1) {
        if (Number.isFinite(copy.reps)) copy.reps = Math.max(1, Math.round(copy.reps * reps));
        copy.rep_range = scaleRepRange(copy.rep_range, reps);
      }
      return copy;
    });
    let outSets = sets;
    if (opts.reduceSets) {
      const keep = reducedSetCount(sets.filter(isWorking).length, preset.sets);
      let seen = 0;
      outSets = sets.filter((s) => !isWorking(s) || ++seen <= keep);
      outSets.forEach((s, i) => { if ('index' in s) s.index = i; });
    }
    return { ...structuredClone(ex), sets: outSets, deload: { zone, weight, reps, sets: opts.reduceSets ? preset.sets : 1 } };
  });
}

/**
 * "Return week": the week after a deload. Original sets and reps, weight at `ratio` (default 95%) of the
 * pre-deload load, then resume normal progression. Heuristic: no study prescribes this restart load.
 * @param {import('./types.js').Exercise[]} exercises  the ORIGINAL (pre-deload) routine
 */
export function returnExercises(exercises, opts = {}) {
  const ratio = opts.ratio ?? 0.95, step = opts.weightStep ?? 2.5;
  return exercises.map((ex) => {
    const exStep = opts.stepOverrides?.[ex.exercise_template_id] ?? step;
    const sets = ex.sets.map((s) => {
      const copy = structuredClone(s);
      if (isWorking(s) && Number.isFinite(copy.weight_kg) && copy.weight_kg > 0) {
        copy.weight_kg = Math.min(Math.max(roundToStep(copy.weight_kg * ratio, exStep), exStep), copy.weight_kg);
      }
      return copy;
    });
    return { ...structuredClone(ex), sets, deload: { zone: classifyExercise(ex), weight: ratio, reps: 1, sets: 1 } };
  });
}

/**
 * Body for POST /v1/routines. Strips response-only fields.
 * @param {{title: string, folder_id?: number|null, notes?: string|null}} routine
 * @param {{title?: string, folderId?: number|null, notes?: string}} [extra]  overrides for title/folder/notes
 */
// Hevy returns some rep ranges with one open end ({start:null,end:12}) but only accepts two whole numbers when creating a routine.
export function cleanRepRange(r) {
  if (!r) return null;
  const a = Number.isFinite(r.start) ? Math.round(r.start) : null;
  const b = Number.isFinite(r.end) ? Math.round(r.end) : null;
  if (a === null && b === null) return null;
  const start = a ?? b, end = b ?? a;
  return { start: Math.min(start, end), end: Math.max(start, end) };
}

export function toCreateRoutineBody(routine, exercises, presetKey, extra = {}) {
  return {
    routine: {
      title: extra.title ?? `${routine.title} - Deload (${(PRESETS[presetKey]?.label ?? 'Custom').split(' ')[0]})`,
      folder_id: extra.folderId ?? routine.folder_id ?? null,
      notes: extra.notes ?? `Deload week. Weights/reps scaled by training zone. ${routine.notes ?? ''}`.trim(),
      exercises: exercises.map((ex) => ({
        exercise_template_id: ex.exercise_template_id,
        superset_id: ex.superset_id ?? null,
        rest_seconds: ex.rest_seconds ?? null,
        notes: ex.notes ?? null,
        sets: ex.sets.map((s) => ({
          type: s.type,
          weight_kg: s.weight_kg ?? null,
          reps: Number.isFinite(s.reps) ? Math.round(s.reps) : null,
          distance_meters: s.distance_meters ?? null,
          duration_seconds: s.duration_seconds ?? null,
          custom_metric: s.custom_metric ?? null,
          rep_range: cleanRepRange(s.rep_range),
        })),
      })),
    },
  };
}
