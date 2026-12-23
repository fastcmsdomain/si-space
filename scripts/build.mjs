/* Builds the site into docs/. No dependencies: node scripts/build.mjs */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ui, visuals } from '../src/site/content.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const write = (p, s) => { const f = join(root, 'docs', p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

rmSync(join(root, 'docs'), { recursive: true, force: true });
const core = ['core', 'sound', 'space'].map(f => read(`src/${f}.js`)).join('\n');

/* ---- one self-contained script and one self-contained page per visualisation ---- */
for (const v of visuals) {
  const source = read(`src/viz/${v.id}.js`);
  const { colors, bg, swipe } = new Function(`${source}; return VIZ;`)();
  Object.assign(v, { colors, bg, swipe, glow: colors[Math.min(1, colors.length - 1)] });
  const script = `/*! SI Space: ${v.en.name}. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="${v.id}" style="height:100vh"></div>
   <script src="si-${v.id}.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.${swipe ? '\n   data-swipe="off" lets vertical swipes scroll the page as well.' : ''}
   From code: SiViz.${v.id}.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
(function () {
'use strict';
${core}
${source}
function start() {
  document.querySelectorAll('[data-si-viz="${v.id}"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.${v.id} = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
`;
  write(`download/si-${v.id}.js`, script);
  write(`download/si-${v.id}.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${v.en.name}</title>
<style>html,body{margin:0;height:100%;background:${bg}}[data-si-viz]{height:100vh;height:100dvh;touch-action:pan-y}</style>
</head>
<body>
<div data-si-viz="${v.id}" data-sound></div>
<script>
${script.replace(/<\/script>/g, '<\\/script>')}</script>
</body>
</html>
`);
}

