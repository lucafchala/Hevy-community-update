// UI controller for the guided flow: connect -> check -> program -> plan. The DOM in index.html is wired to the pure modules
// (deload, auto, series, chart, backtest, card, programs). No framework and no build step. State lives in S; render functions redraw from S.
import { PRESETS, ZONES, customPreset, deloadExercises, returnExercises, toCreateRoutineBody } from './deload.js';
import { analyze } from './auto.js';
import { buildSeries } from './series.js';
import { RANGES, DEFAULT_RANGE, scopeWorkouts } from './range.js';
import { volumeChartSVG } from './chart.js';
import { backtest } from './backtest.js';
import { demoWorkouts, demoRoutines, demoFolders } from './demo.js';
import { cardModel, drawCard } from './card.js';
import { decimal, fmtWeight, stepChoices } from './units.js';
import { groupPrograms, repsText, exerciseDelta, volumeDelta } from './programs.js';
import { makeState, buildAuthorizeUrl, parseCallback, toSession, mergeRefresh, needsRefresh, refreshRefused, authHeaders, rememberState, takeState, SESSION_KEY } from './oauth.js';
import { t, setLang, getLang, detectLang, LANGS, reasonText } from './i18n.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: keep in memory only */ } },
};

const STEPS = ['connect', 'check', 'program', 'plan'];
const S = {
  step: 'connect', all: [], workouts: [], templates: [], folders: [], programs: [], program: null, routine: null,
  preset: 'standard', presetTouched: false, mode: 'deload', analysis: null, out: null,
  live: false, pasted: false, hasData: false, chartOpen: false,
  custom: store.get('deload.custom', { weight: 0.9, reps: 0.9, sets: 0.67 }),
  unit: store.get('deload.unit', 'kg'), range: store.get('deload.range', DEFAULT_RANGE), marks: store.get('deload.marks', { add: [], remove: [] }),
};
setLang(store.get('deload.lang', detectLang()));
let saving = false; // see saveOnce

