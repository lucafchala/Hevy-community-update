import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, inferWeightStep, detectDeloads, weeklySummary, currentPeriod, splitPeriods, weekStart } from '../src/auto.js';
import { buildSeries } from '../src/series.js';
import { scopeWorkouts, RANGES } from '../src/range.js';
import { volumeChartSVG } from '../src/chart.js';
import { demoWorkouts } from '../src/demo.js';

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

test('weeks off since the last workout are rest: no deload is advised in the middle of a break', () => {
  for (const off of [1, 2, 3, 6]) {
    const h = [];
    for (let a = 8 + off; a > off; a--) h.push(wk(a, 100)); // an 8-week block, then `off` empty weeks up to today
    const r = analyze(h, NOW);
    assert.equal(r.due, false, `${off} weeks off: ${r.reasons}`);
    assert.equal(r.weeksSince, 0);
  }
  assert.equal(analyze(history(8, (a) => wk(a, 100)), NOW).due, true); // still training: the same block is due
});

test('old fatigue does not ask for a second deload right after the first', () => {
  const WEEK = 7 * 86400000, d = demoWorkouts(NOW); // demo: strength down and RPE up in the last 3 weeks
  assert.equal(analyze(d, NOW).due, true);
  const deload = d.filter((w) => w.id.startsWith('demo-15-')).map((w) => ({ ...w, title: 'Deload', start_time: new Date(Date.parse(w.start_time) + WEEK).toISOString(),
    exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.slice(0, 2).map((s) => ({ ...s, rpe: 6 })) })) }));
  const r = analyze([...deload, ...d], NOW + WEEK);
  assert.equal(r.weeksSince, 0);
  assert.equal(r.due, false, String(r.reasons));
});

test('infers plate step and personal zones', () => {
  assert.equal(inferWeightStep([wk(1, 102.5), wk(2, 100)]), 2.5);
  assert.equal(inferWeightStep([wk(1, 101), wk(2, 100)]), 1);
  assert.equal(analyze(history(6, (a) => wk(a, 100, 3, 15)), NOW).zones.sq, 'high');
});

import { inferWeightSteps } from '../src/auto.js';
test('per-exercise steps: barbell 2.5, cable stack falls back', () => {
  const w = [wk(1, 102.5, 3, 5, 'bb'), wk(2, 100, 3, 5, 'bb'), wk(1, 6.88, 3, 8, 'cable'), wk(2, 4.7, 3, 8, 'cable')];
  const s = inferWeightSteps(w);
  assert.equal(s.bb, 2.5);
  assert.ok(s.cable <= 1);
});

test('a long break is not a run of deloads: only the current training period is analysed and charted', () => {
  const h = [];
  for (let a = 30; a >= 27; a--) h.push(wk(a, 100));           // old block...
  for (let a = 12; a >= 1; a--) h.push(wk(a, 100));            // ...15-week gap (weeks 26-13 empty)... then 12 weeks of training
  const weeks = weeklySummary(h);
  assert.ok(weeks.length >= 30);
  const cur = currentPeriod(weeks);
  assert.equal(cur.length, 12);
  assert.ok(cur.every((w) => w.sessions > 0));
  assert.equal(buildSeries(h, NOW).length, 12);               // the 4 weeks before the break are gone
  const r = analyze(h, NOW);
  assert.ok(r.deloadWeeks.every((d) => d >= cur[0].start));   // nothing from the break counts as a deload
});

test('currentPeriod keeps a trailing break (not training right now) and short gaps', () => {
  const mk = (s) => s.map((n, i) => ({ start: i, sessions: n }));
  assert.equal(currentPeriod(mk([1, 1, 0, 0, 1, 1])).length, 6);        // 2-week gap: same period
  assert.equal(currentPeriod(mk([1, 1, 0, 0, 0, 1, 1])).length, 2);     // 3-week gap: restart
  assert.equal(currentPeriod(mk([1, 1, 1, 0, 0, 0, 0])).length, 7);     // trailing break kept
});

const vols = (v) => v.map((volume, i) => ({ start: i * 604800000, volume, sessions: volume > 0 ? 3 : 0, labelled: 0, e1rm: new Map(), rpe: new Map() }));

test('detection: a dip you come back from is a deload; a drop that never recovers is a layoff', () => {
  assert.deepEqual(detectDeloads(vols([100, 100, 100, 100, 50, 100, 100, 100])), [4]);
  assert.deepEqual(detectDeloads(vols([100, 100, 100, 100, 50, 40, 30, 30, 30, 30, 30, 30])).filter((i) => i < 9), []); // the last 3 weeks are too recent to judge
  assert.deepEqual(detectDeloads(vols([100, 100, 100, 100, 50])), [4]); // too recent to tell: counted
});

test('detection: an earlier deload does not hide the next one (baseline skips deload weeks)', () => {
  // old rule averaged the previous 3 weeks, so after a deload at week 4 the 50 at week 9 was compared with a low mean
  assert.deepEqual(detectDeloads(vols([100, 100, 100, 100, 55, 100, 100, 100, 100, 62, 100, 100, 100])), [4, 9]);
});

