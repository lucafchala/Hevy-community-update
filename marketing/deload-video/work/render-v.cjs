// usage: node render-v.cjs en|pt [startFrame endFrame]   -> frames-<lang>/f0000.png ; writes tl-<lang>.json
const { chromium } = require('playwright'); const fs = require('fs'); const { execSync } = require('child_process');
const lang = process.argv[2] || 'en', FPS = 30;
const dur = (i) => parseFloat(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 vo2/${lang}${i}.mp3`).toString());
const s = [0.25]; for (let i = 1; i <= 7; i++) s.push(s[i - 1] + dur(i) + (i === 1 ? 0.2 : 0.35));
const end = s[6] + dur(7) + 1.4; // s[6] = start of line 7 (outro)
const TL = s.slice(0, 7); fs.writeFileSync(`tl-${lang}.json`, JSON.stringify({ TL, end }));
const N = Math.ceil(end * FPS), from = +process.argv[3] || 0, to = Math.min(N, +process.argv[4] || N), dir = `frames-${lang}`; fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const ctx = await b.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  await ctx.addInitScript((l) => { localStorage.setItem('deload.lang', JSON.stringify(l)); }, lang);
  await ctx.route('**/oauth/config', (r) => r.fulfill({ json: { enabled: true, client_id: 'demo' } }));
  await ctx.route('**/healthz', (r) => r.fulfill({ body: 'ok' }));
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`http://localhost:8000/marketing/deload-video/work/video-v.html?lang=${lang}&tl=${encodeURIComponent(JSON.stringify(TL))}`);
  await p.waitForFunction(() => document.getElementById('app').contentDocument?.querySelector('#loadDemo'), { timeout: 20000 });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  console.log(lang, 'end', end.toFixed(2), 'frames', N, TL.map((x) => x.toFixed(2)).join(' '));
  for (let f = 0; f < to; f++) { // always replay from 0 so click/scroll state is right; only screenshot [from,to)
    const t = f / FPS; await p.evaluate((t) => window.render(t), t);
    if (f < from) continue;
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await p.screenshot({ path: `${dir}/f${String(f).padStart(4, '0')}.png` });
  }
  await b.close();
})();