const weekDate = (key) => new Intl.DateTimeFormat(getLang(), { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(key); // week keys are UTC midnights (auto.js)
const shortDate = (ms) => new Intl.DateTimeFormat(getLang(), { month: 'short', day: 'numeric' }).format(ms);
const say = (text, cls = '') => { $('status').className = 'msg ' + cls; $('status').textContent = text; };
const presetName = (k) => t(`preset_${k}`);
const cutText = (m) => (m >= 1 ? t('cut_none') : `−${Math.round((1 - m) * 100)}%`);
const cell = (x) => `${x.weight_kg == null ? 'BW' : fmtWeight(x.weight_kg, S.unit, getLang())} × ${repsText({ reps: x.reps ?? null, rep_range: x.rep_range ?? null })}`;
const initials = (n) => n.replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
const hue = (n) => [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const signed = (n) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;

// ---------- static text, language, units ----------
function applyI18n() {
  document.documentElement.lang = getLang();
  document.querySelector('[data-i18n="nav_all"]').href = getLang() === 'pt' ? '/pt/' : '/'; // the hub has one page per language
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  if (sameOrigin) $('proxy').placeholder = t('proxy_same');
}
function buildSelects() {
  $('lang').innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('lang').value = getLang(); $('unit').value = S.unit;
  const keep = $('step').value;
  $('step').innerHTML = `<option value="auto">${t('auto')}</option>` + stepChoices(S.unit).map(([l, kg]) => `<option value="${kg}">${decimal(l, getLang())}</option>`).join('');
  if ([...$('step').options].some((o) => o.value === keep)) $('step').value = keep;
}
$('lang').onchange = () => { setLang($('lang').value); store.set('deload.lang', getLang()); applyI18n(); buildSelects(); renderConnection(); renderStep(); };
$('unit').onchange = () => { S.unit = $('unit').value; store.set('deload.unit', S.unit); $('step').value = 'auto'; applyI18n(); buildSelects(); renderStep(); };

// ---------- the guided flow ----------
const reachable = (step) => step === 'connect' || (S.hasData && (step === 'check' || step === 'program' || (step === 'plan' && !!S.program)));

function renderProgress() {
  const at = STEPS.indexOf(S.step);
  $('progress').innerHTML = STEPS.map((k, i) => `<button data-go="${k}" class="${i < at ? 'done' : ''}" ${k === S.step ? 'aria-current="step"' : ''} ${reachable(k) && k !== S.step ? '' : 'disabled'}>${i + 1}. ${t('step_' + k)}</button>`).join('');
  $('progress').querySelectorAll('button').forEach((b) => b.onclick = () => go(b.dataset.go));
}

function renderWho() {
  $('whoami').hidden = !S.hasData;
  if (!S.hasData) return;
  $('whoami').classList.toggle('sample', !S.live);
  $('whoText').textContent = S.live ? t('who_live', { name: session?.username ? '@' + session.username : 'Hevy' }) : t(S.pasted ? 'who_paste' : 'who_demo');
  $('whoReload').hidden = !S.live;
  $('whoExit').textContent = S.live ? t('disconnect') : t(S.pasted ? 'start_over' : 'exit_demo');
}

function go(step) {
  if (!reachable(step)) step = S.hasData ? 'check' : 'connect';
  S.step = step;
  document.querySelectorAll('.step').forEach((el) => { el.hidden = el.dataset.step !== step; });
  document.body.classList.toggle('on-plan', step === 'plan');
  $('hero').hidden = step !== 'connect' && S.hasData;
  renderStep();
  scrollTo({ top: 0 });
  $(`step-${step}`).querySelector('h2')?.focus({ preventScroll: true });
}

function renderStep() {
  renderProgress(); renderWho();
  if (S.step === 'check') renderInsight();
  if (S.step === 'program') renderPrograms();
  if (S.step === 'plan') renderPlanPage();
}

// ---------- data ----------
const asTemplate = (w, kind) => ({ kind, title: w.title ?? 'Routine', date: w.start_time ? Date.parse(w.start_time) : null, folder_id: w.folder_id ?? null, notes: w.notes ?? w.description ?? '', exercises: w.exercises });

function reanalyze() {
  S.analysis = S.workouts.length ? analyze(S.workouts, Date.now(), { marks: S.marks }) : null;
  if (!S.presetTouched && S.analysis?.preset) S.preset = S.analysis.preset;
}

function setData(workouts, routines = [], folders = []) {
  S.all = workouts; S.workouts = scopeWorkouts(workouts, S.range); S.folders = folders;
  S.templates = [...routines.map((r) => asTemplate(r, 'routine')), ...workouts.slice(0, 8).map((w) => asTemplate(w, 'workout'))].filter((t0) => t0.exercises?.length);
  S.programs = groupPrograms(S.templates, folders, [t('folder_name')]);
  S.program = null; S.routine = null; S.hasData = true; S.presetTouched = false; savedInBatch.clear();
  reanalyze();
  go('check');
}
const busy = (on) => ['oauthConnect', 'loadApi', 'loadDemo', 'loadPaste', 'reloadLive', 'disconnect'].forEach((id) => { $(id).disabled = on; });

function loadDemo() { S.live = false; S.pasted = false; setData(demoWorkouts(), demoRoutines(), demoFolders()); }
$('loadDemo').onclick = loadDemo;

function resetData() {
  if (S.live) saveSession(null);
  $('key').value = ''; // the privacy page says the key goes away with Disconnect
  Object.assign(S, { all: [], workouts: [], templates: [], folders: [], programs: [], program: null, routine: null, analysis: null, live: false, pasted: false, hasData: false });
  renderConnection(); say(''); go('connect');
}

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
  if (!res.ok) throw Object.assign(new Error(t('err_api', { n: res.status })), { status: res.status });
  return res.json();
}
let refreshing = null; // refresh tokens are single-use: never refresh twice at once
function refreshSession() {
  refreshing ??= tokenCall({ refresh_token: session.refresh })
    .then((r) => { saveSession(mergeRefresh(session, r)); })
    .catch((e) => {
      if (!refreshRefused(e.status)) throw e; // a blip: keep the session, the next call tries again
      saveSession(null); renderConnection(); throw new Error(t('oauth_session'));
    })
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
    if (p === max) all.capped = true; // there is more history than we load
    if (field === 'workouts') say(t('st_loading', { n: all.length })); // routines and folders load at the same time: one counter is enough
  }
  return all;
}
// Behind our Worker there is no CORS: a failed fetch is the person's connection, not something a proxy setting fixes.
const errText = (e) => (e instanceof TypeError ? t(sameOrigin ? 'err_net' : 'err_cors') : e.message);
async function loadLive() {
  busy(true); go('connect');
  try {
    say(t('st_conn'));
    const [workouts, routines, folders] = await Promise.all([
      pages('/v1/workouts', 'workouts', 12),
      pages('/v1/routines', 'routines', 20).catch(() => []), // without routine access the tool still works from recent workouts
      pages('/v1/routine_folders', 'routine_folders', 20).catch(() => []), // names are optional: routines still group by folder id
    ]);
    S.live = true; S.pasted = false; busy(false); say('');
    setData(workouts, routines, folders);
  } catch (e) { busy(false); say(errText(e), 'err'); }
}
$('loadApi').onclick = () => {
  if (!$('key').value.trim()) return say(t('st_key'), 'err');
  return loadLive();
};

// ---------- Connect with Hevy (OAuth) ----------
const redirectUri = () => location.origin + '/deload/'; // must match a redirect URI registered in the Hevy developer portal
function renderConnection() {
  $('oauthBox').hidden = !OAUTH.enabled || !!session;
  $('keyBox').open = !OAUTH.enabled; // no OAuth on this host: the key field is the main way in
  $('connectedBox').hidden = !session;
  if (session) $('connectedAs').textContent = t('connected_as', { name: session.username ? '@' + session.username : 'Hevy' });
}
$('oauthConnect').onclick = () => {
  const state = makeState();
  try { rememberState(localStorage, state); } catch { try { rememberState(sessionStorage, state); } catch { return say(t('oauth_err'), 'err'); } }
  location.assign(buildAuthorizeUrl({ clientId: OAUTH.clientId, redirectUri: redirectUri(), state }));
};
$('disconnect').onclick = () => { saveSession(null); resetData(); }; // the data goes with the session, or it would stay on screen labelled as the demo
$('reloadLive').onclick = loadLive; $('whoReload').onclick = loadLive; $('whoExit').onclick = resetData;

async function finishOAuthIfCallback() {
  const cb = parseCallback(location.search);
  if (!cb) return;
  history.replaceState(null, '', location.pathname); // drop code/state from the address bar and history
  const expected = (() => { try { return takeState(localStorage) ?? takeState(sessionStorage); } catch { return takeState(sessionStorage); } })();
  if (cb.error) return say(cb.error === 'access_denied' ? t('oauth_denied') : t('oauth_err'), 'err');
  if (!expected || cb.state !== expected) return say(t('oauth_state'), 'err');
  try { saveSession(toSession(await tokenCall({ code: cb.code }))); renderConnection(); await loadLive(); }
  catch { say(t('oauth_err'), 'err'); }
}
const forceDemo = new URLSearchParams(location.search).has('demo'); // /deload/?demo opens straight on sample data
async function initOAuth() {
  try {
    const c = await (await fetch('/oauth/config', { cache: 'no-store' })).json();
    OAUTH.enabled = !!c.enabled; OAUTH.clientId = c.client_id; sameOrigin = true; // the Worker answered, so /v1 is proxied on this origin
  } catch { /* static hosting without the Worker: API key / paste only */ }
  renderConnection();
  await finishOAuthIfCallback();
  if (forceDemo) loadDemo();
  else if (session && !S.live) loadLive();
}
$('loadPaste').onclick = () => {
  try {
    const w = $('pasteW').value.trim() ? JSON.parse($('pasteW').value) : [];
    const r = $('pasteR').value.trim() ? JSON.parse($('pasteR').value) : null;
    S.live = false; S.pasted = true; setData(Array.isArray(w) ? w : w.workouts, r ? [r] : []);
  } catch { say(t('err_json'), 'err'); }
};

// ---------- step 2: do you need a deload? ----------
function toggleMark(start) {
  const m = S.marks, has = (arr) => arr.includes(start), drop = (arr) => arr.filter((x) => x !== start);
  const isDeload = buildSeries(S.workouts, Date.now(), { marks: m, keepBreaks: true }).find((s) => s.start === start)?.deload;
  if (isDeload) { if (has(m.add)) m.add = drop(m.add); else m.remove = [...m.remove, start]; }
  else if (has(m.remove)) m.remove = drop(m.remove);
  else m.add = [...m.add, start];
  store.set('deload.marks', m);
  reanalyze(); renderInsight();
}

function setRange(months) {
  S.range = months; store.set('deload.range', months);
  S.workouts = scopeWorkouts(S.all, months);
  S.presetTouched = false;
  reanalyze(); renderInsight();
}

function renderInsight() {
  const a = S.analysis, el = $('insight');
  $('toProgram').hidden = !a;
  const rangeSelect = `<label>${t('range_label')}
      <select id="range">${RANGES.map((m) => `<option value="${m}"${m === S.range ? ' selected' : ''}>${t(m ? 'range_m' : 'range_all', { n: m })}</option>`).join('')}</select></label>`;
  if (!a) {
    // The range is remembered between visits: without the selector here, an old history would be a dead end.
    el.innerHTML = `<div class="empty">${t(!S.all.length ? 'no_workouts' : S.workouts.length ? 'need_empty' : 'range_empty')}</div>${S.all.length ? `<div class="rangebar">${rangeSelect}</div>` : ''}`;
    if (S.all.length) $('range').onchange = (e) => setRange(+e.target.value);
    return;
  }
  $('toProgram').textContent = t(a.due ? 'next_due' : 'next_notdue');
  $('toProgram').classList.toggle('primary', true);
  const narrow = window.innerWidth < 600;
  const series = buildSeries(S.workouts, Date.now(), { marks: S.marks, keepBreaks: true }); // the chart follows the chosen range
  const rows = backtest(S.workouts, Date.now(), narrow ? 12 : 16, { marks: S.marks });
  const hasMarks = S.marks.add.length + S.marks.remove.length > 0;
  const rangeBar = `<div class="rangebar">${rangeSelect}
      <span class="hint">${t(S.all.capped && S.workouts.length === S.all.length ? 'range_capped' : 'range_note', { w: t('n_workouts', { n: S.workouts.length }) })}</span></div>`;
  el.innerHTML = `<div class="verdict">
      <span class="pill ${a.due ? 'warn' : 'ok'}">${t(a.due ? 'rec_yes' : 'rec_no')}</span>
      <b>${a.due ? t('verdict_yes', { preset: presetName(a.preset) }) : t('verdict_no')}</b>
    </div>
    <ul class="why">${a.reasonItems.map((r) => `<li>${esc(reasonText(r))}</li>`).join('')}</ul>
    <details class="chartbox" ${S.chartOpen ? 'open' : ''}><summary>${t('show_chart')}</summary>
      ${rangeBar}
      ${volumeChartSVG(series, { ...(narrow ? { width: 320, height: 230 } : {}), locale: getLang(), unit: S.unit, deloadLabel: t('chart_deload'), label: t('chart_label') })}
      <div class="legend"><span><i style="background:var(--bar)"></i>${t('lg_volume')}</span><span><i style="background:var(--warn)"></i>${t('lg_deload')}</span><span><i style="background:var(--bar-part)"></i>${t('lg_current')}</span><span><i style="background:var(--line-c);height:3px;vertical-align:3px"></i>${t('lg_strength')}</span></div>
      <div class="chart-hint hint"><span>${t('chart_hint')}</span>${hasMarks ? `<button class="linkbtn" id="resetMarks">${t('chart_reset')}</button>` : ''}</div>
      ${rows.length ? `<details style="margin-top:14px"><summary>${t('backtest_sum')}</summary>
        <div class="bt">${rows.map((r) => `<span class="${r.due ? 'due' : ''}" title="${weekDate(r.weekStart)}"></span>`).join('')}</div>
        <p class="hint" style="margin-top:6px">${t('backtest_hint')}</p></details>` : ''}
    </details>`;
  el.querySelector('.chartbox').ontoggle = (e) => { S.chartOpen = e.target.open; };
  $('range').onchange = (e) => setRange(+e.target.value);
  el.querySelectorAll('rect[data-start]').forEach((r) => {
    r.onclick = () => toggleMark(+r.dataset.start);
    r.onkeydown = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); toggleMark(+r.dataset.start);
      el.querySelector(`rect[data-start="${r.dataset.start}"]`)?.focus(); // the chart was redrawn: keep the keyboard on the same week
    };
  });
  const rb = $('resetMarks'); if (rb) rb.onclick = () => { S.marks = { add: [], remove: [] }; store.set('deload.marks', S.marks); reanalyze(); renderInsight(); };
}
$('toProgram').onclick = () => {
  if (S.programs.length === 1) pickProgram(0); // nothing to choose: skip the step
  else go('program');
};

