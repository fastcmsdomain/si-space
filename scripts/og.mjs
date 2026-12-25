/* Makes the pictures shown when a page is shared: src/og/NAME.jpg, 1200 by 630 pixels.
   node scripts/og.mjs            every picture
   node scripts/og.mjs rave home  only these ("home" makes home-pl and home-en)
   Needs a built docs/ and Playwright with Chromium (npm i -g playwright). The pictures are committed, so the build itself needs neither. */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ui, visuals } from '../src/site/content.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), { chromium } = createRequire(import.meta.url)('playwright');
const wanted = process.argv.slice(2), ids = visuals.map(v => v.id).filter(id => !wanted.length || wanted.includes(id));
mkdirSync(join(root, 'src/og'), { recursive: true });

const css = `@font-face{font-family:Neon;src:url(/fonts/tilt-neon-latin.woff2)}@font-face{font-family:Neon;src:url(/fonts/tilt-neon-latin-ext.woff2);unicode-range:U+0100-02BA}
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;background:#070512;color:#f3f0ff;font-family:Neon}[data-si-viz]{position:absolute;inset:0}
.mark,.words b{display:flex;align-items:center}.mark{gap:14px;position:absolute;left:0;bottom:0;padding:16px 28px 18px 32px;border-radius:0 18px 0 0;background:rgba(7,5,18,.86);font-size:44px;line-height:1}.mark img{height:52px}
.grid{position:absolute;inset:0 0 0 440px;display:grid;grid-template:repeat(3,1fr)/repeat(4,1fr);gap:8px;padding:8px}.grid img{width:100%;height:100%;min-height:0;object-fit:cover;border-radius:10px}
.words{position:absolute;inset:0 760px 0 0;padding:0 24px 0 48px;display:grid;align-content:center;gap:26px}.words b{font-weight:400;font-size:84px;line-height:.95;gap:22px}.words img{height:98px}.words span{font-size:35px;line-height:1.2;color:#c9c2e6}`;
const page = body => `<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`;
const one = id => page(`<div data-si-viz="${id}"></div><div class="mark"><img src="/si-mark.svg">Space</div><script src="/download/si-${id}.js"></script>`);
const mosaic = ['tsunami', 'butterfly', 'kaleido', 'volcano', 'rave', 'silk', 'meteor', 'pendula', 'fireworks', 'supercell', 'ferro', 'cranes'];
const home = lang => page(`<div class="words"><b><img src="/si-mark.svg">Space</b><span>${ui[lang].h1}</span></div><div class="grid">${mosaic.map(id => `<img src="/og/${id}.jpg">`).join('')}</div>`);

const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)), make = path.match(/^\/make\/([\w-]+)$/);
  try {
    const body = make ? (make[1].startsWith('home-') ? home(make[1].slice(5)) : one(make[1])) : readFileSync(join(root, path.startsWith('/og/') ? 'src' : 'docs', path));
    res.writeHead(200, { 'content-type': make ? 'text/html' : /\.svg$/.test(path) ? 'image/svg+xml' : /\.js$/.test(path) ? 'text/javascript' : 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, done));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// The realistic scenes: seconds before the tap, where it lands, seconds after it.
const scenes = { supercell: [6, 600, 200, 0.12], wildfire: [6, 700, 330, 0.8], tsunami: [6, 640, 250, 1], volcano: [6, 600, 160, 0.9], avalanche: [3.2, 620, 200, 1.5], meteor: [1, 820, 300, 1.55] };
// They are too heavy to play in real time without a graphics card, so the clock is moved by hand and only the last frame is drawn.
function byHand() {
  let now = 0, next = [], skip = true;
  performance.now = () => now;
  window.requestAnimationFrame = f => next.push(f);
  window.cancelAnimationFrame = () => { next = []; };
  const draw = WebGLRenderingContext.prototype.drawArrays;
  WebGLRenderingContext.prototype.drawArrays = function (...a) { if (!skip) draw.apply(this, a); };
  window.pass = seconds => { for (let i = 0; i < seconds * 60; i++) { now += 1000 / 60; const list = next; next = []; list.forEach(f => f(now)); } };
  window.show = () => { skip = false; window.pass(0.05); };
}
async function shoot(name) {
  const p = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  if (scenes[name]) await p.addInitScript(byHand);
  await p.goto(`http://localhost:${server.address().port}/make/${name}`);
  await p.waitForTimeout(1500);
  if (scenes[name]) {
    const [before, x, y, after] = scenes[name];
    await p.mouse.move(600, 300); await p.mouse.move(620, 310);
    await p.evaluate(s => window.pass(s), before);
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.up();
    await p.evaluate(s => { window.pass(s); window.show(); }, after);
  } else if (!name.startsWith('home-')) {
    // A visitor passing through: a few strokes and a click, so the picture is caught in action.
    for (let i = 0; i < 40; i++) { await p.mouse.move(600 + 330 * Math.sin(i / 6), 300 + 130 * Math.cos(i / 4)); await p.waitForTimeout(30); }
    if (name === 'backrooms') { await p.mouse.down(); await p.mouse.move(600, 60, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(6000); }
    else if (name === 'fireworks') { for (const [x, y] of [[250, 170], [900, 130], [560, 250], [1040, 290], [380, 330]]) { await p.mouse.click(x, y); await p.waitForTimeout(170); } await p.waitForTimeout(450); }
    else if (name !== 'metropolis') {          // a click there cuts the power
      await p.mouse.move(690, 270); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(500); }
  }
  await p.screenshot({ path: join(root, `src/og/${name}.jpg`), type: 'jpeg', quality: 84 });
  await p.close();
}
const jobs = [...ids];
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await shoot(jobs.shift()); }));
// The home page's mosaic is made of the other pictures.
if (!wanted.length || wanted.some(w => w.startsWith('home'))) for (const lang of ['pl', 'en']) await shoot(`home-${lang}`);
await browser.close();
server.close();
