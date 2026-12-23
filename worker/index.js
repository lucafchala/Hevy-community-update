// One Worker for everything: serves the static site (env.ASSETS), proxies /v1/* to the Hevy API, and does the
// OAuth code exchange (the only step that needs the client secret). Nothing is stored or logged.
//   npm run deploy        (builds dist/ and runs wrangler deploy; see README)
//   npx wrangler secret put HEVY_CLIENT_SECRET     (OAuth; HEVY_CLIENT_ID is a plain var in wrangler.toml)
// To host the site elsewhere (e.g. GitHub Pages) and use this only as a proxy, set ALLOWED_ORIGIN to that site's origin.
const UPSTREAM = 'https://api.hevyapp.com';
const TOKEN_URL = 'https://hevy.com/api/token';

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });

// POST /oauth/token  {code} or {refresh_token}  ->  Hevy's token response. The client secret never leaves the Worker.
async function oauthToken(request, env, url, cors) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, cors);
  if (!env.HEVY_CLIENT_ID || !env.HEVY_CLIENT_SECRET) return json({ error: 'oauth_not_configured' }, 503, cors);
  const origin = request.headers.get('origin');
  if (origin !== url.origin && origin !== env.ALLOWED_ORIGIN) return json({ error: 'bad_origin' }, 403, cors); // browser calls from our own page only
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) return json({ error: 'json_required' }, 415, cors);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400, cors); }
  if (!body || typeof body !== 'object') return json({ error: 'bad_json' }, 400, cors); // `null` is valid JSON

  const form = new URLSearchParams({ client_id: env.HEVY_CLIENT_ID, client_secret: env.HEVY_CLIENT_SECRET });
  if (typeof body.code === 'string' && body.code) { form.set('grant_type', 'authorization_code'); form.set('code', body.code); }
  else if (typeof body.refresh_token === 'string' && body.refresh_token) { form.set('grant_type', 'refresh_token'); form.set('refresh_token', body.refresh_token); }
  else return json({ error: 'code_or_refresh_token_required' }, 400, cors);

  const upstream = await fetch(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form });
  return new Response(upstream.body, { status: upstream.status, headers: { ...cors, 'content-type': upstream.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' } });
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const origin = env.ALLOWED_ORIGIN ?? url.origin; // default: same-origin only
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'api-key, authorization, content-type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };

    if (url.pathname === '/healthz') return new Response('ok', { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });

    // The page asks this to decide whether to show "Connect with Hevy". The client id is public by design.
    if (url.pathname === '/oauth/config') {
      return json({ enabled: !!(env.HEVY_CLIENT_ID && env.HEVY_CLIENT_SECRET), client_id: env.HEVY_CLIENT_ID ?? null }, 200, cors);
    }
    if (url.pathname === '/oauth/token') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      return oauthToken(request, env, url, cors);
    }

    if (!url.pathname.startsWith('/v1/')) {
      // not an API path: serve the static site if bound, else 404
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404, headers: cors });
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    // Either a personal API key (api-key header) or an OAuth access token (Authorization: Bearer ...); forward only that.
    const key = request.headers.get('api-key');
    const bearer = request.headers.get('authorization');
    if (!key && !bearer) return new Response('Missing api-key or Authorization header', { status: 401, headers: cors });

    const headers = new Headers();
    if (bearer) headers.set('authorization', bearer); else headers.set('api-key', key);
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
