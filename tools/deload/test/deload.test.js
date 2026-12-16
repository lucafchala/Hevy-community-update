import test from 'node:test';
import assert from 'node:assert/strict';
import { deloadExercises, classifyExercise, zoneForReps, toCreateRoutineBody, cleanRepRange } from '../src/deload.js';

const ex = (reps, weight, extra = {}) => ({
  exercise_template_id: 'x',
  title: 't',
  sets: [
    { type: 'warmup', weight_kg: 20, reps: 10 },
    ...reps.map((r) => ({ type: 'normal', weight_kg: weight, reps: r })),
  ],
  ...extra,
});

test('zones', () => {
  assert.equal(zoneForReps(3), 'strength');
  assert.equal(zoneForReps(5), 'strength');
  assert.equal(zoneForReps(8), 'moderate');
  assert.equal(zoneForReps(15), 'high');
});

test('low reps: only weight drops, reps unchanged', () => {
  const [out] = deloadExercises([ex([5, 5, 5], 100)], { preset: 'standard' });
  assert.deepEqual(out.sets.slice(1).map((s) => s.reps), [5, 5, 5]);
  assert.equal(out.sets[1].weight_kg, 85);
  assert.equal(out.deload.zone, 'strength');
});

test('moderate reps: weight and reps drop', () => {
  const [out] = deloadExercises([ex([10, 10], 60)], { preset: 'standard' });
  assert.equal(out.sets[1].weight_kg, 55); // 54 -> nearest 2.5
  assert.equal(out.sets[1].reps, 8);
});

test('high reps: reps drop most', () => {
  const [out] = deloadExercises([ex([20], 30)], { preset: 'deep' });
  assert.equal(out.sets[1].reps, 12);
  assert.equal(out.sets[1].weight_kg, 25);
});

test('warm-ups untouched, input not mutated', () => {
  const input = [ex([8], 80)];
  const snap = JSON.stringify(input);
  const [out] = deloadExercises(input, { preset: 'light' });
  assert.deepEqual(out.sets[0], { type: 'warmup', weight_kg: 20, reps: 10 });
  assert.equal(JSON.stringify(input), snap);
});

test('weight never increases from rounding', () => {
  const [out] = deloadExercises([ex([5], 2.5)], { preset: 'light' });
  assert.ok(out.sets[1].weight_kg <= 2.5);
});

test('duration-only exercises are left alone', () => {
  const plank = { exercise_template_id: 'p', sets: [{ type: 'normal', duration_seconds: 60 }] };
  assert.equal(classifyExercise(plank), null);
  const [out] = deloadExercises([plank]);
  assert.equal(out.sets[0].duration_seconds, 60);
});

test('rep ranges classify and scale', () => {
  const e = { exercise_template_id: 'r', sets: [{ type: 'normal', weight_kg: 50, rep_range: { start: 8, end: 12 } }] };
  const [out] = deloadExercises([e], { preset: 'standard' });
  assert.deepEqual(out.sets[0].rep_range, { start: 6, end: 10 });
});

test('create body shape', () => {
  const r = { title: 'Push', notes: 'n', folder_id: 3 };
  const body = toCreateRoutineBody(r, deloadExercises([ex([5], 100)]), 'standard');
  assert.match(body.routine.title, /Push - Deload/);
  assert.equal(body.routine.exercises[0].sets[1].weight_kg, 85);
  assert.ok(!('deload' in body.routine.exercises[0]));
});

import { reducedSetCount } from '../src/deload.js';
test('reducedSetCount', () => {
  assert.equal(reducedSetCount(3, 0.67), 2);
  assert.equal(reducedSetCount(4, 0.67), 3);
  assert.equal(reducedSetCount(2, 0.5), 2);
  assert.equal(reducedSetCount(1, 0.5), 1);
});

test('reduceSets drops trailing working sets, keeps warm-ups and reindexes', () => {
  const e = { exercise_template_id: 'x', sets: [
    { index: 0, type: 'warmup', weight_kg: 20, reps: 8 },
    { index: 1, type: 'normal', weight_kg: 100, reps: 5 },
    { index: 2, type: 'normal', weight_kg: 100, reps: 5 },
    { index: 3, type: 'normal', weight_kg: 100, reps: 5 },
    { index: 4, type: 'normal', weight_kg: 100, reps: 5 },
  ] };
  const [out] = deloadExercises([e], { preset: 'standard', reduceSets: true });
  assert.equal(out.sets.filter((s) => s.type !== 'warmup').length, 3); // 4 * 0.67 -> 3
  assert.deepEqual(out.sets.map((s) => s.index), [0, 1, 2, 3]);
  assert.equal(out.sets[0].type, 'warmup');
  const [off] = deloadExercises([e], { preset: 'standard' });
  assert.equal(off.sets.length, 5); // off by default
});

