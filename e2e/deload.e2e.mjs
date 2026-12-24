// Browser tests for the Deload Planner: the real UI in headless Chromium, Hevy's API mocked (no network, no real data).
// Run: npm run e2e   (needs `npx playwright install chromium` once; set CHROMIUM_PATH to use an existing browser)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { demoWorkouts, demoRoutines } from '../tools/deload/src/demo.js';

const PORT = 8123, BASE = `http://localhost:${PORT}`;
let server, browser;

before(async () => {
  server = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/deload/')).ok) break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
});
after(async () => { await browser?.close(); server?.kill(); });

// A phone-sized page that fails the test on any uncaught error or console error (except our own 404s for the Worker routes).
async function newPage(ctx, { lang = 'en' } = {}) {
  ctx ??= await browser.newContext({ viewport: { width: 390, height: 844 } });
  if (lang) await ctx.addInitScript((l) => { if (!localStorage.getItem('deload.lang')) localStorage.setItem('deload.lang', JSON.stringify(l)); }, lang);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/404|Failed to load resource/.test(m.text()) && page.errors.push(m.text()));
  return page;
}
const steps = (p) => p.$$eval('.step', (a) => a.filter((x) => !x.hidden).map((x) => x.dataset.step));
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const rows = (p) => p.$$eval('.ex:first-of-type tbody tr', (a) => a.map((r) => r.innerText.replace(/\s+/g, ' ').trim()));

async function mockWorker(ctx, { routines = demoRoutines(), folders = 403 } = {}) {
  const calls = [];
  await ctx.route('**/oauth/config', (r) => r.fulfill({ json: { enabled: true, client_id: 'abc' } }));
  await ctx.route('**/healthz', (r) => r.fulfill({ body: 'ok' }));
  await ctx.route('**/oauth/token', (r) => r.fulfill({ json: { access_token: 't', refresh_token: 'r', expires_in: 3600, username: 'tester' } }));
  await ctx.route('https://hevy.com/**', (r) => r.fulfill({ body: 'hevy' }));
  await ctx.route('**/v1/**', (r) => {
    const { pathname } = new URL(r.request().url()), method = r.request().method();
    calls.push(`${method} ${pathname}`);
    if (method !== 'GET') return r.fulfill({ json: { routine: [{ id: 'new' }] } });
    if (pathname === '/v1/workouts') return r.fulfill({ json: { page: 1, page_count: 1, workouts: demoWorkouts() } });
    if (pathname === '/v1/routines') return r.fulfill({ json: { page: 1, page_count: 1, routines } });
    if (folders === 403) return r.fulfill({ status: 403, json: {} });
    return r.fulfill({ json: { page: 1, page_count: 1, routine_folders: folders } });
  });
  return calls;
}

test('first visit: a flag popup asks for the language before anything else, and the choice is remembered', async () => {
  const p = await newPage(undefined, { lang: null });
  await p.goto(`${BASE}/deload/`);
  assert.equal(await p.$eval('#langDialog', (e) => e.open), true);
  assert.equal(await p.$$eval('#langDialog svg', (a) => a.length), 2); // one flag per language
  await p.keyboard.press('Escape');
  assert.equal(await p.$eval('#langDialog', (e) => e.open), true, 'Escape cannot skip the choice');
  await p.click('#langDialog [data-lang="pt"]');
  assert.equal(await p.$eval('#langDialog', (e) => e.open), false);
  assert.equal(await p.$eval('#progress', (e) => e.getAttribute('aria-label')), 'Progresso');
  assert.equal(await p.$eval('#lang', (e) => e.value), 'pt');
  await p.reload();
  assert.equal(await p.$eval('#langDialog', (e) => e.open), false, 'not asked again');
  assert.equal(await p.$eval('#lang', (e) => e.value), 'pt');
  assert.deepEqual(p.errors, []);
});

test('starts empty: nothing is shown until Hevy connects or the demo loads', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockWorker(ctx);
  const p = await newPage(ctx);
  await p.goto(`${BASE}/deload/`);
  assert.deepEqual(await steps(p), ['connect']);
  assert.equal(await p.$eval('#insight', (e) => e.innerHTML.length), 0);
  assert.ok(await noOverflow(p));
  assert.deepEqual(p.errors, []);
});