// ---------- step 3: which program? ----------
const programName = (p, i) => p.name ?? (p.kind === 'loose' ? t('prog_loose') : p.kind === 'recent' ? t('prog_recent') : t('prog_n', { n: i + 1 }));
const tabLabel = (x) => (x.kind === 'workout' && x.date ? `${x.title} · ${shortDate(x.date)}` : x.title);

function renderPrograms() {
  $('programs').innerHTML = S.programs.length ? S.programs.map((p, i) => {
    const names = p.items.slice(0, 4).map(tabLabel).join(', ') + (p.items.length > 4 ? '…' : '');
    const sub = p.kind === 'recent' ? t('prog_recent_sub') : `${t('n_routines', { n: p.items.length })} · ${names}`;
    return `<button class="choice" data-p="${i}"><b>${esc(programName(p, i))}</b><span>${esc(sub)}</span></button>`;
  }).join('') : `<div class="empty">${t('prog_empty')}</div>`;
  $('programs').querySelectorAll('[data-p]').forEach((b) => b.onclick = () => pickProgram(+b.dataset.p));
}
function pickProgram(i) { S.program = S.programs[i]; S.routine = S.program.items[0]; go('plan'); }
$('backCheck').onclick = () => go('check');

// ---------- step 4: the plan ----------
function renderPresets() {
  const rec = S.analysis?.preset;
  $('presets').innerHTML = [...Object.keys(PRESETS), 'custom'].map((k) => `<button data-p="${k}" aria-pressed="${k === S.preset}">${presetName(k)}${k === rec ? `<small>${t('recommended_for_you')}</small>` : ''}</button>`).join('');
  $('presets').querySelectorAll('button').forEach((b) => b.onclick = () => { S.preset = b.dataset.p; S.presetTouched = true; renderPresets(); renderPlan(); $('presets').querySelector('[aria-pressed=true]').focus(); });
  const p = PRESETS[S.preset] ?? customPreset(S.custom), pct = (m) => (m === 1 ? t('same') : `${m > 1 ? '+' : '−'}${Math.round(Math.abs(1 - m) * 100)}%`);
  $('presetHint').textContent = t(`blurb_${S.preset}`);
  $('customBox').hidden = S.preset !== 'custom'; $('ratios').hidden = S.preset === 'custom';
  $('reduceSets').closest('label').hidden = S.preset === 'custom'; // the Sets slider replaces it
  renderCustom();
  $('ratios').innerHTML = Object.keys(ZONES).map((z) => `<div class="ratio"><small>${t('zone_' + z)}</small><span><b>${pct(p[z].weight)}</b> ${t('weight')} · <b>${pct(p[z].reps)}</b> ${t('reps')}</span></div>`).join('');
}

