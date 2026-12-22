// Shareable result card: a pure model (testable in Node) plus a canvas painter (browser).
import { t } from './i18n.js';
import { fmtWeight } from './units.js';

const MAX_ROWS = 7;
const firstWorking = (sets) => sets.find((s) => s.type !== 'warmup' && (s.weight_kg != null || s.reps != null));
const fmtSet = (s, unit, lang) => (s ? `${fmtWeight(s.weight_kg ?? null, unit, lang)}×${s.reps ?? (s.rep_range ? `${s.rep_range.start}–${s.rep_range.end}` : '–')}` : '–');

/**
 * @param {{before: import('./types.js').Exercise[], after: import('./types.js').Exercise[], presetName: string,
 *   mode: 'deload'|'return', unit: 'kg'|'lb', lang: string}} o
 */
export function cardModel({ before, after, presetName, mode, unit = 'kg', lang = 'en' }) {
  const rows = after.map((ex, i) => ({ name: ex.title ?? ex.exercise_template_id, from: fmtSet(firstWorking(before[i].sets), unit, lang), to: fmtSet(firstWorking(ex.sets), unit, lang) }));
  return {
    title: t(mode === 'return' ? 'c_title_return' : 'c_title_deload', {}, lang),
    sub: mode === 'return' ? `${unit} · 95%` : t('c_sub', { preset: presetName }, lang) + ` · ${unit}`,
    rows: rows.slice(0, MAX_ROWS),
    more: rows.length > MAX_ROWS ? t('c_more', { n: rows.length - MAX_ROWS }, lang) : '',
    foot: t('c_foot', {}, lang),
  };
}

/** Paint a model onto a canvas (1080x1350, Instagram-portrait friendly). */
export function drawCard(canvas, m) {
  const W = 1080, H = 1350; canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0e1220'); bg.addColorStop(1, '#1b2a55');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const font = (px, w = 400) => { g.font = `${w} ${px}px -apple-system, "Segoe UI", Inter, system-ui, sans-serif`; };

  g.fillStyle = '#8fb0ff'; font(34, 600); g.fillText('HEVY DELOAD PLANNER', 80, 120);
  g.fillStyle = '#fff'; font(92, 700); g.fillText(m.title, 80, 240);
  g.fillStyle = '#b8c4e6'; font(40, 500); g.fillText(m.sub, 80, 305);

  let y = 420;
  for (const r of m.rows) {
    g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.roundRect(60, y - 58, W - 120, 104, 22); g.fill();
    g.fillStyle = '#fff'; font(36, 600);
    let name = r.name; while (g.measureText(name).width > 470 && name.length > 4) name = name.slice(0, -2); if (name !== r.name) name += '…';
    g.fillText(name, 92, y + 10);
    g.textAlign = 'right';
    g.fillStyle = '#8e9bc0'; font(32); g.fillText(r.from, 700, y + 8);
    g.fillStyle = '#8fb0ff'; font(32, 700); g.fillText('→', 748, y + 8);
    g.fillStyle = '#fff'; font(36, 700); g.fillText(r.to, W - 92, y + 10);
    g.textAlign = 'left';
    y += 124;
  }
  if (m.more) { g.fillStyle = '#8e9bc0'; font(32); g.fillText(m.more, 92, y + 10); }
  g.fillStyle = '#6f7fae'; font(32, 500); g.fillText(m.foot, 80, H - 70);
  return canvas;
}
