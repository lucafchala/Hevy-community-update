// "What would the auto-deload have said?" Replays the analysis at the start of each past week,
// using only the workouts that existed at that time.
import { analyze, weekStart } from './auto.js';

const WEEK = 7 * 86400000;

/**
 * @param {import('./types.js').Workout[]} workouts
 * @returns {{weekStart:number, due:boolean, preset:string|null, score:number, weeksSince?:number, reason:string}[]}
 */
export function backtest(workouts, now = Date.now(), maxWeeks = 16, opts = {}) {
  if (!workouts.length) return [];
  const first = Math.min(...workouts.map((w) => Date.parse(w.start_time)));
  const rows = [];
  for (let t = weekStart(now) - (maxWeeks - 1) * WEEK; t <= weekStart(now); t += WEEK) {
    const asOf = t + 2 * 86400000; // Wednesday of that week: Mon/Tue sessions count, earlier weeks are complete
    if (t < weekStart(first) + 4 * WEEK) continue; // need 4 weeks of history
    const past = workouts.filter((w) => Date.parse(w.start_time) <= asOf);
    const r = analyze(past, asOf, opts);
    rows.push({ weekStart: t, due: r.due, preset: r.preset, score: r.score, weeksSince: r.weeksSince, reason: r.reasons[0] });
  }
  return rows;
}
