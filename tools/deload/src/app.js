// UI controller: wires the DOM in index.html to the pure modules (deload, auto, series, chart, backtest, card).
// No framework and no build step. State lives in S; render functions redraw from S.
import { PRESETS, ZONES, deloadExercises, returnExercises, toCreateRoutineBody } from './deload.js';
import { analyze } from './auto.js';
import { buildSeries } from './series.js';
import { RANGES, DEFAULT_RANGE, scopeWorkouts } from './range.js';
import { volumeChartSVG } from './chart.js';
import { backtest } from './backtest.js';
import { demoWorkouts } from './demo.js';
import { cardModel, drawCard } from './card.js';
import { fmtWeight, stepChoices } from './units.js';
import { makeState, buildAuthorizeUrl, parseCallback, toSession, mergeRefresh, needsRefresh, authHeaders, SESSION_KEY, STATE_KEY } from './oauth.js';
import { t, setLang, getLang, detectLang, LANGS, reasonText } from './i18n.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: keep in memory only */ } },
};

const S = {
  src: 'api', workouts: [], templates: [], routine: null, preset: 'standard', presetTouched: false, mode: 'deload',
  analysis: null, live: false, out: null,
  unit: store.get('deload.unit', 'kg'), range: store.get('deload.range', DEFAULT_RANGE), all: [], marks: store.get('deload.marks', { add: [], remove: [] }),
};
setLang(store.get('deload.lang', detectLang()));

const pct = (m) => (m === 1 ? t('same') : `${m > 1 ? '+' : '−'}${Math.round(Math.abs(1 - m) * 100)}%`);
const shortDate = (ms) => new Intl.DateTimeFormat(getLang(), { month: 'short', day: 'numeric' }).format(ms);
const say = (text, cls = '') => { $('status').className = 'msg ' + cls; $('status').textContent = text; };
const presetName = (k) => t(`preset_${k}`);

// ---------- static text, language, units ----------
function applyI18n() {
  document.documentElement.lang = getLang();
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  if (sameOrigin) $('proxy').placeholder = t('proxy_same');
}
function buildSelects() {
  $('lang').innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('lang').value = getLang(); $('unit').value = S.unit;
  const keep = $('step').value;
  $('step').innerHTML = `<option value="auto">${t('auto')}</option>` + stepChoices(S.unit).map(([l, kg]) => `<option value="${kg}">${l}</option>`).join('');
  if ([...$('step').options].some((o) => o.value === keep)) $('step').value = keep;
}
$('lang').onchange = () => { setLang($('lang').value); store.set('deload.lang', getLang()); refreshAll(); };
$('unit').onchange = () => { S.unit = $('unit').value; store.set('deload.unit', S.unit); $('step').value = 'auto'; refreshAll(); };

// ---------- data source tabs ----------
document.querySelectorAll('[data-src]').forEach((b) => b.onclick = () => {
  S.src = b.dataset.src;
  document.querySelectorAll('[data-src]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  document.querySelectorAll('[data-pane]').forEach((p) => p.hidden = p.dataset.pane !== S.src);
});

const asTemplate = (w, kind) => ({ kind, title: w.title ?? 'Routine', date: w.start_time ? Date.parse(w.start_time) : null, folder_id: w.folder_id ?? null, notes: w.notes ?? w.description ?? '', exercises: w.exercises });

function reanalyze() {
  S.analysis = S.workouts.length ? analyze(S.workouts, Date.now(), { marks: S.marks }) : null;
  if (!S.presetTouched && S.analysis?.preset) S.preset = S.analysis.preset;
}

function setData(workouts, routines = []) {
  S.all = workouts; S.workouts = scopeWorkouts(workouts, S.range);
  S.templates = [...routines.map((r) => asTemplate(r, 'routine')), ...workouts.slice(0, 8).map((w) => asTemplate(w, 'workout'))].filter((t0) => t0.exercises?.length);
  S.routine = S.templates[0] ?? null;
  S.presetTouched = false;
  reanalyze();
  refreshAll();
}
const templateLabel = (x) => `${t(x.kind === 'routine' ? 'kind_routine' : 'kind_workout')}: ${x.title}${x.date ? ' · ' + shortDate(x.date) : ''}`;
$('template').onchange = () => { S.routine = S.templates[$('template').value]; renderPlan(); };

$('loadDemo').onclick = () => { S.live = false; S.pasted = false; setData(demoWorkouts()); say(t('st_demo'), 'ok'); };

// ---------- Hevy API (same-origin Worker when hosted, else direct / proxy) ----------
let sameOrigin = false;
fetch('/healthz', { cache: 'no-store' }).then((r) => r.text()).then((x) => { sameOrigin = x === 'ok'; if (sameOrigin) $('proxy').placeholder = t('proxy_same'); }).catch(() => {});
const base = () => $('proxy').value.trim().replace(/\/$/, '') || (sameOrigin ? location.origin : 'https://api.hevyapp.com');

// ---------- OAuth session (sessionStorage: cleared when the tab closes) ----------
const OAUTH = { enabled: false, clientId: null };
let session = (() => { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; } })();
const saveSession = (x) => { session = x; try { x ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(x)) : sessionStorage.removeItem(SESSION_KEY); } catch { /* keep in memory */ } };