test('detection: a week off between solid weeks counts as a deload week', () => {
  assert.deepEqual(detectDeloads(vols([100, 100, 100, 100, 0, 100, 100, 100])), [4]);
});

test('strength signal ignores lifts trained only once per window (noise)', () => {
  const h = [];
  for (let a = 9; a >= 1; a--) { h.push(wk(a, 100, 4, 5, 'sq')); h.push(wk(a, 100, 4, 5, 'bp')); }
  // three one-off lifts that "dropped": a single session each in the older window and in the recent one
  h.push(wk(5, 100, 4, 5, 'x1'), wk(5, 100, 4, 5, 'x2'), wk(5, 100, 4, 5, 'x3'), wk(1, 80, 4, 5, 'x1'), wk(1, 80, 4, 5, 'x2'), wk(1, 80, 4, 5, 'x3'));
  const r = analyze(h, NOW);
  assert.ok(!r.reasonItems.some((x) => x.code.startsWith('strength')), JSON.stringify(r.reasonItems));
});

test('time range: only workouts inside the last N months; 0 = all time', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const ws = ['2026-12-10', '2026-10-01', '2026-03-01', '2025-06-01', '2023-01-01'].map((d) => ({ start_time: d + 'T09:00:00Z' }));
  assert.deepEqual(RANGES, [1, 3, 6, 12, 24, 36, 0]);
  assert.equal(scopeWorkouts(ws, 1, now).length, 1);
  assert.equal(scopeWorkouts(ws, 3, now).length, 2);
  assert.equal(scopeWorkouts(ws, 12, now).length, 3);
  assert.equal(scopeWorkouts(ws, 36, now).length, 4);
  assert.equal(scopeWorkouts(ws, 0, now).length, 5);
});

test('splitPeriods: periods exclude the breaks between them; a trailing break stays with the last period', () => {
  const mk = (s) => s.map((n, i) => ({ start: i, sessions: n }));
  assert.deepEqual(splitPeriods(mk([1, 1, 0, 0, 0, 1, 1, 1])), [[0, 2], [5, 8]]);
  assert.deepEqual(splitPeriods(mk([1, 1, 0, 0, 1, 1])), [[0, 6]]);
  assert.deepEqual(splitPeriods(mk([1, 1, 1, 0, 0, 0, 0])), [[0, 7]]);
});

test('all-time chart: keepBreaks shows every week; deloads are detected inside each period, breaks are not deloads', () => {
  const h = [];
  for (let a = 40; a >= 31; a--) h.push(wk(a, 100));            // old period (10 weeks)
  for (let a = 12; a >= 1; a--) h.push(wk(a, a === 6 ? 60 : 100)); // after a 18-week break; a deload at 6 weeks ago
  const cur = buildSeries(h, NOW);
  const full = buildSeries(h, NOW, { keepBreaks: true });
  assert.equal(cur.length, 12);                                  // default: current period only
  assert.equal(full.length, 40);                                 // keepBreaks: everything, gap included
  assert.equal(full.filter((s) => s.volume === 0).length, 18);
  assert.ok(full.filter((s) => s.deload).every((s) => s.volume > 0), 'empty break weeks must not be flagged');
  assert.equal(full.filter((s) => s.deload).length, 1);
});

test('chart: the strength line is split at a break instead of bridging it', () => {
  const s = (strength, i) => ({ start: i * 604800000, volume: strength == null ? 0 : 100, sessions: 1, strength, deload: false, partial: false });
  const series = [1, 1.02, 1.01, 1.03, null, null, null, null, null, 0.98, 1, 1.01].map(s);
  assert.equal((volumeChartSVG(series).match(/<polyline/g) ?? []).length, 2);
  assert.equal((volumeChartSVG(series.filter((x) => x.strength != null).slice(0, 4)).match(/<polyline/g) ?? []).length, 1);
});

test('weeks follow the local calendar, not UTC', () => {
  const tz = process.env.TZ;
  try {
    const mon = (d) => new Date(weekStart(d)).toISOString().slice(0, 10);
    process.env.TZ = 'America/Sao_Paulo';
    assert.equal(mon('2026-12-14T00:30:00Z'), '2026-12-07', 'Sunday 21:30 in Brazil is still last week');
    assert.equal(mon('2026-12-14T03:00:00Z'), '2026-12-14', 'Monday 00:00 in Brazil');
    process.env.TZ = 'Asia/Tokyo';
    assert.equal(mon('2026-12-13T16:00:00Z'), '2026-12-14', 'Monday 01:00 in Tokyo');
    process.env.TZ = 'America/New_York'; // DST starts on Sunday 2026-03-08
    assert.equal(weekStart('2026-03-09T12:00:00Z') - weekStart('2026-03-02T12:00:00Z'), 7 * 86400000);
    assert.equal(weekStart(weekStart('2026-12-16T12:00:00Z') + 2 * 86400000), weekStart('2026-12-16T12:00:00Z'), 'the backtest asks two days into a week');
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});
