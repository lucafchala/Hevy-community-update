// UI controller: wires the DOM in index.html to the pure modules (deload, auto, series, chart, backtest).
// No framework and no build step; state lives in S, render functions redraw from S.
import { PRESETS, ZONES, deloadExercises, toCreateRoutineBody } from './deload.js';
import { analyze } from './auto.js';
import { buildSeries } from './series.js';
import { volumeChartSVG } from './chart.js';
import { backtest } from './backtest.js';
import { demoWorkouts } from './demo.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const S = { src: 'demo', workouts: [], templates: [], routine: null, preset: 'standard', analysis: null, live: false };

const say = (t, cls = '') => { $('status').className = 'msg ' + cls; $('status').textContent = t; };
const pct = (m) => (m === 1 ? 'same' : `${m > 1 ? '+' : '−'}${Math.round(Math.abs(1 - m) * 100)}%`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const shortDate = (t) => new Date(t).toLocaleDateString('en', { month: 'short', day: 'numeric' });

// ---------- data source tabs ----------
document.querySelectorAll('[data-src]').forEach((b) => b.onclick = () => {
  S.src = b.dataset.src;
  document.querySelectorAll('[data-src]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  document.querySelectorAll('[data-pane]').forEach((p) => p.hidden = p.dataset.pane !== S.src);
});

const asTemplate = (w, kind) => ({ kind, title: w.title ?? 'Routine', label: `${kind === 'routine' ? 'Routine' : 'Workout'}: ${w.title ?? ''}${kind === 'workout' ? ' · ' + shortDate(w.start_time) : ''}`, folder_id: w.folder_id ?? null, notes: w.notes ?? w.description ?? '', exercises: w.exercises });

function setData(workouts, routines = []) {
  S.workouts = workouts;
  S.templates = [...routines.map((r) => asTemplate(r, 'routine')), ...workouts.slice(0, 8).map((w) => asTemplate(w, 'workout'))].filter((t) => t.exercises?.length);
  $('templateCard').hidden = !S.templates.length;
  $('template').innerHTML = S.templates.map((t, i) => `<option value="${i}">${esc(t.label)}</option>`).join('');
  S.routine = S.templates[0] ?? null;
  S.analysis = workouts.length ? analyze(workouts) : null;
  if (S.analysis?.preset) S.preset = S.analysis.preset;
  renderAll();
}
$('template').onchange = () => { S.routine = S.templates[$('template').value]; renderPlan(); };

$('loadDemo').onclick = () => { S.live = false; setData(demoWorkouts()); say('Demo data loaded.', 'ok'); };

// When the page is served by our Worker, /healthz answers and the API lives on the same origin (no CORS, no proxy field needed).
let sameOrigin = false;
fetch('/healthz', { cache: 'no-store' }).then((r) => r.text()).then((t) => { sameOrigin = t === 'ok'; if (sameOrigin) $('proxy').placeholder = 'Not needed: this site proxies the Hevy API'; }).catch(() => {});
const base = () => $('proxy').value.trim().replace(/\/$/, '') || (sameOrigin ? location.origin : 'https://api.hevyapp.com');
async function hevy(path) {
  const res = await fetch(base() + path, { headers: { 'api-key': $('key').value.trim() } });
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'API key rejected' : `Hevy API error ${res.status}`);
  return res.json();
}
async function pages(path, field, max) {
  const all = [];
  for (let p = 1; p <= max; p++) {
    const j = await hevy(`${path}?page=${p}&pageSize=10`);
    all.push(...j[field]);
    if (p >= (j.page_count ?? 1)) break;
    say(`Loading ${field}… ${all.length}`);
  }
  return all;
}
$('loadApi').onclick = async () => {
  if (!$('key').value.trim()) return say('Enter your API key first.', 'err');
  try {
    say('Connecting…');
    const [workouts, routines] = await Promise.all([pages('/v1/workouts', 'workouts', 12), pages('/v1/routines', 'routines', 3)]);
    S.live = true; setData(workouts, routines);
    say(`Loaded ${plural(workouts.length, 'workout')} and ${plural(routines.length, 'routine')}.`, 'ok');
  } catch (e) {
    const net = e instanceof TypeError;
    say(net ? 'Could not reach the Hevy API from the browser (likely CORS). Add a proxy URL under Connection settings, or use Paste.' : e.message, 'err');
  }
};

$('loadPaste').onclick = () => {
  try {
    const w = $('pasteW').value.trim() ? JSON.parse($('pasteW').value) : [];
    const r = $('pasteR').value.trim() ? JSON.parse($('pasteR').value) : null;
    S.live = false; setData(Array.isArray(w) ? w : w.workouts, r ? [r] : []);
    say('Loaded pasted data.', 'ok');
  } catch { say('That is not valid JSON.', 'err'); }
};

// ---------- insight ----------
function renderInsight() {
  const a = S.analysis, el = $('insight');
  if (!a) { el.innerHTML = '<h2>Do you need a deload?</h2><div class="empty">Load workout history to get a recommendation.</div>'; return; }
  const narrow = window.innerWidth < 600;
  const all = buildSeries(S.workouts);
  const series = narrow ? all.slice(-10) : all;
  const rows = backtest(S.workouts, Date.now(), narrow ? 12 : 16);
  el.innerHTML = `<h2>Do you need a deload?</h2>
    <div class="verdict">
      <span class="pill ${a.due ? 'warn' : 'ok'}">${a.due ? 'Deload recommended' : 'Not yet'}</span>
      <b>${a.due ? `${PRESETS[a.preset].label.split(' ')[0]} deload` : 'Keep training'}</b>
    </div>
    <ul class="why">${a.reasons.map((r) => `<li>${esc(r.replace(/^1 weeks/, '1 week'))}</li>`).join('')}</ul>
    ${volumeChartSVG(series, narrow ? { width: 400, height: 230 } : {})}
    <div class="legend"><span><i style="background:var(--bar)"></i>weekly volume</span><span><i style="background:var(--warn)"></i>detected deload</span><span><i style="background:var(--bar-part)"></i>current week</span><span><i style="background:var(--line-c);height:3px;vertical-align:3px"></i>strength index</span></div>
    ${rows.length ? `<details style="margin-top:14px"><summary>What would it have said in past weeks?</summary>
      <div class="bt">${rows.map((r) => `<span class="${r.due ? 'due' : ''}" title="${shortDate(r.weekStart)}: ${r.due ? 'deload due (' + r.preset + ')' : 'no deload'}"></span>`).join('')}</div>
      <p class="hint" style="margin-top:6px">Each square is one week, replayed with only the data available then. Amber = it would have recommended a deload. ${rows.filter((r) => r.due).length ? '' : 'None flagged.'}</p></details>` : ''}`;
}

// ---------- plan ----------
function renderPresets() {
  $('presets').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button data-p="${k}" aria-pressed="${k === S.preset}">${p.label.split(' ')[0]}</button>`).join('');
  $('presets').querySelectorAll('button').forEach((b) => b.onclick = () => { S.preset = b.dataset.p; renderPresets(); renderPlan(); });
  const p = PRESETS[S.preset];
  $('presetHint').textContent = p.blurb + (S.analysis?.preset === S.preset ? ' (recommended for you)' : '');
  $('ratios').innerHTML = Object.keys(ZONES).map((z) => `<div class="ratio"><small>${ZONES[z].label}</small><span><b>${pct(p[z].weight)}</b> weight · <b>${pct(p[z].reps)}</b> reps</span></div>`).join('');
}

function plan() {
  if (!S.routine) return null;
  const a = S.analysis, stepSel = $('step').value;
  return deloadExercises(S.routine.exercises, {
    preset: S.preset, reduceSets: $('reduceSets').checked,
    weightStep: stepSel === 'auto' ? (a?.weightStep ?? 2.5) : +stepSel,
    stepOverrides: stepSel === 'auto' ? a?.weightSteps : undefined,
    zoneOverrides: a?.zones,
  });
}
const fmt = (sets) => sets.filter((s) => s.type !== 'warmup').map((s) => `${s.weight_kg ?? 'BW'}×${s.reps ?? (s.rep_range ? `${s.rep_range.start}–${s.rep_range.end}` : '–')}`).join(' · ') || '—';

function renderPlan() {
  const out = plan();
  S.out = out;
  $('save').disabled = $('copy').disabled = !out;
  if (!out) { $('preview').className = 'empty'; $('preview').textContent = 'Pick a template to preview.'; return; }
  $('preview').className = '';
  $('preview').innerHTML = `<table><thead><tr><th>Exercise</th><th>Zone</th><th>Before</th><th>After</th></tr></thead><tbody>` +
    out.map((e, i) => `<tr><td class="name"><span>${esc(e.title ?? e.exercise_template_id)}</span><span class="zone">${e.deload.zone ?? 'timed'}</span></td><td class="zonecell"><span class="zone">${e.deload.zone ?? 'timed'}</span></td>
      <td class="before" data-l="Before">${esc(fmt(S.routine.exercises[i].sets))}</td><td class="after" data-l="After">${esc(fmt(e.sets))}</td></tr>`).join('') + '</tbody></table>';
}
$('reduceSets').onchange = $('step').onchange = renderPlan;

function renderAll() { renderInsight(); renderPresets(); renderPlan(); }

$('copy').onclick = async () => { await navigator.clipboard.writeText(JSON.stringify(toCreateRoutineBody(S.routine, S.out, S.preset), null, 2)); $('saveMsg').textContent = 'Copied.'; };
$('save').onclick = async () => {
  if (!S.live) { $('saveMsg').textContent = 'Connect with your Hevy API key to save (demo/paste data: use Copy JSON).'; return; }
  try {
    const res = await fetch(base() + '/v1/routines', { method: 'POST', headers: { 'api-key': $('key').value.trim(), 'Content-Type': 'application/json' }, body: JSON.stringify(toCreateRoutineBody(S.routine, S.out, S.preset)) });
    if (!res.ok) throw new Error(`Hevy API error ${res.status}`);
    $('saveMsg').textContent = 'Saved. Look for it in your Hevy routines.';
  } catch (e) { $('saveMsg').textContent = `${e.message}. Use Copy JSON as a fallback.`; }
};

let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (S.analysis) renderInsight(); }, 200); });
// start with demo data so the page is never empty
$('loadDemo').click();
