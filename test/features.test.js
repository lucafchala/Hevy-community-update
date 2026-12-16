import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, detectDeloads, weeklySummary, inferWeightSteps, isLabelledDeload, weekStart } from '../deload/src/auto.js';
import { returnExercises, toCreateRoutineBody, deloadExercises } from '../deload/src/deload.js';
import { fmtWeight, stepChoices, LB } from '../deload/src/units.js';
import { DICT, t, reasonText, detectLang } from '../deload/src/i18n.js';
import { cardModel } from '../deload/src/card.js';
import { demoWorkouts } from '../deload/src/demo.js';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const MON = (weeksAgo) => Date.parse('2026-12-14T18:00:00Z') - weeksAgo * 7 * 86400000;
const wo = (weeksAgo, { title = 'Day', sets = 4, weight = 100, reps = 5, rpe, id = 'sq' } = {}) => ({
  title, start_time: new Date(MON(weeksAgo)).toISOString(),
  exercises: [{ exercise_template_id: id, title: id, sets: Array.from({ length: sets }, () => ({ type: 'normal', weight_kg: weight, reps, rpe })) }],
});

test('labelled deload weeks are detected from title or exercise notes (even without a volume drop)', () => {
  assert.equal(isLabelledDeload({ title: 'Push (seg) DELOAD' }), true);
  assert.equal(isLabelledDeload({ title: 'Upper', exercises: [{ notes: 'descarga' }] }), true);
  assert.equal(isLabelledDeload({ title: 'Upper wk. 3' }), false);
  const h = [wo(7), wo(6), wo(5), wo(4, { title: 'Leg day DELOAD' }), wo(3), wo(2), wo(1)];
  const full = weeklySummary(h).filter((w) => w.start < weekStart(NOW));
  assert.deepEqual(detectDeloads(full), [3]); // same volume as other weeks, found by label only
});

test('user marks add and remove deload weeks', () => {
  const h = [wo(7), wo(6), wo(5), wo(4), wo(3), wo(2), wo(1)];
  const full = weeklySummary(h).filter((w) => w.start < weekStart(NOW));
  assert.deepEqual(detectDeloads(full), []);
  assert.deepEqual(detectDeloads(full, { add: [full[2].start] }), [2]);
  const lowered = [wo(7), wo(6), wo(5), wo(4, { sets: 1 }), wo(3), wo(2), wo(1)];
  const f2 = weeklySummary(lowered).filter((w) => w.start < weekStart(NOW));
  assert.deepEqual(detectDeloads(f2), [3]);
  assert.deepEqual(detectDeloads(f2, { remove: [f2[3].start] }), []);
});

test('marking a deload changes the recommendation (weeks since resets)', () => {
  const h = [8, 7, 6, 5, 4, 3, 2, 1].map((a) => wo(a));
  const before = analyze(h, NOW);
  const after = analyze(h, NOW, { marks: { add: [weekStart(MON(1))] } });
  assert.ok(before.weeksSince > after.weeksSince);
  assert.equal(after.weeksSince, 0);
});

test('RPE drift on the same lifts raises the score', () => {
  const lifts = ['a', 'b', 'c', 'd'];
  const mk = (rpe) => (a) => lifts.map((id) => wo(a, { id, rpe, sets: 4 }));
  const h = [...[9, 8, 7, 6, 5].flatMap(mk(7.5)), ...[4, 3, 2, 1].flatMap(mk(9))]; // 5 loading weeks then drift up
  const r = analyze(h, NOW);
  assert.ok(r.reasonItems.some((x) => x.code === 'rpe_up'), JSON.stringify(r.reasonItems));
  const flat = analyze([9, 8, 7, 6, 5, 4, 3, 2, 1].flatMap(mk(8)), NOW);
  assert.ok(!flat.reasonItems.some((x) => x.code.startsWith('rpe')));
});

test('lb lifters: plate step inferred in lb increments', () => {
  const lb = (v) => Math.round(v * LB * 100) / 100;
  const h = [wo(1, { weight: lb(135) }), wo(2, { weight: lb(140) }), wo(3, { weight: lb(145) })];
  const s = inferWeightSteps(h).sq;
  assert.ok(Math.abs(s - 5 * LB) < 1e-9, s);
});

test('return week: sets/reps unchanged, weight 95% rounded down to step, never above original', () => {
  const ex = [{ exercise_template_id: 'x', sets: [{ type: 'warmup', weight_kg: 20, reps: 8 }, { type: 'normal', weight_kg: 100, reps: 5 }, { type: 'normal', weight_kg: 2.5, reps: 8 }] }];
  const [out] = returnExercises(ex);
  assert.equal(out.sets[0].weight_kg, 20);
  assert.equal(out.sets[1].weight_kg, 95);
  assert.equal(out.sets[1].reps, 5);
  assert.ok(out.sets[2].weight_kg <= 2.5);
});

test('create body accepts title/folder/notes overrides', () => {
  const r = { title: 'Push', folder_id: 1, notes: 'n' };
  const body = toCreateRoutineBody(r, deloadExercises([{ exercise_template_id: 'x', sets: [{ type: 'normal', weight_kg: 100, reps: 5 }] }]), 'standard', { title: 'Custom', folderId: 42, notes: 'N' });
  assert.deepEqual([body.routine.title, body.routine.folder_id, body.routine.notes], ['Custom', 42, 'N']);
});

test('units', () => {
  assert.equal(fmtWeight(100, 'kg'), '100');
  assert.equal(fmtWeight(100, 'lb'), '220.5');
  assert.equal(fmtWeight(null), 'BW');
  assert.equal(stepChoices('lb')[2][0], '5 lb');
});

test('i18n: every language has every key, plurals and reasons work', () => {
  for (const lang of Object.keys(DICT)) assert.deepEqual(Object.keys(DICT.en).filter((k) => !(k in DICT[lang])), [], `missing in ${lang}`);
  assert.match(t('r_block_over', { n: 1, typical: 6 }, 'en'), /^1 week since/);
  assert.match(t('r_block_over', { n: 6, typical: 6 }, 'pt'), /^6 semanas/);
  assert.match(reasonText({ code: 'volume_ramp', pct: 20 }, 'pt'), /20%/);
  assert.equal(detectLang('pt-BR'), 'pt');
  assert.equal(detectLang('fr'), 'en');
});

test('analysis reasons carry machine-readable items alongside text', () => {
  const r = analyze(demoWorkouts(NOW), NOW);
  assert.equal(r.reasonItems.length, r.reasons.length);
  assert.ok(r.reasonItems.every((x) => typeof x.code === 'string'));
  assert.ok(r.deloadWeeks.length >= 2);
});

test('share card model: rows, overflow, return mode, lb', () => {
  const day = demoWorkouts(NOW)[0].exercises;
  const out = deloadExercises(day, { preset: 'standard' });
  const m = cardModel({ before: day, after: out, presetName: 'Standard', mode: 'deload', unit: 'kg', lang: 'en' });
  assert.equal(m.title, 'Deload week');
  assert.ok(m.rows.length >= 1 && m.rows[0].from.includes('×') && m.rows[0].to.includes('×'));
  const many = Array.from({ length: 10 }, () => day[0]);
  const big = cardModel({ before: many, after: many, presetName: 'x', mode: 'return', unit: 'lb', lang: 'pt' });
  assert.equal(big.rows.length, 7); assert.equal(big.more, '+3 mais'); assert.equal(big.title, 'Semana de retorno');
});
