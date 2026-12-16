// Copies the static site into dist/ for deployment (no bundling needed: plain ES modules).
import { cpSync, rmSync, mkdirSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
for (const f of ['index.html', 'styles.css']) cpSync(f, `dist/${f}`);
cpSync('src', 'dist/src', { recursive: true, filter: (p) => !p.endsWith('types.js') });
console.log('built dist/');
