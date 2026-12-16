import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, inferWeightStep, detectDeloads, weeklySummary } from '../deload/src/auto.js';

const NOW = Date.parse('2026-12-16T12:00:00Z'); // Wednesday
const monday = (weeksAgo) => Date.parse('2026-12-14T09:00:00Z') - weeksAgo * 7 * 86400000;
// one session per week; weight(w) lets tests shape progress
const wk = (weeksAgo, weight, sets = 4, reps = 5, id = 'sq') => ({
  start_time: new Date(monday(weeksAgo)).toISOString(),
  exercises: [{ exercise_template_id: id, title: id, sets: [{ type: 'normal', weight_kg: weight, reps }].flatMap((s) => Array(sets).fill(s)) }],
});
const history = (n, f) => Array.from({ length: n }, (_, i) => f(n - i)); // oldest first, weeksAgo = n..1

test('too little history', () => {
  const r = analyze(history(2, (a) => wk(a, 100)), NOW);
  assert.equal(r.due, false);
});

test('long block without deload and stalling -> recommends deload', () => {
  const h = [];
  for (let a = 9; a >= 1; a--) for (const id of ['sq', 'bp', 'dl']) h.push(wk(a, a > 3 ? 100 : 92, 4, 5, id)); // strength drops in last 3 weeks
  const r = analyze(h, NOW);
  assert.equal(r.due, true);
  assert.ok(['standard', 'deep'].includes(r.preset), r.preset);
  assert.ok(r.reasons.some((x) => /strength/.test(x)));
});

test('detects a deload week and just-deloaded lifter is not due', () => {
  const h = [];
  for (let a = 8; a >= 1; a--) h.push(wk(a, 100, a === 2 ? 1 : 4)); // week 2 ago is a deload (1 set)
  const full = weeklySummary(h).filter((w) => w.start < Date.parse('2026-12-14'));
  assert.deepEqual(detectDeloads(full).length, 1);
  assert.equal(analyze(h, NOW).due, false);
});

test('infers plate step and personal zones', () => {
  assert.equal(inferWeightStep([wk(1, 102.5), wk(2, 100)]), 2.5);
  assert.equal(inferWeightStep([wk(1, 101), wk(2, 100)]), 1);
  assert.equal(analyze(history(6, (a) => wk(a, 100, 3, 15)), NOW).zones.sq, 'high');
});

import { inferWeightSteps } from '../deload/src/auto.js';
test('per-exercise steps: barbell 2.5, cable stack falls back', () => {
  const w = [wk(1, 102.5, 3, 5, 'bb'), wk(2, 100, 3, 5, 'bb'), wk(1, 6.88, 3, 8, 'cable'), wk(2, 4.7, 3, 8, 'cable')];
  const s = inferWeightSteps(w);
  assert.equal(s.bb, 2.5);
  assert.ok(s.cable <= 1);
});
