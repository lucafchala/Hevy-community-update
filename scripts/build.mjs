// Assembles the deployable site into dist/. URLs: / (hub, from site/), /shared/ (theme + icons) and /<tool>/ for each
// folder in tools/. Plain files, no bundling. Add a tool = add tools/<name>/ with an index.html (see CONTRIBUTING.md).
import { cpSync, rmSync, mkdirSync, readdirSync, statSync } from 'node:fs';

// Not published: tests, the CLI, docs and markdown stay in the repo only.
const PRIVATE = new Set(['test', 'bin', 'docs']);
const publish = (src) => { const p = src.split(/[\\/]/).slice(2); return !(p.length && (PRIVATE.has(p[0]) || p[p.length - 1].endsWith('.md'))); };

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('site', 'dist', { recursive: true });
cpSync('shared', 'dist/shared', { recursive: true });
cpSync('shared/favicon.ico', 'dist/favicon.ico');
const tools = readdirSync('tools').filter((t) => statSync(`tools/${t}`).isDirectory());
for (const t of tools) cpSync(`tools/${t}`, `dist/${t}`, { recursive: true, filter: publish });
console.log(`built dist/ (${tools.join(', ')})`);
