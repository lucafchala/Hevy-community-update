// Weekly series for charting: volume, sessions, a relative strength index and deload flags.
import { weeklySummary, detectDeloads, weekStart, currentPeriod } from './auto.js';

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/**
 * @param {import('./types.js').Workout[]} workouts
 * @returns {{start:number, volume:number, sessions:number, strength:number|null, deload:boolean, partial:boolean}[]}
 */
export function buildSeries(workouts, now = Date.now(), opts = {}) {
  const weeks = currentPeriod(weeklySummary(workouts)); // skip history before a long break
  const cur = weekStart(now);
  const full = weeks.filter((w) => w.start < cur);
  const deloads = new Set(detectDeloads(full, opts.marks));

  // per-exercise baseline = median weekly best e1RM; index = mean(e1rm / baseline) of lifts trained that week
  const per = new Map();
  for (const w of weeks) for (const [id, v] of w.e1rm) (per.get(id) ?? per.set(id, []).get(id)).push(v);
  const base = new Map([...per].filter(([, v]) => v.length >= 3).map(([id, v]) => [id, median(v)]));

  return weeks.map((w, i) => {
    const r = [...w.e1rm].filter(([id]) => base.has(id)).map(([id, v]) => v / base.get(id));
    return { start: w.start, volume: w.volume, sessions: w.sessions,
      strength: r.length >= 2 ? r.reduce((a, b) => a + b, 0) / r.length : null,
      deload: deloads.has(i), partial: w.start >= cur };
  });
}