test('save body: open-ended rep ranges become two whole numbers (Hevy rejects null start/end)', () => {
  assert.deepEqual(cleanRepRange({ start: null, end: 12 }), { start: 12, end: 12 });
  assert.deepEqual(cleanRepRange({ start: 8, end: null }), { start: 8, end: 8 });
  assert.deepEqual(cleanRepRange({ start: 6.4, end: 8.2 }), { start: 6, end: 8 });
  assert.equal(cleanRepRange({ start: null, end: null }), null);
  assert.equal(cleanRepRange(undefined), null);
  const r = { title: 'R', exercises: [{ exercise_template_id: 'X', sets: [{ type: 'normal', weight_kg: 50, reps: null, rep_range: { start: null, end: 12 } }] }] };
  const body = toCreateRoutineBody(r, deloadExercises(r.exercises), 'standard');
  const set = body.routine.exercises[0].sets[0];
  assert.ok(Number.isInteger(set.rep_range.start) && Number.isInteger(set.rep_range.end));
});

import { customPreset } from '../src/deload.js';
test('custom profile: the user picks load, reps and set cuts for every lift', () => {
  const ex = [
    { exercise_template_id: 'a', title: 'Heavy', sets: Array.from({ length: 4 }, () => ({ type: 'normal', weight_kg: 100, reps: 5 })) },
    { exercise_template_id: 'b', title: 'Light', sets: Array.from({ length: 4 }, () => ({ type: 'normal', weight_kg: 20, reps: 15 })) },
  ];
  const out = deloadExercises(ex, { custom: { weight: 0.9, reps: 0.8, sets: 0.5 }, weightStep: 2.5 });
  assert.deepEqual(out[0].sets.map((s) => [s.weight_kg, s.reps]), [[90, 4], [90, 4]]); // same cuts on a 5-rep and a 15-rep lift
  assert.deepEqual(out[1].sets.map((s) => [s.weight_kg, s.reps]), [[17.5, 12], [17.5, 12]]);
  const keep = deloadExercises(ex, { custom: { weight: 1, reps: 1, sets: 1 } }); // all sliders at "no cut"
  assert.equal(keep[0].sets.length, 4);
  assert.deepEqual(keep[0].sets.map((s) => s.weight_kg), [100, 100, 100, 100]);
  const c = customPreset({ weight: 0.1, reps: 5, sets: NaN }); // out of range values are clamped
  assert.deepEqual([c.strength.weight, c.strength.reps, c.sets], [0.5, 1, 0.67]);
});

test('custom profile can cut each rep range differently', () => {
  const ex = [
    { exercise_template_id: 'a', title: 'Heavy', sets: [{ type: 'normal', weight_kg: 100, reps: 5 }, { type: 'normal', weight_kg: 100, reps: 5 }] },
    { exercise_template_id: 'b', title: 'Light', sets: [{ type: 'normal', weight_kg: 20, reps: 15 }, { type: 'normal', weight_kg: 20, reps: 15 }] },
  ];
  const custom = { weight: 1, reps: 1, sets: 1, zones: { strength: { weight: 0.8, reps: 1 }, high: { weight: 1, reps: 0.6 } } };
  const out = deloadExercises(ex, { custom, weightStep: 2.5 });
  assert.deepEqual(out[0].sets.map((s) => [s.weight_kg, s.reps]), [[80, 5], [80, 5]]); // strength zone: load only
  assert.deepEqual(out[1].sets.map((s) => [s.weight_kg, s.reps]), [[20, 9], [20, 9]]); // high-rep zone: reps only
  const c = customPreset({ weight: 0.9, reps: 0.9, zones: { moderate: { weight: 0.1 } } }); // missing/out-of-range fall back
  assert.deepEqual([c.strength.weight, c.moderate.weight, c.moderate.reps], [0.9, 0.5, 0.9]);
});
