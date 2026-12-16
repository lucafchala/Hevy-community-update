// "Connect with Hevy" (OAuth authorization-code flow). Pure helpers, no DOM, so they are unit-tested.
// The browser sends the user to Hevy, Hevy sends them back with ?code=...&state=..., and our Worker swaps the code for
// tokens (the client secret only ever lives in the Worker). Tokens are kept in sessionStorage: gone when the tab closes.
export const AUTHORIZE_URL = 'https://hevy.com/oauth/authorize';
export const SESSION_KEY = 'deload.oauth';
export const STATE_KEY = 'deload.oauth.state';

export function makeState(bytes = 16, cryptoImpl = globalThis.crypto) {
  const b = cryptoImpl.getRandomValues(new Uint8Array(bytes));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function buildAuthorizeUrl({ clientId, redirectUri, state }) {
  const u = new URL(AUTHORIZE_URL);
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('state', state);
  return u.toString();
}

// -> { code, state } | { error } | null (not a callback)
export function parseCallback(search) {
  const p = new URLSearchParams(search);
  if (p.has('error')) return { error: p.get('error'), state: p.get('state') };
  if (p.has('code')) return { code: p.get('code'), state: p.get('state') };
  return null;
}

// Hevy token response -> what we keep. expires_in is seconds (3600).
export function toSession(res, now = Date.now()) {
  return { access: res.access_token, refresh: res.refresh_token, exp: now + (Number(res.expires_in) || 3600) * 1000, userId: res.user_id ?? null, username: res.username ?? null };
}
// A refresh response has no username (docs): keep the one we already had.
export function mergeRefresh(prev, res, now = Date.now()) {
  const next = toSession(res, now);
  return { ...next, userId: next.userId ?? prev?.userId ?? null, username: next.username ?? prev?.username ?? null };
}
export const needsRefresh = (s, now = Date.now(), skewMs = 60_000) => !!s && now >= s.exp - skewMs;
export const authHeaders = (session, apiKey) => (session ? { Authorization: `Bearer ${session.access}` } : { 'api-key': apiKey });
