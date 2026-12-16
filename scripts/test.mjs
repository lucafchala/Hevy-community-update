// Runs every *.test.js under tools/*/test and worker/ with node:test (explicit file list: works on Node 20+).
import { readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const dirs = ['worker', ...readdirSync('tools').map((t) => `tools/${t}/test`)].filter(existsSync);
const files = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.test.js')).map((f) => `${d}/${f}`));
const r = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exit(r.status ?? 1);