/* ---- pages ---- */
function shell({ t, up, title, description, glow, body, scripts, other, bodyClass }) {
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#070512">
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<link rel="alternate" hreflang="${t.other}" href="${other}">
<link rel="stylesheet" href="${up}style.css">
</head>
<body class="${bodyClass}" style="--glow:${glow}">
<a class="skip" href="#content">${t.skip}</a>
${body}
<footer><a href="https://silabsdigital.com">${t.by}</a></footer>
${scripts.map(s => `<script src="${up}${s}"></script>`).join('\n')}
</body>
</html>
`;
}
// Buttons over the picture carry a full label and a short one, which phones show so that they fit in one row.
const label = (long, short) => `<span class="long">${long}</span><span class="short">${short}</span>`;
const pauseButton = (t, pause, resume) => `<button class="btn line" type="button" id="pause" data-pause="${pause}" data-resume="${resume}" data-pause-short="${t.pauseShort}" data-resume-short="${t.resumeShort}">${label(pause, t.pauseShort)}</button>`;

const soundButton = t => `<button class="btn line" type="button" id="sound" aria-pressed="false" data-on="${t.soundOff}" data-off="${t.soundOn}">${label(t.soundOn, t.sound)}</button>`;

// Hidden until page.js finds a camera interface.
const handButton = t => `<button class="btn line" type="button" id="hand" aria-pressed="false" data-on="${t.handOff}" data-off="${t.handOn}" hidden>${label(t.handOn, t.handShort)}</button>`;
const handNote = t => `<p class="hand-note" id="hand-note" role="status" ${Object.entries(t.handSay).map(([k, v]) => `data-${k}="${v}"`).join(' ')}></p>`;

// The subject names the visualisation, so the request says what the visitor was looking at.
const order = (t, name) => `<section class="order">
    <h2>${t.order}</h2>
    <p>${t.orderText}</p>
    <div class="row"><a class="btn" href="mailto:${t.mail}?subject=${encodeURIComponent(t.orderSubject + (name ? `: ${name}` : ''))}">${t.orderButton}</a></div>
    <p>${t.orderMail} <a href="mailto:${t.mail}">${t.mail}</a></p>
  </section>`;

for (const t of [ui.pl, ui.en]) {
  const L = t.lang, base = L === 'pl' ? '' : 'en/', otherBase = L === 'pl' ? 'en/' : '';
  const up = L === 'pl' ? './' : '../';
  const hero = visuals[0];

  write(`${base}index.html`, shell({
    t, up, title: t.title, description: t.description, glow: hero.glow, other: `${up}${otherBase}`, bodyClass: 'home',
    scripts: [...visuals.map(v => `download/si-${v.id}.js`), 'page.js'],
    body: `<header class="top"><a class="brand" href="./">SI Space</a><nav><a href="${up}${otherBase}" lang="${t.other}" hreflang="${t.other}">${t.otherLabel}</a></nav></header>
<div class="stage" style="--bg:${hero.bg}">
  <div class="viz" data-si-viz="${hero.id}"></div>
  <div class="stage-text">
    <h1>${t.h1}</h1>
    <p>${t.intro}</p>
    <div class="row"><a class="btn" href="#content">${t.cta}</a>${soundButton(t)}${pauseButton(t, t.pause, t.resume)}</div>
  </div>
</div>
<main>
  <section class="why">
    <div><h2>${t.what}</h2><p>${t.whatText}</p></div>
    <div><h2>${t.who}</h2><p>${t.whoText}</p></div>
    <div><h2>${t.why}</h2><p>${t.whyText}</p></div>
  </section>
  <section class="pick" id="content">
    <h2>${t.pick}</h2>
    <ul class="cards">
${visuals.map(v => `      <li><a class="card" href="${v.id}/" style="--glow:${v.glow};--bg:${v.bg}">
        <div class="viz" data-si-viz="${v.id}" data-preview></div>
        <h3>${v[L].name}</h3>
        <p>${v[L].line}</p>
      </a></li>`).join('\n')}
    </ul>
  </section>
  ${order(t)}
</main>`
  }));

  for (const v of visuals) {
    const c = v[L], vup = `../${up === './' ? '' : up}`, dl = `${vup}download/si-${v.id}`;
    const snippet = `<div data-si-viz="${v.id}" data-sound style="height:100vh"></div>\n<script src="si-${v.id}.js"></script>`;
    const frame = `<iframe src="si-${v.id}.html" title="${c.name}" style="width:100%;height:100vh;border:0"></iframe>`;
    const html = `<a class="btn" href="${dl}.html" download="si-${v.id}.html" data-html>`;
    write(`${base}${v.id}/index.html`, shell({
      t, up: vup, title: `${c.name} | SI Space`, description: c.line, glow: v.glow, other: `${vup}${otherBase}${v.id}/`, bodyClass: 'one',
      scripts: [`download/si-${v.id}.js`, 'page.js'],
      body: `<header class="top"><a class="brand" href="../">SI Space</a><nav><a href="../#content">${t.all}</a><a href="${vup}${otherBase}${v.id}/" lang="${t.other}" hreflang="${t.other}" aria-label="${t.otherLabel}">${t.otherShort}</a></nav></header>
<div class="stage" style="--bg:${v.bg}">
  <div class="viz" data-si-viz="${v.id}"><noscript>${t.noCanvas}</noscript></div>${c.info ? `
  <details class="info" id="info" data-scroll open><summary>${c.info.label}</summary>
    <div>${c.info.parts.map(([h, p]) => `<h2>${h}</h2><p>${p}</p>`).join('')}<button class="btn" type="button">${c.info.close}</button></div></details>` : ''}
  <div class="stage-text"${v.swipe ? ' data-scroll' : ''}>
    <h1>${c.name}</h1>
    <p>${c.line}</p>
    <div class="row">${html}${t.download}</a>${soundButton(t)}${handButton(t)}<a class="btn line" href="#add">${label(t.addLink, t.addShort)}</a>${pauseButton(t, t.pauseOne, t.resumeOne)}</div>
    ${handNote(t)}
  </div>
</div>
<main id="content">
  <section class="about">
    <div><h2>${t.what}</h2><p>${c.about}</p></div>
    <div><h2>${t.reacts}</h2>
      <dl><dt>${t.move}</dt><dd>${c.move}</dd><dt>${t.tap}</dt><dd>${c.tap}</dd><dt>${t.hand}</dt><dd>${t.handText}</dd><dt>${t.idle}</dt><dd>${c.idle}</dd><dt>${t.sound}</dt><dd>${c.sound}</dd></dl></div>
  </section>
  <section class="tune">
    <h2>${t.colours}</h2>
    <p>${t.coloursText}</p>
    <form class="swatches" id="colours" autocomplete="off">
      ${v.colors.map((h, i) => `<label>${t.colour} ${i + 1}<input type="color" data-tone value="${h.toLowerCase()}"></label>`).join('\n      ')}
      <label>${t.background}<input type="color" data-back value="${v.bg.toLowerCase()}"></label>
      <button class="btn line" type="reset">${t.reset}</button>
    </form>
  </section>
  <section id="add">
    <h2>${t.add}</h2>
    <ol class="steps">
      <li>${t.step1}<br><a class="btn" href="${dl}.js" download="si-${v.id}.js">${t.downloadJs}</a></li>
      <li>${t.step2}
        <div class="code"><pre tabindex="0"><code id="snippet">${esc(snippet)}</code></pre><button type="button" data-copy="snippet" data-done="${t.copied}" data-fail="${t.copyFail}">${t.copy}</button></div></li>
      <li>${t.step3}</li>
    </ol>
    <div class="frame"><p>${t.frame}</p>
      <div class="code"><pre tabindex="0"><code id="frame">${esc(frame)}</code></pre><button type="button" data-copy="frame" data-done="${t.copied}" data-fail="${t.copyFail}">${t.copy}</button></div>
      ${html.replace('class="btn"', 'class="btn line"')}${t.downloadHtml}</a></div>
    <p class="notes">${t.notes}</p>
    <p class="notes">${t.licence} <a href="${vup}LICENSE.txt">${t.licenceLink}</a></p>
  </section>
  ${order(t, c.name)}
  <section class="others">
    <h2>${t.others}</h2>
    <ul>${visuals.filter(o => o !== v).map(o => `<li><a href="../${o.id}/" style="--glow:${o.glow}">${o[L].name}</a></li>`).join('')}</ul>
  </section>
</main>`
    }));
  }
}

write('style.css', read('src/site/style.css'));
write('page.js', read('src/site/page.js'));
write('favicon.svg', read('src/site/favicon.svg'));
write('.nojekyll', '');
write('LICENSE.txt', read('LICENSE'));
write('.htaccess', read('src/site/htaccess'));
// Served for any wrong address, at any depth, so its links start from the root.
write('404.html', `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>404 | SI Space</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
<main><section>
  <h1>Nie ma takiej strony</h1>
  <p style="margin:18px 0 28px">Adres mógł się zmienić. <span lang="en">This page does not exist.</span></p>
  <div class="row"><a class="btn" href="/">Wszystkie wizualizacje</a><a class="btn line" href="/en/" lang="en">All visualisations</a></div>
</section></main>
</body>
</html>
`);
cpSync(join(root, 'src/hand'), join(root, 'docs/hand'), { recursive: true });
cpSync(join(root, 'src/fonts'), join(root, 'docs/fonts'), { recursive: true });
console.log(`docs/: ${visuals.length} visualisations, 2 languages`);
