// Dependency-free SVG chart: weekly volume bars (deload weeks highlighted) + strength-index line.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const label = (t) => { const d = new Date(t); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };

export function volumeChartSVG(series, { width = 720, height = 230 } = {}) {
  if (!series.length) return '';
  const m = { l: 44, r: 44, t: 14, b: 30 };
  const W = width - m.l - m.r, H = height - m.t - m.b;
  const maxV = Math.max(...series.map((s) => s.volume)) || 1;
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
    const h = (s.volume / maxV) * H;
    const cls = s.deload ? 'bar deload' : s.partial ? 'bar partial' : 'bar';
    out += `<rect x="${x(i) - bw / 2}" y="${y1(s.volume)}" width="${bw}" height="${Math.max(h, 1)}" rx="3" class="${cls}"><title>${label(s.start)}: ${Math.round(s.volume).toLocaleString('en')} kg, ${s.sessions} sessions${s.deload ? ' (deload)' : ''}${s.partial ? ' (week in progress)' : ''}</title></rect>`;
    if (s.deload) out += `<text x="${x(i)}" y="${y1(s.volume) - 5}" text-anchor="middle" class="tag-d">deload</text>`;
    if ((series.length - 1 - i) % Math.ceil(series.length / 8) === 0) out += `<text x="${x(i)}" y="${height - 10}" text-anchor="middle" class="ax">${label(s.start)}</text>`;
  });
  const pts = series.map((s, i) => (s.strength == null ? null : [x(i), y2(s.strength)])).filter(Boolean);
  if (pts.length > 1) {
    out += `<polyline points="${pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}" class="line"/>`;
    for (const p of pts) out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" class="dot"/>`;
    out += `<text x="${width - m.r + 6}" y="${y2(hi) + 4}" class="ax">${Math.round(hi * 100)}%</text><text x="${width - m.r + 6}" y="${y2(lo) + 4}" class="ax">${Math.round(lo * 100)}%</text>`;
  }
  return out + '</svg>';
}