const ZONE_KEYS = Object.keys(ZONES);
// Per-zone sliders are built once (rebuilding them while one is being dragged would drop the drag).
$('zoneBox').innerHTML = ZONE_KEYS.map((z) => `<fieldset><legend data-i18n="zone_${z}"></legend>
  <label><span><span data-i18n="cut_load"></span> <b id="zvW_${z}"></b></span><input type="range" id="zW_${z}" min="0" max="30" step="1"></label>
  <label><span><span data-i18n="cut_reps"></span> <b id="zvR_${z}"></b></span><input type="range" id="zR_${z}" min="0" max="50" step="5"></label></fieldset>`).join('');
const perZone = () => !!S.custom.zones;

function renderCustom() {
  const c = S.custom, zones = perZone();
  $('cZones').checked = zones;
  $('zoneBox').hidden = !zones;
  for (const id of ['cVol', 'cLoad', 'cReps']) $(id).closest('label').hidden = zones; // the zone sliders replace them
  $('customBox').querySelector('.hint').hidden = zones;
  $('cSets').value = Math.round((1 - c.sets) * 100); $('vSets').textContent = cutText(c.sets);
  if (zones) {
    for (const z of ZONE_KEYS) {
      const m = c.zones[z];
      $(`zW_${z}`).value = Math.round((1 - m.weight) * 100); $(`zR_${z}`).value = Math.round((1 - m.reps) * 100);
      $(`zvW_${z}`).textContent = cutText(m.weight); $(`zvR_${z}`).textContent = cutText(m.reps);
    }
    return;
  }
  $('cLoad').value = Math.round((1 - c.weight) * 100); $('cReps').value = Math.round((1 - c.reps) * 100);
  const vol = Math.round((1 - c.weight * c.reps * c.sets) * 100); $('cVol').value = vol; $('vVol').textContent = vol ? `−${vol}%` : t('cut_none');
  $('vLoad').textContent = cutText(c.weight); $('vReps').textContent = cutText(c.reps);
}
const saveCustom = () => { store.set('deload.custom', S.custom); S.presetTouched = true; renderCustom(); renderPlan(); };
const onCustom = () => {
  const keep = perZone() ? { zones: S.custom.zones } : {};
  S.custom = { weight: 1 - $('cLoad').value / 100, reps: 1 - $('cReps').value / 100, sets: 1 - $('cSets').value / 100, ...keep };
  if (perZone()) S.custom.weight = S.custom.reps = 1; // hidden global sliders; zones carry the cuts
  saveCustom();
};
['cLoad', 'cReps', 'cSets'].forEach((id) => { $(id).oninput = onCustom; });
$('cZones').onchange = () => {
  const c = S.custom;
  if ($('cZones').checked) S.custom = { ...c, zones: Object.fromEntries(ZONE_KEYS.map((z) => [z, { weight: c.weight, reps: c.reps }])) };
  else { // back to one cut for everything: keep the middle zone's cuts
    const m = c.zones?.moderate ?? c; S.custom = { weight: m.weight, reps: m.reps, sets: c.sets };
  }
  saveCustom();
};
for (const z of ZONE_KEYS) {
  $(`zW_${z}`).oninput = () => { S.custom.zones[z].weight = 1 - $(`zW_${z}`).value / 100; saveCustom(); };
  $(`zR_${z}`).oninput = () => { S.custom.zones[z].reps = 1 - $(`zR_${z}`).value / 100; saveCustom(); };
}
// The Volume slider scales the whole profile: every cut moves in proportion, so the mix you chose is kept.
const LIMITS = { weight: 0.5, reps: 0.4, sets: 0.2 };
$('cVol').oninput = () => {
  if (perZone()) return;
  const target = 1 - $('cVol').value / 100, c = S.custom, cur = c.weight * c.reps * c.sets;
  if (target >= 0.999) S.custom = { weight: 1, reps: 1, sets: 1 };
  else {
    const base = cur >= 0.999 ? { weight: 0.92, reps: 0.95, sets: 0.85 } : c; // from "no cut", start with a mild mix
    const k = Math.log(target) / Math.log(base.weight * base.reps * base.sets);
    S.custom = Object.fromEntries(Object.entries(base).map(([key, m]) => [key, Math.min(1, Math.max(LIMITS[key], m ** k))]));
  }
  store.set('deload.custom', S.custom); S.presetTouched = true; renderCustom(); renderPlan();
};

