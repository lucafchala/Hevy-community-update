import test from 'node:test';
import assert from 'node:assert/strict';
import { volumeLoad, volumeDelta, summarizeSets, setsText, exerciseDelta, groupPrograms, repsText } from '../src/programs.js';
import { demoRoutines, demoFolders } from '../src/demo.js';
import { deloadExercises } from '../src/deload.js';

const fmt = (kg) => (kg == null ? 'BW' : `${kg} kg`);
const N = (weight_kg, reps) => ({ type: 'normal', weight_kg, reps });

test('summarizeSets merges identical consecutive working sets and skips warmups', () => {
  const g = summarizeSets([{ type: 'warmup', weight_kg: 40, reps: 8 }, N(80, 5), N(80, 5), N(80, 5), N(60, 8)]);
  assert.deepEqual(g.map((x) => [x.n, x.weight_kg, x.reps]), [[3, 80, 5], [1, 60, 8]]);
  assert.equal(setsText([N(80, 5), N(80, 5), N(60, 8)], fmt), '2 × 5 @ 80 kg · 1 × 8 @ 60 kg');
  assert.equal(setsText([], fmt), '—');
});

test('open-ended rep ranges and bodyweight read sensibly', () => {
  assert.equal(repsText({ reps: null, rep_range: { start: null, end: 12 } }), '12');
  assert.equal(repsText({ reps: null, rep_range: { start: 8, end: 12 } }), '8–12');
  assert.equal(repsText({ reps: null, rep_range: null }), '–');
  assert.equal(setsText([{ type: 'normal', weight_kg: null, reps: 10 }], fmt), '1 × 10 @ BW');
});

test('exerciseDelta reports top-set weight change and set count change', () => {
  assert.deepEqual(exerciseDelta([N(100, 5), N(100, 5), N(100, 5), N(100, 5)], [N(85, 4), N(85, 4), N(85, 4)]), { weightPct: -15, sets: -1 });
  assert.deepEqual(exerciseDelta([{ type: 'normal', weight_kg: null, reps: 10 }], [{ type: 'normal', weight_kg: null, reps: 8 }]), { weightPct: null, sets: 0 });
});

const tpl = (id, kind, folder_id) => ({ kind, title: id, folder_id, exercises: [{}] });
test('groupPrograms: folders in order, then loose routines, then recent workouts; own Deload folder is hidden', () => {
  const folders = [{ id: 'a', title: 'PPL' }, { id: 'b', title: 'Deload' }, { id: 'c', title: 'Cut' }];
  const t0 = [tpl('push', 'routine', 'a'), tpl('old', 'routine', 'b'), tpl('abs', 'routine', null), tpl('x', 'routine', 'c'), tpl('legs', 'routine', 'a'), tpl('w1', 'workout', null)];
  const p = groupPrograms(t0, folders, ['Deload']);
  assert.deepEqual(p.map((x) => [x.kind, x.name, x.items.map((i) => i.title)]), [
    ['folder', 'PPL', ['push', 'legs']], ['folder', 'Cut', ['x']], ['loose', null, ['abs']], ['recent', null, ['w1']]]);
});

test('groupPrograms still groups by folder id when folder names are unknown', () => {
  const p = groupPrograms([tpl('a', 'routine', 9), tpl('b', 'routine', 9), tpl('c', 'routine', 4)], []);
  assert.deepEqual(p.map((x) => [x.name, x.items.length]), [[null, 2], [null, 1]]);
});

test('demo routines form a folder plus one loose routine, and the deload engine accepts them', () => {
  const t0 = demoRoutines().map((r) => ({ ...r, kind: 'routine' }));
  const p = groupPrograms(t0, demoFolders());
  assert.deepEqual(p.map((x) => [x.name, x.items.length]), [['Upper / Lower', 3], [null, 1]]);
  for (const r of t0) {
    const out = deloadExercises(r.exercises, { preset: 'standard', reduceSets: true });
    assert.equal(out.length, r.exercises.length);
    assert.ok(out.every((e) => e.sets.every((s) => s.type === 'warmup' || s.weight_kg == null || Number.isFinite(s.weight_kg))));
  }
});

test('volume load is weight x reps over working sets; deltas compare whole routines', () => {
  assert.equal(volumeLoad([{ type: 'warmup', weight_kg: 40, reps: 8 }, N(100, 5), N(100, 5), { type: 'normal', weight_kg: null, reps: 10 }]), 1000);
  assert.equal(volumeLoad([{ type: 'normal', weight_kg: 50, reps: null, rep_range: { start: 8, end: 12 } }]), 500); // midpoint of the range
  const before = [{ sets: [N(100, 5), N(100, 5), N(100, 5), N(100, 5)] }], after = [{ sets: [N(80, 5), N(80, 5)] }];
  assert.equal(volumeDelta(before, after), -60);
  assert.equal(volumeDelta([{ sets: [{ type: 'normal', weight_kg: null, reps: 10 }] }], [{ sets: [] }]), null);
});