test('demo: connect -> check -> program -> plan, return week, and saving is blocked offline', async () => {
  const p = await newPage();
  await p.goto(`${BASE}/deload/?demo`);
  assert.deepEqual(await steps(p), ['check']);
  await p.click('#toProgram');
  assert.deepEqual(await steps(p), ['program']);
  assert.ok((await p.$$eval('.choice', (a) => a.length)) >= 2);
  await p.click('.choice[data-p="0"]');
  assert.deepEqual(await steps(p), ['plan']);
  const tabs = await p.$$eval('#tabs button', (a) => a.map((x) => x.textContent));
  assert.ok(tabs.length >= 2, `tabs: ${tabs}`);
  await p.click('#tabs button:nth-child(2)');
  assert.ok((await p.$$eval('.ex', (a) => a.length)) > 0);
  await p.click('[data-mode="return"]');
  assert.equal(await p.$eval('#styleBox', (e) => getComputedStyle(e).display), 'none');
  await p.click('[data-mode="deload"]');
  assert.match(await p.$eval('#save', (e) => e.textContent), /^Connect Hevy to save$/);
  assert.ok(await noOverflow(p));
  assert.deepEqual(p.errors, []);
});

test('custom profile: sliders change the plan; per-rep-range cuts only touch their own lifts', async () => {
  const p = await newPage();
  await p.goto(`${BASE}/deload/?demo`);
  await p.click('#toProgram'); await p.click('.choice[data-p="0"]');
  await p.click('#presets button[data-p="custom"]');
  const set = (id, v) => p.$eval(id, (e, val) => { e.value = val; e.dispatchEvent(new Event('input')); }, v);
  await set('#cSets', 0); await set('#cLoad', 0); await set('#cReps', 0);
  const before = await rows(p);
  await set('#cLoad', 20);
  const after = await rows(p);
  assert.notDeepEqual(before, after, 'load slider changes the first exercise');
  assert.match(await p.$eval('#vLoad', (e) => e.textContent), /20%/);

  // per rep range: cut only the strength zone's load; moderate and high stay untouched
  await set('#cLoad', 0);
  await p.check('#cZones');
  assert.equal(await p.$eval('#zoneBox', (e) => e.hidden), false);
  assert.equal(await p.$eval('#cLoad', (e) => e.closest('label').hidden), true);
  const flat = await p.$$eval('.ex tbody td', (a) => a.map((x) => x.innerText).join('|'));
  await set('#zW_high', 30);
  assert.notEqual(await p.$$eval('.ex tbody td', (a) => a.map((x) => x.innerText).join('|')), flat, 'high-rep zone cut changes the plan');
  await set('#zW_high', 0);
  assert.equal(await p.$$eval('.ex tbody td', (a) => a.map((x) => x.innerText).join('|')), flat, 'back to no cut = original plan');
  // the choice survives a reload
  await set('#zW_high', 25);
  await p.reload();
  await p.click('#toProgram'); await p.click('.choice[data-p="0"]');
  await p.click('#presets button[data-p="custom"]');
  assert.equal(await p.isChecked('#cZones'), true);
  assert.equal(await p.$eval('#zW_high', (e) => e.value), '25');
  assert.deepEqual(p.errors, []);
});

test('a history older than the chosen range still lets you pick a longer one', async () => {
  const p = await newPage();
  await p.clock.install({ time: Date.now() });
  await p.goto(`${BASE}/deload/?demo`);
  // same data, seen a year from now with the default range (6 months)
  const old = await p.evaluate(async () => {
    const { demoWorkouts } = await import('/deload/src/demo.js');
    return JSON.stringify(demoWorkouts().map((w) => ({ ...w, start_time: new Date(Date.parse(w.start_time) - 365 * 864e5).toISOString() })));
  });
  await p.goto(`${BASE}/deload/`);
  await p.$eval('#pasteW', (e, v) => { e.value = v; }, old);
  await p.$eval('#loadPaste', (e) => e.click());
  assert.match(await p.$eval('#insight', (e) => e.textContent), /No workouts in this period/);
  await p.selectOption('#range', '0');
  assert.equal(await p.$eval('#toProgram', (e) => e.hidden), false);
  assert.deepEqual(p.errors, []);
});