function stepOpts() {
  const a = S.analysis, sel = $('step').value;
  return { weightStep: sel === 'auto' ? (a?.weightStep ?? 2.5) : +sel, stepOverrides: sel === 'auto' ? a?.weightSteps : undefined };
}
function planFor(tpl, mode = S.mode) {
  const common = stepOpts();
  return mode === 'return'
    ? returnExercises(tpl.exercises, common)
    : deloadExercises(tpl.exercises, { ...common, preset: S.preset, custom: S.preset === 'custom' ? S.custom : undefined, reduceSets: $('reduceSets').checked, zoneOverrides: S.analysis?.zones });
}
const routineExtras = (tpl, mode, folderId) => ({
  title: t(mode === 'return' ? 'title_return' : 'title_deload', { name: tpl.title, preset: presetName(S.preset) }),
  notes: t(mode === 'return' ? 'notes_return' : 'notes_deload'),
  folderId,
});

function renderPlanPage() {
  const p = S.program; if (!p) return;
  $('planTitle').textContent = programName(p, S.programs.indexOf(p));
  $('changeProgram').hidden = S.programs.length < 2;
  $('tabs').hidden = p.items.length < 2;
  $('tabs').innerHTML = p.items.map((x, i) => `<button role="tab" data-i="${i}" aria-selected="${x === S.routine}">${esc(tabLabel(x))}</button>`).join('');
  $('tabs').querySelectorAll('button').forEach((b) => b.onclick = () => { S.routine = p.items[+b.dataset.i]; renderPlanPage(); $('tabs').querySelector('[aria-selected=true]').focus(); });
  renderPresets(); renderPlan();
}

