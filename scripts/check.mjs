// Fast sanity check without dependencies: every JS file must parse, and every HTML page must reference files that exist
// (absolute refs like /deload/styles.css resolve from the repo root, which is also the site root).
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';

const skip = new Set(['node_modules', '.git', '.wrangler', 'dist']);
const walk = (d) => readdirSync(d).flatMap((f) => (skip.has(f) ? [] : statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk('.');
let bad = 0;
for (const f of files.filter((f) => /\.m?js$/.test(f))) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) { bad++; console.error(`syntax error in ${f}\n${r.stderr}`); }
}
for (const f of files.filter((f) => f.endsWith('.html'))) {
  for (const [, ref] of readFileSync(f, 'utf8').matchAll(/(?:src|href)="(\/[^"#?:]*\.(?:js|css|png)|[^"#:/][^"#?:]*\.(?:js|css|png))"/g)) {
    const path = ref.startsWith('/') ? ref.slice(1) : join(dirname(f), ref);
    if (!existsSync(path)) { bad++; console.error(`${f} references missing file: ${ref}`); }
  }
}
if (bad) process.exit(1);
console.log('check ok');
