import test from 'node:test';
import assert from 'node:assert/strict';
import { makeState, buildAuthorizeUrl, parseCallback, toSession, mergeRefresh, needsRefresh, refreshRefused, authHeaders } from '../src/oauth.js';

test('oauth: authorize URL carries client id, redirect uri and state', () => {
  const u = new URL(buildAuthorizeUrl({ clientId: 'cid', redirectUri: 'https://x.dev/deload/', state: 'abc' }));
  assert.equal(u.origin + u.pathname, 'https://hevy.com/oauth/authorize');
  assert.equal(u.searchParams.get('client_id'), 'cid');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://x.dev/deload/');
  assert.equal(u.searchParams.get('state'), 'abc');
});

test('oauth: state is random hex', () => {
  const a = makeState(), b = makeState();
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(a, b);
});

test('oauth: callback parsing (code, denied, not a callback)', () => {
  assert.deepEqual(parseCallback('?code=C&state=S'), { code: 'C', state: 'S' });
  assert.deepEqual(parseCallback('?error=access_denied&state=S'), { error: 'access_denied', state: 'S' });
  assert.equal(parseCallback(''), null);
  assert.equal(parseCallback('?range=6'), null);
});

test('oauth: session expiry, refresh keeps the username, headers pick bearer over api key', () => {
  const s = toSession({ access_token: 'a', refresh_token: 'r', expires_in: 3600, user_id: 'u', username: 'jane' }, 1000);
  assert.equal(s.exp, 1000 + 3600_000);
  assert.equal(needsRefresh(s, 1000), false);
  assert.equal(needsRefresh(s, s.exp - 30_000), true); // inside the 60 s safety margin
  const r = mergeRefresh(s, { access_token: 'a2', refresh_token: 'r2', expires_in: 3600 }, 2000);
  assert.equal(r.access, 'a2');
  assert.equal(r.refresh, 'r2');
  assert.equal(r.username, 'jane'); // refresh responses omit it
  assert.deepEqual(authHeaders(s, 'KEY'), { Authorization: 'Bearer a' });
  assert.deepEqual(authHeaders(null, 'KEY'), { 'api-key': 'KEY' });
});

import { rememberState, takeState, STATE_TTL_MS } from '../src/oauth.js';
const fakeStore = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
test('state is remembered once, expires, and survives being read from another tab', () => {
  const st = fakeStore();
  rememberState(st, 'abc', 1000);
  assert.equal(takeState(st, 2000), 'abc');
  assert.equal(takeState(st, 2000), null); // one-time
  rememberState(st, 'old', 1000);
  assert.equal(takeState(st, 1000 + STATE_TTL_MS + 1), null); // expired
  assert.equal(takeState(fakeStore()), null);
});

test('a failed refresh only ends the session when Hevy refused the token', () => {
  for (const s of [400, 401, 403]) assert.equal(refreshRefused(s), true, String(s));
  for (const s of [undefined, 408, 429, 500, 502, 503]) assert.equal(refreshRefused(s), false, String(s)); // undefined = no network
});