function renderPlan() {
  const out = S.routine ? planFor(S.routine) : null;
  S.out = out;
  if (!saving) $('saveMsg').textContent = ''; // "Saved" was about the previous plan
  const routines = (S.program?.items ?? []).filter((x) => x.kind === 'routine');
  $('copy').disabled = !out; $('card').disabled = !out;
  $('save').disabled = !out;
  $('save').textContent = t(!S.live ? 'save_connect' : routines.length > 1 ? 'save_this' : 'save');
  $('saveAll').hidden = !(S.live && routines.length > 1); $('saveAll').disabled = !out; $('saveAll').textContent = t('save_all_n', { n: routines.length });
  $('styleBox').classList.toggle('off', S.mode === 'return');
  $('modeHint').hidden = S.mode !== 'return'; $('modeHint').textContent = t('return_hint');
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
  const tv = out ? volumeDelta(S.routine.exercises, out) : null;
  $('volTotal').hidden = tv === null; if (tv !== null) $('volTotal').innerHTML = `${t('vol_total')}: <b>${tv ? signed(tv) + '%' : t('cut_none')}</b>`;
  if (!out) { $('preview').innerHTML = `<div class="empty">${t('pick_template')}</div>`; return; }
  $('preview').innerHTML = out.map((e, i) => {
    const before = S.routine.exercises[i].sets, d = exerciseDelta(before, e.sets), vd = volumeDelta([{ sets: before }], [{ sets: e.sets }]);
    const zone = e.deload.zone ? t('z_' + e.deload.zone) : t('zone_timed');
    const chips = [
      d.weightPct ? t('chip_weight', { p: signed(d.weightPct) + '%' }) : '',
      d.sets ? t('chip_sets', { n: Math.abs(d.sets), d: signed(d.sets) }) : '',
      vd ? t('chip_volume', { p: signed(vd) + '%' }) : '',
    ].filter(Boolean).map((c) => `<span class="chip">${esc(c)}</span>`).join('');
    const rows = before.map((b0, k) => ({ b: b0, a: e.sets[k], label: b0.type === 'warmup' ? 'W' : String(before.slice(0, k + 1).filter((x) => x.type !== 'warmup').length) }));
    return `<article class="ex"><header><span class="av" style="--h:${hue(e.title ?? '')}" aria-hidden="true">${esc(initials(e.title ?? ''))}</span>
        <div class="exh"><h4>${esc(e.title ?? e.exercise_template_id)}</h4><span class="zone">${zone}</span></div></header>
      <table class="sets"><thead><tr><th>${t('th_set')}</th><th>${t('th_before')}</th><th>${t('th_after')} (${S.unit} × ${t('reps')})</th></tr></thead><tbody>${rows.map((r) =>
        `<tr><td class="n ${r.b.type === 'warmup' ? 'w' : ''}"${r.b.type === 'warmup' ? ` title="${t('warmup')}"` : ''}>${r.label}</td><td class="b">${cell(r.b)}</td><td class="a ${r.a ? '' : 'gone'}">${r.a ? cell(r.a) : t('set_removed')}</td></tr>`).join('')}</tbody></table>
      ${chips ? `<div class="chips">${chips}</div>` : ''}</article>`;
  }).join('');
}
document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { S.mode = b.dataset.mode; renderPlan(); });
$('reduceSets').onchange = $('step').onchange = renderPlan;
$('changeProgram').onclick = () => go('program');
$('backPlan').onclick = () => go(S.programs.length > 1 ? 'program' : 'check');

