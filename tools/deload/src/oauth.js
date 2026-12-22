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
/** Did a failed refresh end the session? Only when Hevy refused the token; no network, a 5xx or a rate limit say nothing about it. */
export const refreshRefused = (status) => status >= 400 && status < 500 && status !== 408 && status !== 429;
export const authHeaders = (session, apiKey) => (session ? { Authorization: `Bearer ${session.access}` } : { 'api-key': apiKey });

// The sign-in "state" must survive the round trip even when the phone finishes it in another tab or browser window
// (for example the Hevy app hands the redirect to the default browser). localStorage is shared between tabs; sessionStorage is not.
// It is a one-time value that expires after 15 minutes. The tokens themselves still live only in sessionStorage.
export const STATE_TTL_MS = 15 * 60 * 1000;
export function rememberState(storage, state, now = Date.now()) {
  storage.setItem(STATE_KEY, JSON.stringify({ state, exp: now + STATE_TTL_MS }));
}
/** Returns the remembered state (once) or null if missing or expired. */
export function takeState(storage, now = Date.now()) {
  let v = null;
  try { v = JSON.parse(storage.getItem(STATE_KEY)); } catch { /* ignore */ }
  storage.removeItem(STATE_KEY);
  return v && typeof v.state === 'string' && v.exp > now ? v.state : null;
}
