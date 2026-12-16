// Dependency-free SVG chart: weekly volume bars (deload weeks highlighted) + strength-index line.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
import { LB } from './units.js';

/** @param {{width?:number, height?:number, locale?:string, unit?:'kg'|'lb', deloadLabel?:string}} [o] */
export function volumeChartSVG(series, { width = 720, height = 230, locale = 'en', unit = 'kg', deloadLabel = 'deload' } = {}) {
  if (!series.length) return '';
  const fmt = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const label = (t) => fmt.format(t);
  const k = unit === 'lb' ? 1 / LB : 1; // volume is stored in kg
  const m = { l: 44, r: 44, t: 14, b: 30 };
  const W = width - m.l - m.r, H = height - m.t - m.b;
  const maxV = Math.max(...series.map((s) => s.volume * k)) || 1;
  const sv = series.map((s) => s.strength).filter((v) => v != null);
  const lo = sv.length ? Math.min(...sv) : 0.9, hi = sv.length ? Math.max(...sv) : 1.1;
  const pad = Math.max((hi - lo) * 0.2, 0.02);
  const y1 = (v) => m.t + H - (v / maxV) * H;
  const y2 = (v) => m.t + H - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * H;
  const slot = W / series.length, bw = Math.min(34, slot * 0.62);
  const x = (i) => m.l + slot * i + slot / 2;

  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Weekly training volume with deload weeks and strength trend" class="chart">`;
  for (const f of [0, 0.5, 1]) {
    const y = m.t + H - f * H;
    out += `<line x1="${m.l}" x2="${width - m.r}" y1="${y}" y2="${y}" class="grid"/>`;
    out += `<text x="${m.l - 6}" y="${y + 4}" text-anchor="end" class="ax">${Math.round((maxV * f) / 1000)}k</text>`;
  }
  series.forEach((s, i) => {
    const vol = s.volume * k, h = (vol / maxV) * H;
    const cls = s.deload ? 'bar deload' : s.partial ? 'bar partial' : 'bar';
    out += `<rect x="${x(i) - bw / 2}" y="${y1(vol)}" width="${bw}" height="${Math.max(h, 1)}" rx="3" class="${cls}" data-start="${s.start}"><title>${label(s.start)}: ${Math.round(vol).toLocaleString(locale)} ${unit} · ${s.sessions}×${s.deload ? ' · ' + esc(deloadLabel) : ''}</title></rect>`;
    if (s.deload) out += `<text x="${x(i)}" y="${y1(vol) - 5}" text-anchor="middle" class="tag-d">${esc(deloadLabel)}</text>`;
    if ((series.length - 1 - i) % Math.ceil(series.length / 8) === 0) out += `<text x="${x(i)}" y="${height - 10}" text-anchor="middle" class="ax">${label(s.start)}</text>`;
  });
  const pts = series.map((s, i) => (s.strength == null ? null : [x(i), y2(s.strength), i])).filter(Boolean);
  if (pts.length > 1) {
    // one line per stretch of training: a break of 3+ weeks without data is a gap, not a slope
    const runs = [[pts[0]]];
    for (const p of pts.slice(1)) { const r = runs[runs.length - 1]; (p[2] - r[r.length - 1][2] > 3 ? runs.push([p]) : r.push(p)); }
    for (const r of runs) if (r.length > 1) out += `<polyline points="${r.map((p) => p.slice(0, 2).map((n) => n.toFixed(1)).join(',')).join(' ')}" class="line"/>`;
    for (const p of pts) out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" class="dot"/>`;
    out += `<text x="${width - m.r + 6}" y="${y2(hi) + 4}" class="ax">${Math.round(hi * 100)}%</text><text x="${width - m.r + 6}" y="${y2(lo) + 4}" class="ax">${Math.round(lo * 100)}%</text>`;
  }
  return out + '</svg>';
}