// ---------- save / copy / share ----------
async function ensureFolder() {
  try {
    const name = t('folder_name');
    for (let p = 1, last = 1; p <= last && p <= 10; p++) { // past page 1 too, or people with 10+ folders get a new "Deload" on every save
      const j = await api('GET', `/v1/routine_folders?page=${p}&pageSize=10`);
      const hit = (j.routine_folders ?? []).find((f) => f.title === name);
      if (hit) return hit.id;
      last = j.page_count ?? 1;
    }
    const c = await api('POST', '/v1/routine_folders', { routine_folder: { title: name } });
    return c.routine_folder?.id ?? c.id ?? null;
  } catch { return null; } // saving still works, just without the folder
}
const saveBody = (tpl, folderId) => toCreateRoutineBody(tpl, planFor(tpl), S.preset, routineExtras(tpl, S.mode, folderId));

// Every POST creates a new routine in the person's account: one save at a time (a double tap made two copies), and "Save all"
// after a failure sends only what is still missing.
const savedInBatch = new Set();
async function saveOnce(fn) {
  if (saving) return;
  saving = true; $('save').disabled = $('saveAll').disabled = true; $('saveMsg').textContent = t('saving');
  try { await fn(); } finally { saving = false; $('save').disabled = $('saveAll').disabled = !S.out; }
}
$('save').onclick = () => (!S.live ? go('connect') : saveOnce(async () => {
  try { const folder = await ensureFolder(); await api('POST', '/v1/routines', saveBody(S.routine, folder)); $('saveMsg').textContent = t(folder == null ? 'saved_one_nofolder' : 'saved_one', { folder: t('folder_name') }); }
  catch (e) { $('saveMsg').textContent = t('save_err', { msg: errText(e).replace(/\.$/, '') }); }
}));
$('saveAll').onclick = () => saveOnce(async () => {
  const routines = S.program.items.filter((x) => x.kind === 'routine');
  try {
    const folder = await ensureFolder(); let n = 0;
    for (const r of routines) {
      const key = JSON.stringify(saveBody(r, null)); // without the folder: a failed folder lookup must not make it look new
      if (!savedInBatch.has(key)) { await api('POST', '/v1/routines', saveBody(r, folder)); savedInBatch.add(key); }
      $('saveMsg').textContent = `${++n}/${routines.length}`;
    }
    savedInBatch.clear();
    $('saveMsg').textContent = t(folder == null ? 'saved_all_nofolder' : 'saved_all', { n, folder: t('folder_name') });
  } catch (e) { $('saveMsg').textContent = t('save_err', { msg: errText(e).replace(/\.$/, '') }); }
});
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(saveBody(S.routine, null), null, 2)); $('saveMsg').textContent = t('copied'); }
  catch { $('saveMsg').textContent = t('copy_err'); }
};
$('card').onclick = async () => {
  const canvas = drawCard(document.createElement('canvas'), cardModel({ before: S.routine.exercises, after: S.out, presetName: presetName(S.preset), mode: S.mode, unit: S.unit, lang: getLang() }));
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], 'deload-plan.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch { /* cancelled: fall through to download */ } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'deload-plan.png'; a.click(); URL.revokeObjectURL(a.href);
};

let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (S.step === 'check' && S.analysis) renderInsight(); }, 200); });
buildSelects(); applyI18n(); renderConnection(); go('connect');

// First visit: pick a language (with its flag) before anything else. Remembered afterwards; the header select still changes it.
const langDialog = $('langDialog');
if (store.get('deload.lang', null) === null && typeof langDialog.showModal === 'function') {
  langDialog.addEventListener('cancel', (e) => e.preventDefault()); // Esc must not skip the choice
  langDialog.querySelectorAll('[data-lang]').forEach((b) => b.onclick = () => {
    $('lang').value = b.dataset.lang; $('lang').onchange(); langDialog.close();
  });
  langDialog.querySelector(`[data-lang="${getLang()}"]`)?.setAttribute('autofocus', '');
  langDialog.showModal();
}
initOAuth(); // no data is shown until the person connects Hevy or chooses the demo
