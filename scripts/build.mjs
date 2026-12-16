// Assembles the deployable site into dist/. URLs mirror the repo: / (hub), /deload/ (tool), /shared/ (theme).
// Plain ES modules: no bundling. Add a new tool = add a folder with its own index.html and list it in TOOLS.
import { cpSync, rmSync, mkdirSync } from 'node:fs';

const TOOLS = ['deload'];
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('index.html', 'dist/index.html');
cpSync('shared', 'dist/shared', { recursive: true });
for (const t of TOOLS) cpSync(t, `dist/${t}`, { recursive: true });
console.log('built dist/');
