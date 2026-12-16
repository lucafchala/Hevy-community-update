// Fast sanity check without dependencies: every JS file must parse, and index.html must reference files that exist.
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const skip = new Set(['node_modules', '.git', '.wrangler']);
const walk = (d) => readdirSync(d).flatMap((f) => (skip.has(f) ? [] : statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
let bad = 0;
for (const f of walk('.').filter((f) => /\.(m?js)$/.test(f))) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) { bad++; console.error(`syntax error in ${f}\n${r.stderr}`); }
}
const html = readFileSync('index.html', 'utf8');
for (const [, ref] of html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css))"/g)) if (!existsSync(ref)) { bad++; console.error(`index.html references missing file: ${ref}`); }
if (bad) process.exit(1);
console.log('check ok');
