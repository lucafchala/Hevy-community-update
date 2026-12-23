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

const withFetch = async (impl, fn) => { const real = globalThis.fetch; globalThis.fetch = impl; try { return await fn(); } finally { globalThis.fetch = real; } };
const tokenReq = (body, headers = {}) => new Request('https://p.dev/oauth/token', { method: 'POST', headers: { origin: 'https://p.dev', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const ENV = { HEVY_CLIENT_ID: 'cid', HEVY_CLIENT_SECRET: 'sec' };

test('worker: /oauth/config reports whether OAuth is set up (client id is public, the secret never shown)', async () => {
  assert.deepEqual(await (await worker.fetch(new Request('https://p.dev/oauth/config'), {})).json(), { enabled: false, client_id: null });
  const on = await (await worker.fetch(new Request('https://p.dev/oauth/config'), ENV)).json();
  assert.deepEqual(on, { enabled: true, client_id: 'cid' });
  assert.ok(!JSON.stringify(on).includes('sec'));
});

test('worker: /oauth/token swaps a code for tokens using the secret, server-side', async () => {
  let seen;
  const res = await withFetch(async (url, init) => { seen = { url, init }; return new Response('{"access_token":"a","refresh_token":"r"}', { status: 200, headers: { 'content-type': 'application/json' } }); },
    () => worker.fetch(tokenReq({ code: 'CODE' }), ENV));
  assert.equal(res.status, 200);
  assert.equal(seen.url, 'https://hevy.com/api/token');
  const form = new URLSearchParams(seen.init.body.toString());
  assert.equal(form.get('grant_type'), 'authorization_code');
  assert.equal(form.get('code'), 'CODE');
  assert.equal(form.get('client_id'), 'cid');
  assert.equal(form.get('client_secret'), 'sec');
  assert.deepEqual(await res.json(), { access_token: 'a', refresh_token: 'r' });
});

test('worker: /oauth/token refreshes, and rejects bad origin, wrong type, missing config and empty bodies', async () => {
  let form;
  await withFetch(async (url, init) => { form = new URLSearchParams(init.body.toString()); return new Response('{}'); }, () => worker.fetch(tokenReq({ refresh_token: 'RT' }), ENV));
  assert.equal(form.get('grant_type'), 'refresh_token');
  assert.equal(form.get('refresh_token'), 'RT');

  const never = async () => { throw new Error('must not call Hevy'); };
  await withFetch(never, async () => {
    assert.equal((await worker.fetch(tokenReq({ code: 'c' }, { origin: 'https://evil.dev' }), ENV)).status, 403);
    assert.equal((await worker.fetch(tokenReq({ code: 'c' }, { 'content-type': 'text/plain' }), ENV)).status, 415);
    assert.equal((await worker.fetch(tokenReq({ code: 'c' }), {})).status, 503);
    assert.equal((await worker.fetch(tokenReq({}), ENV)).status, 400);
    assert.equal((await worker.fetch(tokenReq(null), ENV)).status, 400);
    assert.equal((await worker.fetch(new Request('https://p.dev/oauth/token'), ENV)).status, 405);
  });
});

test('worker: /v1 accepts an OAuth bearer token and forwards only that', async () => {
  let seen;
  await withFetch(async (url, init) => { seen = init.headers; return new Response('{}'); },
    () => worker.fetch(new Request('https://p.dev/v1/routines', { headers: { authorization: 'Bearer T', cookie: 'x', 'api-key': 'ignored' } })));
  assert.equal(seen.get('authorization'), 'Bearer T');
  assert.equal(seen.get('api-key'), null);
  assert.equal(seen.get('cookie'), null);
});
