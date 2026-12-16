import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.js';

test('worker: CORS preflight, path allowlist, key required, forwards key only', async () => {
  const opt = await worker.fetch(new Request('https://p.dev/v1/workouts', { method: 'OPTIONS' }));
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get('access-control-allow-origin'), 'https://p.dev'); // same-origin by default
  assert.equal((await worker.fetch(new Request('https://p.dev/other'))).status, 404); // no assets bound
  assert.equal(await (await worker.fetch(new Request('https://p.dev/healthz'))).text(), 'ok');
  const asset = await worker.fetch(new Request('https://p.dev/'), { ASSETS: { fetch: async () => new Response('<html>') } });
  assert.equal(await asset.text(), '<html>');
  assert.equal((await worker.fetch(new Request('https://p.dev/v1/workouts'))).status, 401);

  let seen;
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { seen = { url, init }; return new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  try {
    const res = await worker.fetch(new Request('https://p.dev/v1/workouts?page=2', { headers: { 'api-key': 'K', cookie: 'secret' } }), { ALLOWED_ORIGIN: 'https://me.dev' });
    assert.equal(seen.url, 'https://api.hevyapp.com/v1/workouts?page=2');
    assert.equal(seen.init.headers.get('api-key'), 'K');
    assert.equal(seen.init.headers.get('cookie'), null);
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://me.dev');
    assert.deepEqual(await res.json(), { ok: 1 });
  } finally { globalThis.fetch = real; }
});
