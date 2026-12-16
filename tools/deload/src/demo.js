// Deterministic synthetic history so anyone (e.g. a judge without a Hevy Pro key) can try the tool.
// 16 full weeks + current week; deloads in weeks 4 and 10; last 3 weeks stall, so a deload is due.
import { weekStart } from './auto.js';

const DAY = 86400000;
const LIFTS = {
  bench: { title: 'Bench Press (Barbell)', w: 80, reps: 5, inc: 1.0 },
  squat: { title: 'Squat (Barbell)', w: 110, reps: 5, inc: 1.0 },
  row: { title: 'Seated Row (Cable)', w: 60, reps: 10, inc: 1.2 },
  curl: { title: 'Bicep Curl (Dumbbell)', w: 14, reps: 15, inc: 1.0 },
};
const round = (v, st) => Math.round(v / st) * st;

export function demoWorkouts(now = Date.now()) {
  const start = weekStart(now) - 16 * 7 * DAY;
  const out = [];
  for (let wk = 0; wk < 16; wk++) {
    const deload = wk === 3 || wk === 9;
    const stall = wk >= 13;
    for (const [di, ids] of [[0, ['bench', 'row', 'curl']], [1, ['squat', 'row']], [3, ['bench', 'curl']], [4, ['squat', 'row', 'curl']]]) {
      const exercises = ids.map((id) => {
        const L = LIFTS[id];
        const prog = Math.pow(1 + L.inc / 100, wk - (wk > 9 ? 4 : wk > 3 ? 2 : 0)) * (stall ? 0.96 : 1);
        const base = L.w * prog;
        const w = round(deload ? base * 0.85 : base, id === 'curl' ? 1 : 2.5);
        const n = deload ? 2 : 4;
        return { exercise_template_id: id, title: L.title, sets: Array.from({ length: n }, (_, i) => ({ type: 'normal', rpe: deload ? 6 : (stall ? 9.5 : 8) + (i > 1 ? 0.5 : 0), weight_kg: w, reps: deload ? L.reps : Math.max(L.reps - (i > 1 ? 1 : 0), 3) })) };
      });
      out.push({ id: `demo-${wk}-${di}`, title: `Demo day ${di + 1}`, start_time: new Date(start + (wk * 7 + di) * DAY + 18 * 3600000).toISOString(), exercises });
    }
  }
  return out.sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
}

// Demo routines in a folder ("program") plus one loose routine, so the program picker and day tabs can be tried too.
const R = (id, title, folder_id, ids) => ({
  id, title, folder_id,
  exercises: ids.map((k) => {
    const L = LIFTS[k], work = round(L.w * 1.1, k === 'curl' ? 1 : 2.5);
    const sets = Array.from({ length: k === 'curl' ? 3 : 4 }, () => (k === 'curl'
      ? { type: 'normal', weight_kg: work, reps: null, rep_range: { start: 12, end: 15 } }
      : { type: 'normal', weight_kg: work, reps: L.reps }));
    return { exercise_template_id: k, title: L.title, sets: [{ type: 'warmup', weight_kg: round(work * 0.5, 2.5), reps: 8 }, ...sets] };
  }),
});
export const demoFolders = () => [{ id: 'demo-ul', title: 'Upper / Lower' }];
export const demoRoutines = () => [
  R('r1', 'Upper A', 'demo-ul', ['bench', 'row', 'curl']),
  R('r2', 'Lower', 'demo-ul', ['squat', 'row']),
  R('r3', 'Upper B', 'demo-ul', ['bench', 'curl']),
  R('r4', 'Full body', null, ['squat', 'bench', 'row']),
];