async function tokenCall(payload) {
  const res = await fetch(location.origin + '/oauth/token', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  if (!res.ok) throw new Error('token ' + res.status);
  return res.json();
}
let refreshing = null; // refresh tokens are single-use: never refresh twice at once
function refreshSession() {
  refreshing ??= tokenCall({ refresh_token: session.refresh })
    .then((r) => { saveSession(mergeRefresh(session, r)); })
    .catch(() => { saveSession(null); renderConnection(); throw new Error(t('oauth_session')); })
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function api(method, path, body, retried = false) {
  if (session && needsRefresh(session)) await refreshSession();
  const res = await fetch(base() + path, {
    method,
    headers: { ...authHeaders(session, $('key').value.trim()), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && session && !retried) { await refreshSession(); return api(method, path, body, true); }
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? t('err_key') : t('err_api', { n: res.status }));
  return res.json().catch(() => ({}));
}
async function pages(path, field, max) {
  const all = [];
  for (let p = 1; p <= max; p++) {
    const j = await api('GET', `${path}?page=${p}&pageSize=10`);
    all.push(...j[field]);
    if (p >= (j.page_count ?? 1)) break;
    say(t('st_loading', { what: field, n: all.length }));
  }
  return all;
}
async function loadLive() {
  try {
    say(t('st_conn'));
    const [workouts, routines] = await Promise.all([pages('/v1/workouts', 'workouts', 12), pages('/v1/routines', 'routines', 3)]);
    S.live = true; S.pasted = false; setData(workouts, routines);
    say(t('st_loaded', { w: t('n_workouts', { n: workouts.length }), r: t('n_routines', { n: routines.length }) }), 'ok');
  } catch (e) { say(e instanceof TypeError ? t('err_cors') : e.message, 'err'); }
}
$('loadApi').onclick = () => {
  if (!$('key').value.trim()) return say(t('st_key'), 'err');
  return loadLive();
};

// ---------- Connect with Hevy (OAuth) ----------
const redirectUri = () => location.origin + '/deload/'; // must match a redirect URI registered in the Hevy developer portal
function renderConnection() {
  $('oauthBox').hidden = !OAUTH.enabled || !!session;
  $('connectedBox').hidden = !session;
  if (session) $('connectedAs').textContent = t('connected_as', { name: session.username ? '@' + session.username : 'Hevy' });
}
$('oauthConnect').onclick = () => {
  const state = makeState();
  try { sessionStorage.setItem(STATE_KEY, state); } catch { return say(t('oauth_err'), 'err'); }
  location.assign(buildAuthorizeUrl({ clientId: OAUTH.clientId, redirectUri: redirectUri(), state }));
};
$('disconnect').onclick = () => { saveSession(null); S.live = false; renderConnection(); renderBanner(); renderPlan(); say(''); };
$('reloadLive').onclick = loadLive;

async function finishOAuthIfCallback() {
  const cb = parseCallback(location.search);
  if (!cb) return;
  history.replaceState(null, '', location.pathname); // drop code/state from the address bar and history
  document.querySelector('[data-src="api"]')?.click();
  const expected = sessionStorage.getItem(STATE_KEY); sessionStorage.removeItem(STATE_KEY);
  if (cb.error) return say(cb.error === 'access_denied' ? t('oauth_denied') : t('oauth_err'), 'err');
  if (!expected || cb.state !== expected) return say(t('oauth_state'), 'err');
  try { saveSession(toSession(await tokenCall({ code: cb.code }))); renderConnection(); await loadLive(); }
  catch { say(t('oauth_err'), 'err'); }
}
const forceDemo = new URLSearchParams(location.search).has('demo'); // /deload/?demo always opens on sample data
async function initOAuth() {
  try {
    const c = await (await fetch('/oauth/config', { cache: 'no-store' })).json();
    OAUTH.enabled = !!c.enabled; OAUTH.clientId = c.client_id; sameOrigin = true; // the Worker answered, so /v1 is proxied on this origin
  } catch { /* static hosting without the Worker: API key / paste only */ }
  renderConnection();
  await finishOAuthIfCallback();
  if (forceDemo) document.querySelector('[data-src="demo"]')?.click();
  else if (session && !S.live) loadLive();
}
initOAuth();
$('loadPaste').onclick = () => {
  try {
    const w = $('pasteW').value.trim() ? JSON.parse($('pasteW').value) : [];
    const r = $('pasteR').value.trim() ? JSON.parse($('pasteR').value) : null;
    S.live = false; S.pasted = true; setData(Array.isArray(w) ? w : w.workouts, r ? [r] : []);
    say(t('st_paste'), 'ok');
  } catch { say(t('err_json'), 'err'); }
};

// ---------- insight: verdict, chart (tap to mark deloads), backtest ----------
function toggleMark(start) {
  const m = S.marks, has = (arr) => arr.includes(start), drop = (arr) => arr.filter((x) => x !== start);
  const isDeload = buildSeries(S.workouts, Date.now(), { marks: m, keepBreaks: true }).find((s) => s.start === start)?.deload;
  if (isDeload) { if (has(m.add)) m.add = drop(m.add); else m.remove = [...m.remove, start]; }
  else if (has(m.remove)) m.remove = drop(m.remove);
  else m.add = [...m.add, start];
  store.set('deload.marks', m);
  reanalyze(); renderInsight(); renderPresets(); renderPlan();
}

function setRange(months) {
  S.range = months; store.set('deload.range', months);
  S.workouts = scopeWorkouts(S.all, months);
  S.presetTouched = false;
  reanalyze(); renderInsight(); renderPresets(); renderPlan();
}

function renderInsight() {
  const a = S.analysis, el = $('insight');
  if (!a) { el.innerHTML = `<h2>${t('need_q')}</h2><div class="empty">${t('need_empty')}</div>`; return; }
  const narrow = window.innerWidth < 600;
  const all = buildSeries(S.workouts, Date.now(), { marks: S.marks, keepBreaks: true });
  const series = all; // the chart follows the chosen range
  const rows = backtest(S.workouts, Date.now(), narrow ? 12 : 16, { marks: S.marks });
  const hasMarks = S.marks.add.length + S.marks.remove.length > 0;
  const rangeBar = `<div class="rangebar"><label>${t('range_label')}
      <select id="range">${RANGES.map((m) => `<option value="${m}"${m === S.range ? ' selected' : ''}>${t(m ? 'range_m' : 'range_all', { n: m })}</option>`).join('')}</select></label>
      <span class="hint">${t('range_note', { w: t('n_workouts', { n: S.workouts.length }) })}</span></div>`;
  el.innerHTML = `<h2>${t('need_q')}</h2>${rangeBar}
    <div class="verdict">
      <span class="pill ${a.due ? 'warn' : 'ok'}">${t(a.due ? 'rec_yes' : 'rec_no')}</span>
      <b>${a.due ? t('verdict_yes', { preset: presetName(a.preset) }) : t('verdict_no')}</b>
    </div>
    <ul class="why">${a.reasonItems.map((r) => `<li>${esc(reasonText(r))}</li>`).join('')}</ul>
    ${volumeChartSVG(series, { ...(narrow ? { width: 400, height: 230 } : {}), locale: getLang(), unit: S.unit, deloadLabel: t('chart_deload') })}
    <div class="legend"><span><i style="background:var(--bar)"></i>${t('lg_volume')}</span><span><i style="background:var(--warn)"></i>${t('lg_deload')}</span><span><i style="background:var(--bar-part)"></i>${t('lg_current')}</span><span><i style="background:var(--line-c);height:3px;vertical-align:3px"></i>${t('lg_strength')}</span></div>
    <div class="chart-hint hint"><span>${t('chart_hint')}</span>${hasMarks ? `<button class="linkbtn" id="resetMarks">${t('chart_reset')}</button>` : ''}</div>
    ${rows.length ? `<details style="margin-top:14px"><summary>${t('backtest_sum')}</summary>
      <div class="bt">${rows.map((r) => `<span class="${r.due ? 'due' : ''}" title="${shortDate(r.weekStart)}"></span>`).join('')}</div>
      <p class="hint" style="margin-top:6px">${t('backtest_hint')}</p></details>` : ''}`;
  $('range').onchange = (e) => setRange(+e.target.value);
  el.querySelectorAll('rect[data-start]').forEach((r) => r.onclick = () => toggleMark(+r.dataset.start));
  const rb = $('resetMarks'); if (rb) rb.onclick = () => { S.marks = { add: [], remove: [] }; store.set('deload.marks', S.marks); reanalyze(); renderInsight(); renderPresets(); renderPlan(); };
}

// ---------- plan ----------
function renderPresets() {
  $('presets').innerHTML = Object.keys(PRESETS).map((k) => `<button data-p="${k}" aria-pressed="${k === S.preset}">${presetName(k)}</button>`).join('');
  $('presets').querySelectorAll('button').forEach((b) => b.onclick = () => { S.preset = b.dataset.p; S.presetTouched = true; renderPresets(); renderPlan(); });
  const p = PRESETS[S.preset];
  $('presetHint').textContent = t(`blurb_${S.preset}`) + (S.analysis?.preset === S.preset ? ' ' + t('recommended_for_you') : '');
  $('ratios').innerHTML = Object.keys(ZONES).map((z) => `<div class="ratio"><small>${t('zone_' + z)}</small><span><b>${pct(p[z].weight)}</b> ${t('weight')} · <b>${pct(p[z].reps)}</b> ${t('reps')}</span></div>`).join('');
}

function stepOpts() {
  const a = S.analysis, sel = $('step').value;
  return { weightStep: sel === 'auto' ? (a?.weightStep ?? 2.5) : +sel, stepOverrides: sel === 'auto' ? a?.weightSteps : undefined };
}
function planFor(tpl, mode = S.mode) {
  const common = stepOpts();
  return mode === 'return'
    ? returnExercises(tpl.exercises, common)
    : deloadExercises(tpl.exercises, { ...common, preset: S.preset, reduceSets: $('reduceSets').checked, zoneOverrides: S.analysis?.zones });
}
const routineExtras = (tpl, mode, folderId) => ({
  title: t(mode === 'return' ? 'title_return' : 'title_deload', { name: tpl.title, preset: presetName(S.preset) }),
  notes: t(mode === 'return' ? 'notes_return' : 'notes_deload'),
  folderId,
});
const fmtSets = (sets) => sets.filter((s) => s.type !== 'warmup').map((s) => `${fmtWeight(s.weight_kg ?? null, S.unit)}×${s.reps ?? (s.rep_range ? `${s.rep_range.start}–${s.rep_range.end}` : '–')}`).join(' · ') || '—';

function renderPlan() {
  const out = S.routine ? planFor(S.routine) : null;
  S.out = out;
  const live = S.live && !!out, routines = S.templates.filter((x) => x.kind === 'routine');
  $('save').disabled = !out; $('copy').disabled = !out; $('card').disabled = !out;
  $('saveAll').hidden = !(S.live && routines.length > 1); $('saveAll').disabled = !live;
  $('styleCard').classList.toggle('off', S.mode === 'return');
  $('modeHint').hidden = S.mode !== 'return'; $('modeHint').textContent = t('return_hint');
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
  if (!out) { $('preview').className = 'empty'; $('preview').textContent = t('pick_template'); return; }
  $('preview').className = '';
  $('preview').innerHTML = `<table><thead><tr><th>${t('th_exercise')}</th><th>${t('th_zone')}</th><th>${t('th_before')}</th><th>${t('th_after')}</th></tr></thead><tbody>` +
    out.map((e, i) => { const z = e.deload.zone ? t('z_' + e.deload.zone) : t('zone_timed'); return `<tr><td class="name"><span>${esc(e.title ?? e.exercise_template_id)}</span><span class="zone">${z}</span></td><td class="zonecell"><span class="zone">${z}</span></td>
      <td class="before" data-l="${t('th_before')}">${esc(fmtSets(S.routine.exercises[i].sets))}</td><td class="after" data-l="${t('th_after')}">${esc(fmtSets(e.sets))}</td></tr>`; }).join('') + '</tbody></table>';
}
document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { S.mode = b.dataset.mode; renderPlan(); });
$('reduceSets').onchange = $('step').onchange = renderPlan;

function renderTemplates() {
  $('templateCard').hidden = !S.templates.length;
  $('template').innerHTML = S.templates.map((x, i) => `<option value="${i}" ${x === S.routine ? 'selected' : ''}>${esc(templateLabel(x))}</option>`).join('');
}

function renderBanner() {
  const b = $('sampleBanner'); b.hidden = S.live;
  b.textContent = t(S.pasted ? 'sample_banner_paste' : 'sample_banner');
}
function refreshAll() { applyI18n(); renderBanner(); buildSelects(); renderTemplates(); renderInsight(); renderPresets(); renderPlan(); }

// ---------- save / copy / share ----------
async function ensureFolder() {
  try {
    const name = t('folder_name');
    const j = await api('GET', '/v1/routine_folders?page=1&pageSize=10');
    const hit = (j.routine_folders ?? []).find((f) => f.title === name);
    if (hit) return hit.id;
    const c = await api('POST', '/v1/routine_folders', { routine_folder: { title: name } });
    return c.routine_folder?.id ?? c.id ?? null;
  } catch { return null; } // saving still works, just without the folder
}
const saveBody = (tpl, folderId) => toCreateRoutineBody(tpl, planFor(tpl), S.preset, routineExtras(tpl, S.mode, folderId));

$('save').onclick = async () => {
  if (!S.live) { $('saveMsg').textContent = t('need_connect'); return; }
  try { const folder = await ensureFolder(); await api('POST', '/v1/routines', saveBody(S.routine, folder)); $('saveMsg').textContent = t('saved_one', { folder: t('folder_name') }); }
  catch (e) { $('saveMsg').textContent = t('save_err', { msg: e.message }); }
};
$('saveAll').onclick = async () => {
  const routines = S.templates.filter((x) => x.kind === 'routine');
  try {
    const folder = await ensureFolder(); let n = 0;
    for (const r of routines) { await api('POST', '/v1/routines', saveBody(r, folder)); $('saveMsg').textContent = `${++n}/${routines.length}`; }
    $('saveMsg').textContent = t('saved_all', { n, folder: t('folder_name') });
  } catch (e) { $('saveMsg').textContent = t('save_err', { msg: e.message }); }
};
$('copy').onclick = async () => { await navigator.clipboard.writeText(JSON.stringify(saveBody(S.routine, null), null, 2)); $('saveMsg').textContent = t('copied'); };
$('card').onclick = async () => {
  const canvas = drawCard(document.createElement('canvas'), cardModel({ before: S.routine.exercises, after: S.out, presetName: presetName(S.preset), mode: S.mode, unit: S.unit, lang: getLang() }));
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], 'deload-plan.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch { /* cancelled: fall through to download */ } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'deload-plan.png'; a.click(); URL.revokeObjectURL(a.href);
};

let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (S.analysis) renderInsight(); }, 200); });
buildSelects(); applyI18n();
$('loadDemo').click(); // start with demo data so the page is never empty
