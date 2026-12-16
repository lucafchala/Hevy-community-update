// Tiny CORS proxy for the Hevy public API so the planner can run from any static host.
// Deploy your own copy (your API key only passes through your own Worker; nothing is stored or logged):
//   cd worker && npx wrangler deploy      (set ALLOWED_ORIGIN to your site's origin to lock it down)
const UPSTREAM = 'https://api.hevyapp.com';

export default {
  async fetch(request, env = {}) {
    const origin = env.ALLOWED_ORIGIN ?? '*';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'api-key, content-type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    if (!url.pathname.startsWith('/v1/')) return new Response('Not found', { status: 404, headers: cors });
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
    return new Response(upstream.body, { status: upstream.status, headers: resHeaders });
  },
};
