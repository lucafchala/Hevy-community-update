// Pure helpers for the guided flow: group routines into "programs" (Hevy folders) and summarise sets for display.
import { setReps } from './deload.js';

const working = (sets) => (sets ?? []).filter((s) => s.type !== 'warmup');
const sameSet = (a, b) => a.weight_kg === b.weight_kg && a.reps === b.reps
  && a.rep_range?.start === b.rep_range?.start && a.rep_range?.end === b.rep_range?.end;

/** Working sets collapsed into runs of identical sets: [{n, weight_kg, reps, rep_range}]. */
export function summarizeSets(sets) {
  const out = [];
  for (const s of working(sets)) {
    const last = out[out.length - 1];
    if (last && sameSet(last, s)) last.n++;
    else out.push({ n: 1, weight_kg: s.weight_kg ?? null, reps: s.reps ?? null, rep_range: s.rep_range ?? null });
  }
  return out;
}

export function repsText(g) {
  if (g.reps != null) return String(g.reps);
  const r = g.rep_range;
  if (!r || (r.start == null && r.end == null)) return '–';
  return r.start != null && r.end != null && r.start !== r.end ? `${r.start}–${r.end}` : String(r.end ?? r.start);
}

/** "4 × 5 @ 80 kg · 2 × 8 @ 60 kg"; fmtW formats a kg value (null = bodyweight). */
export const setsText = (sets, fmtW) => summarizeSets(sets).map((g) => `${g.n} × ${repsText(g)} @ ${fmtW(g.weight_kg)}`).join(' · ') || '—';

/** How an exercise changes: top-set weight as a rounded percent (null if unknown) and the change in set count. */
export function exerciseDelta(before, after) {
  const top = (sets) => Math.max(0, ...working(sets).map((s) => s.weight_kg ?? 0));
  const b = top(before), a = top(after);
  return { weightPct: b > 0 && a > 0 ? Math.round((a / b - 1) * 100) : null, sets: working(after).length - working(before).length };
}

/**
 * Programs the user can pick: one per Hevy folder (in the folder order given), then routines without a folder,
 * then recent workouts. Folders named in `skipTitles` (the one this tool writes deloads into) are left out.
 * A folder id with no known name (folder lookup failed) still groups its routines, with name = null.
 * @returns {{id:string, kind:'folder'|'loose'|'recent', name:string|null, items:object[]}[]}
 */
export function groupPrograms(templates, folders = [], skipTitles = []) {
  const routines = templates.filter((x) => x.kind === 'routine');
  const skip = new Set(folders.filter((f) => skipTitles.includes(f.title)).map((f) => String(f.id)));
  const byFolder = new Map(), loose = [];
  for (const r of routines) {
    if (r.folder_id == null) loose.push(r);
    else if (!skip.has(String(r.folder_id))) byFolder.set(String(r.folder_id), [...(byFolder.get(String(r.folder_id)) ?? []), r]);
  }
  const named = folders.map((f) => String(f.id)).filter((id) => byFolder.has(id));
  const unnamed = [...byFolder.keys()].filter((id) => !named.includes(id));
  const nameOf = (id) => folders.find((f) => String(f.id) === id)?.title ?? null;
  const out = [...named, ...unnamed].map((id) => ({ id: `f:${id}`, kind: 'folder', name: nameOf(id), items: byFolder.get(id) }));
  if (loose.length) out.push({ id: 'loose', kind: 'loose', name: null, items: loose });
  const recent = templates.filter((x) => x.kind === 'workout');
  if (recent.length) out.push({ id: 'recent', kind: 'recent', name: null, items: recent });
  return out;
}

/** Volume load of a list of sets: sum of weight (kg) x reps over working sets that have both (bodyweight and timed sets are skipped). */
export function volumeLoad(sets) {
  return working(sets).reduce((sum, s) => { const r = setReps(s); return sum + (s.weight_kg > 0 && r ? s.weight_kg * r : 0); }, 0);
}

/** Change in volume load from `before` to `after` exercises, as a rounded percent (null if there is no loaded work to compare). */
export function volumeDelta(before, after) {
  const sum = (exs) => exs.reduce((t, e) => t + volumeLoad(e.sets), 0);
  const b = sum(before), a = sum(after);
  return b > 0 ? Math.round((a / b - 1) * 100) : null;
}