test('Disconnect takes the data and the API key off the page', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockWorker(ctx);
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); sessionStorage.setItem('deload.oauth', JSON.stringify({ access: 'a', refresh: 'r', exp: Date.now() + 3.6e6, username: 'tester' })); } });
  const p = await newPage(ctx);
  await p.goto(`${BASE}/deload/`);
  await p.waitForSelector('#whoText');
  await p.$eval('#key', (e) => { e.value = 'my-key'; });
  await p.$eval('#disconnect', (e) => e.click());
  assert.deepEqual(await steps(p), ['connect']);
  assert.equal(await p.$eval('#key', (e) => e.value), '');
  assert.equal(await p.evaluate(() => sessionStorage.getItem('deload.oauth')), null);
  assert.equal(await p.isVisible('#whoami'), false);
  assert.deepEqual(p.errors, []);
});

test('signed in: reads workouts, "Save all" posts every routine into the Deload folder, folder 403 is tolerated', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const calls = await mockWorker(ctx);
  await ctx.addInitScript(() => sessionStorage.setItem('deload.oauth', JSON.stringify({ access: 'a', refresh: 'r', exp: Date.now() + 3.6e6, username: 'tester' })));
  const p = await newPage(ctx);
  await p.goto(`${BASE}/deload/`);
  await p.waitForSelector('#whoText');
  assert.match(await p.$eval('#whoText', (e) => e.textContent), /tester/);
  await p.click('#toProgram');
  await p.click('.choice[data-p="0"]');
  assert.equal(await p.$eval('#saveAll', (e) => e.hidden), false);
  await p.click('#saveAll');
  await p.waitForFunction(() => /Saved/.test(document.querySelector('#saveMsg')?.textContent ?? ''));
  const posts = calls.filter((c) => c.startsWith('POST /v1/routines'));
  assert.ok(posts.length >= 2, `posts: ${calls}`);
  assert.deepEqual(p.errors, []);
});

// Opens the plan with "Save all" ready. `onWrite(n, body)` answers the n-th POST /v1/routines (null = the usual success).
async function signedInPlan({ folderPages, onWrite, session = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockWorker(ctx);
  const posts = { routines: [], folders: 0 };
  await ctx.route('**/v1/routines', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    posts.routines.push(r.request().postDataJSON().routine);
    await new Promise((ok) => setTimeout(ok, 150));
    return r.fulfill(onWrite?.(posts.routines.length) ?? { json: { routine: [{ id: 'new' }] } });
  });
  if (folderPages) await ctx.route('**/v1/routine_folders*', (r) => {
    if (r.request().method() === 'POST') { posts.folders++; return r.fulfill({ json: { routine_folder: { id: 999 } } }); }
    const page = Number(new URL(r.request().url()).searchParams.get('page'));
    return r.fulfill({ json: { page, page_count: folderPages.length, routine_folders: folderPages[page - 1] } });
  });
  await ctx.addInitScript((x) => { if (!sessionStorage.getItem('deload.oauth')) sessionStorage.setItem('deload.oauth', JSON.stringify({ access: 'a', refresh: 'r', exp: Date.now() + 3.6e6, username: 'tester', ...x })); }, session);
  const p = await newPage(ctx);
  await p.goto(`${BASE}/deload/`);
  await p.waitForSelector('#toProgram:not([hidden])');
  await p.click('#toProgram'); await p.click('.choice[data-p="0"]');
  return { ctx, p, posts };
}
const saveMsg = (p, re) => p.waitForFunction((x) => new RegExp(x).test(document.querySelector('#saveMsg')?.textContent ?? ''), re);

test('a double tap on Save creates one routine, not two', async () => {
  const { p, posts } = await signedInPlan();
  await p.dblclick('#save');
  await saveMsg(p, 'Saved'); await p.waitForTimeout(500);
  assert.equal(posts.routines.length, 1);
});

test('"Save all" after a failure halfway sends only the missing routines', async () => {
  const { p, posts } = await signedInPlan({ onWrite: (n) => (n === 2 ? { status: 500, json: {} } : null) });
  await p.click('#saveAll'); await saveMsg(p, '500');
  await p.click('#saveAll'); await saveMsg(p, 'Saved');
  const titles = posts.routines.map((r) => r.title);
  assert.equal(titles.length, new Set(titles).size + 1, `only the failed one is sent twice: ${titles}`);
  assert.equal(titles[1], titles[2]);
});

