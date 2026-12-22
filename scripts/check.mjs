// Fast sanity check without dependencies: every JS file must parse, and every HTML page must reference files that exist
// (absolute refs like /deload/styles.css resolve the way the site is laid out: / = site/, /shared/, /<tool>/ = tools/<tool>/).
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const siteFile = (ref) => {
  const seg = ref.split('/')[1];
  if (seg === 'shared') return ref.slice(1);
  if (seg === 'favicon.ico') return 'shared/favicon.ico';
  return existsSync(join('tools', seg)) ? join('tools', ref.slice(1)) : join('site', ref.slice(1));
};
import { spawnSync } from 'node:child_process';

const skip = new Set(['node_modules', '.git', '.wrangler', 'dist', 'marketing']);
const walk = (d) => readdirSync(d).flatMap((f) => (skip.has(f) ? [] : statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk('.');
let bad = 0;
for (const f of files.filter((f) => /\.m?js$/.test(f))) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) { bad++; console.error(`syntax error in ${f}\n${r.stderr}`); }
}
for (const f of files.filter((f) => f.endsWith('.html'))) {
  for (const [, ref] of readFileSync(f, 'utf8').matchAll(/(?:src|href)="(\/[^"#?:]*\.(?:js|css|png|svg|ico)|[^"#:/][^"#?:]*\.(?:js|css|png|svg|ico))"/g)) {
    const path = ref.startsWith('/') ? siteFile(ref) : join(dirname(f), ref);
    if (!existsSync(path)) { bad++; console.error(`${f} references missing file: ${ref}`); }
  }
}
// The English and Portuguese pages are separate files: a change to one that forgets the other shows up as a different shape.
for (const p of ['index.html', 'privacy/index.html', 'terms/index.html']) {
  const shape = (f) => { const s = readFileSync(f, 'utf8').replace(/<(\/?)(b|code)\b[^>]*>/g, ''); return [...s.matchAll(/<(h1|h2|p|li|td|article|a|time)\b/g)].map((m) => m[1]).join(' ') + (s.match(/Last updated: (.*?20\d\d)|atualização: (.*?20\d\d)/) ? ' dated' : ''); };
  if (shape(join('site', p)) !== shape(join('site/pt', p))) { bad++; console.error(`site/${p} and site/pt/${p} have different content: update both`); }
}
if (bad) process.exit(1);
console.log('check ok');
