// One Worker for everything: serves the static site (env.ASSETS) and proxies /v1/* to the Hevy API.
// Same origin for site + API means the browser never hits CORS. Your API key only passes through; nothing is stored or logged.
//   npm run deploy        (builds dist/ and runs wrangler deploy; see README)
// To host the site elsewhere (e.g. GitHub Pages) and use this only as a proxy, set ALLOWED_ORIGIN to that site's origin.
const UPSTREAM = 'https://api.hevyapp.com';

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const origin = env.ALLOWED_ORIGIN ?? url.origin; // default: same-origin only
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'api-key, content-type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };

    if (url.pathname === '/healthz') return new Response('ok', { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });

    if (!url.pathname.startsWith('/v1/')) {
      // not an API path: serve the static site if bound, else 404
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404, headers: cors });
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const key = request.headers.get('api-key');
    if (!key) return new Response('Missing api-key header', { status: 401, headers: cors });

    const headers = new Headers({ 'api-key': key });
    const ct = request.headers.get('content-type');
    if (ct) headers.set('content-type', ct);
    const upstream = await fetch(UPSTREAM + url.pathname + url.search, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text(),
    });
    const resHeaders = new Headers(cors);
    resHeaders.set('content-type', upstream.headers.get('content-type') ?? 'application/json');
    resHeaders.set('cache-control', 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers: resHeaders });
  },
};