test('the "Deload" folder is found past the first page of folders', async () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, title: `Block ${i + 1}` }));
  const { p, posts } = await signedInPlan({ folderPages: [many, [{ id: 77, title: 'Deload' }]] });
  await p.click('#save'); await saveMsg(p, 'Saved');
  assert.equal(posts.folders, 0, 'no second Deload folder');
  assert.equal(posts.routines[0].folder_id, 77);
  assert.match(await p.$eval('#saveMsg', (e) => e.textContent), /to the “Deload” folder/);
});

test('without access to the folders, "Saved" does not claim the routine is in the Deload folder', async () => {
  const { ctx, p, posts } = await signedInPlan();
  await ctx.route('**/v1/routine_folders*', (r) => r.fulfill({ status: 403, json: {} }));
  await p.click('#save'); await saveMsg(p, 'Saved');
  assert.equal(posts.routines[0].folder_id, 'demo-ul', 'it stays next to the original routine');
  assert.match(await p.$eval('#saveMsg', (e) => e.textContent), /outside the “Deload” folder/);
});

test('a history longer than what the page loads says so under "All time"', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockWorker(ctx);
  const all = demoWorkouts(); let asked = 0;
  await ctx.route('**/v1/workouts*', (r) => { asked++; const page = Number(new URL(r.request().url()).searchParams.get('page')); return r.fulfill({ json: { page, page_count: 40, workouts: page <= 6 ? all.slice((page - 1) * 10, page * 10) : [] } }); });
  await ctx.addInitScript(() => sessionStorage.setItem('deload.oauth', JSON.stringify({ access: 'a', refresh: 'r', exp: Date.now() + 3.6e6, username: 'tester' })));
  const p = await newPage(ctx);
  await p.goto(`${BASE}/deload/`);
  await p.waitForSelector('#range', { state: 'attached' });
  await p.evaluate(() => { document.querySelector('#range').closest('details').open = true; });
  await p.selectOption('#range', '0');
  assert.match(await p.$eval('.rangebar .hint', (e) => e.textContent), /the most this page loads/);
  await p.selectOption('#range', '1');
  assert.match(await p.$eval('.rangebar .hint', (e) => e.textContent), /in range/);
  assert.equal(asked, 12);
  assert.ok(await noOverflow(p));
  assert.deepEqual(p.errors, []);
});

test('"Saved" goes away when the plan changes, and saving offline asks to check the connection', async () => {
  const { ctx, p } = await signedInPlan();
  await p.click('#save'); await saveMsg(p, 'Saved');
  await p.click('#presets button[data-p="light"]');
  assert.equal(await p.$eval('#saveMsg', (e) => e.textContent), '', 'the message was about the previous plan');
  assert.equal(await p.evaluate(() => document.activeElement?.dataset.p), 'light', 'keyboard focus stays on the chosen preset');
  await ctx.route('**/v1/**', (r) => r.abort());
  await p.click('#save'); await saveMsg(p, 'Check your connection');
  assert.equal(await p.$eval('#save', (e) => e.disabled), false, 'can try again');
});

test('chart: a week can be marked from the keyboard and keeps the focus', async () => {
  const p = await newPage();
  await p.goto(`${BASE}/deload/?demo`);
  await p.click('.chartbox summary');
  const week = await p.$eval('.chart .hit[aria-pressed=false]', (e) => { e.focus(); return e.dataset.start; });
  await p.keyboard.press('Enter');
  assert.equal(await p.$eval(`.chart .hit[data-start="${week}"]`, (e) => e.getAttribute('aria-pressed')), 'true');
  assert.equal(await p.evaluate(() => document.activeElement?.dataset.start), week);
  assert.deepEqual(p.errors, []);
});

test('a token refresh that fails for a moment does not end the session', async () => {
  const { ctx, p, posts } = await signedInPlan();
  await p.evaluate(() => sessionStorage.setItem('deload.oauth', JSON.stringify({ ...JSON.parse(sessionStorage.getItem('deload.oauth')), exp: 1 })));
  let token = 503;
  await ctx.route('**/oauth/token', (r) => (token === 200 ? r.fallback() : r.fulfill({ status: token, json: {} })));
  await p.reload();
  await p.waitForFunction(() => /503/.test(document.querySelector('#status').textContent));
  assert.equal(await p.$eval('#connectedBox', (e) => e.hidden), false, 'still connected');
  token = 200;
  await p.click('#reloadLive');
  await p.waitForSelector('#toProgram:not([hidden])');
  assert.equal(posts.routines.length, 0);
});

