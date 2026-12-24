// Zero-dependency static server for local development: `npm start` -> http://localhost:8000 (PORT=1234 to change).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const port = Number(process.env.PORT) || 8000;

// The deployed headers (CSP included), so a policy that breaks a page breaks it here and in `npm run e2e` too.
// Only the "/*" block is understood; that is all site/_headers has.
const siteHeaders = Object.fromEntries((await readFile(join(root, 'site', '_headers'), 'utf8')).split('\n')
  .filter((l) => /^\s+[\w-]+:/.test(l)).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; }));

// Same URL layout as the deployed site (see scripts/build.mjs): / = site/, /shared/ = shared/, /<tool>/ = tools/<tool>/.
// Anything else falls through to the repo root (handy for docs/previews in development).
function locate(path) {
  const seg = path.split('/')[1];
  if (seg === 'favicon.ico') return join(root, 'shared', 'favicon.ico');
  if (seg === 'shared') return join(root, path);
  if (seg && existsSync(join(root, 'tools', seg))) return join(root, 'tools', path);
  const site = join(root, 'site', path);
  return existsSync(site) ? site : join(root, path);
}

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const file = locate(path.endsWith('/') ? path + 'index.html' : path);
  if (!file.startsWith(root) || /(^|[\\/])(\.|node_modules)/.test(file.slice(root.length))) { res.writeHead(403).end('Forbidden'); return; }
  try {
    if ((await stat(file)).isDirectory()) { res.writeHead(301, { location: path.replace(/\/?$/, '/') }).end(); return; } // like the deployed Worker
    const body = await readFile(file);
    res.writeHead(200, { ...siteHeaders, 'content-type': (types[extname(file)] ?? 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' }).end(body);
  } catch { res.writeHead(404, { ...siteHeaders, 'content-type': 'text/html; charset=utf-8' }).end(await readFile(join(root, 'site', '404.html'))); }
}).listen(port, () => console.log(`Hevy tools: http://localhost:${port}`));
