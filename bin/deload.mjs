#!/usr/bin/env node
// CLI for scripts and AI agents: node bin/deload.mjs workouts.json [--routine routine.json] [--preset standard] [--sets]
// workouts.json: array (or {workouts:[...]}) in Hevy GET /v1/workouts shape. Prints JSON to stdout.
import { readFileSync } from 'node:fs';
import { analyze } from '../deload/src/auto.js';
import { backtest } from '../deload/src/backtest.js';
import { deloadExercises, PRESETS } from '../deload/src/deload.js';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const file = args.find((a) => !a.startsWith('--') && a !== flag('--routine') && a !== flag('--preset'));
if (!file) { console.error('usage: deload.mjs workouts.json [--routine routine.json] [--preset light|standard|deep] [--sets]'); process.exit(2); }

const raw = JSON.parse(readFileSync(file, 'utf8'));
const workouts = Array.isArray(raw) ? raw : raw.workouts;
const analysis = analyze(workouts);
const result = { analysis: { ...analysis, zones: undefined, weightSteps: undefined }, backtest: backtest(workouts) };
const routinePath = flag('--routine');
if (routinePath) {
  const routine = JSON.parse(readFileSync(routinePath, 'utf8'));
  const preset = flag('--preset') ?? analysis.preset ?? 'standard';
  if (!PRESETS[preset]) { console.error(`unknown preset ${preset}`); process.exit(2); }
  result.plan = { preset, reduceSets: args.includes('--sets'),
    exercises: deloadExercises(routine.exercises, { preset, reduceSets: args.includes('--sets'), zoneOverrides: analysis.zones, stepOverrides: analysis.weightSteps, weightStep: analysis.weightStep }) };
}
console.log(JSON.stringify(result, null, 2));