test('OAuth redirect can land in a different tab than the one that started the sign-in', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockWorker(ctx);
  const p1 = await newPage(ctx);
  await p1.goto(`${BASE}/deload/`);
  await Promise.all([p1.waitForURL(/hevy\.com/), p1.click('#oauthConnect')]);
  const state = new URL(p1.url()).searchParams.get('state');
  const p2 = await newPage(ctx); // phones often hand the redirect to another browser tab
  await p2.goto(`${BASE}/deload/?code=xyz&state=${state}`);
  await p2.waitForSelector('#whoText');
  assert.match(await p2.$eval('#whoText', (e) => e.textContent), /tester/);
  assert.deepEqual(await steps(p2), ['check']);
  assert.equal(new URL(p2.url()).search, '', 'code and state are removed from the URL');
});

test('a wrong OAuth state is rejected and nothing connects', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockWorker(ctx);
  const p = await newPage(ctx);
  await p.goto(`${BASE}/deload/?code=xyz&state=forged`);
  await p.waitForTimeout(500);
  assert.deepEqual(await steps(p), ['connect']);
});

test('Portuguese and dark mode render without overflow', async () => {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, colorScheme: 'dark', locale: 'pt-BR' });
  const p = await newPage(ctx, { lang: 'pt' });
  await p.goto(`${BASE}/deload/?demo`);
  await p.click('#toProgram'); await p.click('.choice[data-p="0"]');
  assert.ok(await noOverflow(p));
  assert.match(await p.$eval('#presets', (e) => e.textContent), /Personalizado/);
  assert.deepEqual(p.errors, []);
});

test('"Works with Hevy" badge is shown, links out, and is served from our own origin (demo contacts no third party)', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const hosts = new Set();
  ctx.on('request', (r) => hosts.add(new URL(r.url()).host));
  const p = await newPage(ctx);
  await p.goto(`${BASE}/deload/?demo`);
  await p.waitForSelector('.hevy-badge img');
  assert.ok(await p.$eval('.hevy-badge img', (i) => i.complete && i.naturalWidth > 0), 'badge image loads');
  assert.match(await p.$eval('.hevy-badge', (a) => a.href), /^https:\/\/www\.hevyapp\.com\/\?utm_source=deload_planner/);
  assert.equal(await p.$eval('.hevy-badge img', (i) => i.alt), 'Works with Hevy');
  assert.deepEqual([...hosts].filter((h) => h !== `localhost:${PORT}`), [], 'no request leaves our origin');
  assert.ok(await noOverflow(p));
});

test('security headers: every page works under the deployed policy, injected scripts do not run, a custom proxy still connects', async () => {
  const headers = (await fetch(`${BASE}/deload/`)).headers;
  assert.match(headers.get('content-security-policy'), /script-src 'self';.*frame-ancestors 'none'/);
  assert.equal(headers.get('x-frame-options'), 'DENY');

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockWorker(ctx);
  const p = await newPage(ctx);
  for (const path of ['/', '/pt/', '/privacy/', '/pt/privacy/', '/terms/', '/pt/terms/', '/deload/']) {
    await p.goto(BASE + path, { waitUntil: 'networkidle' });
    assert.deepEqual(p.errors, [], `${path} breaks no rule`);
  }

  const reached = [];
  await ctx.route('https://proxy.example/**', (r) => { reached.push(r.request().method()); return r.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } }); });
  await p.evaluate(() => fetch('https://proxy.example/v1/workouts'));
  assert.deepEqual(reached, ['GET'], 'connect-src lets the "Proxy URL" setting work');

  await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<img src="/missing.png" onerror="window.__ran = 1">'; document.body.append(d); const s = document.createElement('script'); s.textContent = 'window.__ran = 2'; document.body.append(s); });
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__ran), undefined, 'inline code stays blocked');
});

test('a wrong address shows a page with a way back, not a blank screen', async () => {
  const p = await newPage();
  const r = await p.goto(BASE + '/nope');
  assert.equal(r.status(), 404);
  assert.equal(await p.textContent('h1'), 'Page not found');
  assert.ok(await noOverflow(p));
  assert.deepEqual(p.errors, []);
  await p.click('.btn.primary');
  assert.equal(new URL(p.url()).pathname, '/');
});
