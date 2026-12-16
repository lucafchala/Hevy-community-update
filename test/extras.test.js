import test from 'node:test';
import assert from 'node:assert/strict';
import { demoWorkouts } from '../deload/src/demo.js';
import { analyze } from '../deload/src/auto.js';
import { backtest } from '../deload/src/backtest.js';
import { buildSeries } from '../deload/src/series.js';
import { volumeChartSVG } from '../deload/src/chart.js';
import { deloadExercises } from '../deload/src/deload.js';
import worker from '../worker/index.js';

const NOW = Date.parse('2026-12-16T12:00:00Z');

test('demo data: deloads detected, deload is due, all three rep zones present', () => {
  const w = demoWorkouts(NOW);
  const series = buildSeries(w, NOW);
  assert.equal(series.filter((s) => s.deload).length, 2);
  const r = analyze(w, NOW);
  assert.equal(r.due, true);
  assert.deepEqual(new Set(Object.values(r.zones)), new Set(['strength', 'moderate', 'high']));
});

test('backtest: not due right after a deload, due once the block is long enough', () => {
  const rows = backtest(demoWorkouts(NOW), NOW);
  const byWeek = (n) => rows[rows.length - 1 - n];
  assert.equal(byWeek(0).due, true);        // latest week
  assert.equal(byWeek(5).due, false);       // earlier, mid-block
  assert.ok(rows.some((r) => !r.due));
});

test('low-rep demo lift keeps reps, high-rep lift loses reps', () => {
  const w = demoWorkouts(NOW);
  const r = analyze(w, NOW);
  const day = w.find((x) => x.exercises.some((e) => e.exercise_template_id === 'bench') && x.exercises.some((e) => e.exercise_template_id === 'curl'));
  const out = deloadExercises(day.exercises, { preset: 'standard', zoneOverrides: r.zones, stepOverrides: r.weightSteps });
  const bench = out.find((e) => e.exercise_template_id === 'bench'), curl = out.find((e) => e.exercise_template_id === 'curl');
  assert.equal(bench.sets[0].reps, day.exercises[0].sets[0].reps);
  assert.ok(curl.sets[0].reps < day.exercises.find((e) => e.exercise_template_id === 'curl').sets[0].reps);
});

test('chart renders an svg with a deload marker and a strength line', () => {
  const svg = volumeChartSVG(buildSeries(demoWorkouts(NOW), NOW));
  assert.match(svg, /^<svg/);
  assert.match(svg, /deload/);
  assert.match(svg, /polyline/);
  assert.equal(volumeChartSVG([]), '');
});

test('worker: CORS preflight, path allowlist, key required, forwards key only', async () => {
  const opt = await worker.fetch(new Request('https://p.dev/v1/workouts', { method: 'OPTIONS' }));
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get('access-control-allow-origin'), 'https://p.dev'); // same-origin by default
  assert.equal((await worker.fetch(new Request('https://p.dev/other'))).status, 404); // no assets bound
  assert.equal(await (await worker.fetch(new Request('https://p.dev/healthz'))).text(), 'ok');
  const asset = await worker.fetch(new Request('https://p.dev/'), { ASSETS: { fetch: async () => new Response('<html>') } });
  assert.equal(await asset.text(), '<html>');
  assert.equal((await worker.fetch(new Request('https://p.dev/v1/workouts'))).status, 401);

  let seen;
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { seen = { url, init }; return new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  try {
    const res = await worker.fetch(new Request('https://p.dev/v1/workouts?page=2', { headers: { 'api-key': 'K', cookie: 'secret' } }), { ALLOWED_ORIGIN: 'https://me.dev' });
    assert.equal(seen.url, 'https://api.hevyapp.com/v1/workouts?page=2');
    assert.equal(seen.init.headers.get('api-key'), 'K');
    assert.equal(seen.init.headers.get('cookie'), null);
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://me.dev');
    assert.deepEqual(await res.json(), { ok: 1 });
  } finally { globalThis.fetch = real; }
});
