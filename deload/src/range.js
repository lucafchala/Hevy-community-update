// Time range for the analysis: only workouts from the last N months feed the verdict, chart and plan personalisation.

/** Choices in months; 0 = all time. */
export const RANGES = [1, 3, 6, 12, 24, 36, 0];
export const DEFAULT_RANGE = 6;

/**
 * @template {{start_time?: string}} W
 * @param {W[]} workouts
 * @param {number} months  0 (or invalid) = all time
 * @param {number} [now]
 * @returns {W[]}
 */
export function scopeWorkouts(workouts, months, now = Date.now()) {
  if (!months || !RANGES.includes(months)) return workouts;
  const d = new Date(now); d.setMonth(d.getMonth() - months);
  const cut = d.getTime();
  return workouts.filter((w) => Date.parse(w.start_time) >= cut);
}
