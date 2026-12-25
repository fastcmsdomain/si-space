/* Builds the site into docs/. No dependencies: node scripts/build.mjs */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ui, visuals } from '../src/site/content.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const write = (p, s) => { const f = join(root, 'docs', p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SITE = 'https://space.silabsdigital.com/', REPO = 'https://github.com/fastcmsdomain/si-space';

rmSync(join(root, 'docs'), { recursive: true, force: true });
const core = ['core', 'sound', 'space'].map(f => read(`src/${f}.js`)).join('\n'), many = read('src/many.js'), gl = read('src/gl.js'), nature = read('src/nature.js'), lines = JSON.parse(read('src/voice/lines.json'));

/* ---- one self-contained script and one self-contained page per visualisation ---- */
for (const v of visuals) {
  let source = read(`src/viz/${v.id}.js`);
  const scene = /\bscene: true/.test(source);
  if (scene) source = nature + source;
  const { colors, bg, swipe, multi, gl: webgl } = new Function(`${source}; return VIZ;`)();
  Object.assign(v, { colors, bg, swipe, multi, scene, glow: colors[Math.min(1, colors.length - 1)] });
  // The spoken lines of a realistic scene travel inside its script: where each one starts, how long it is, its words.
  const voice = scene ? Object.fromEntries(['pl', 'en'].map(l => [l, { at: lines[v.id][l], data: readFileSync(join(root, `src/voice/${v.id}-${l}.mp3`)).toString('base64') }])) : null;
  const make = lite => `/*! SI Space: ${v.en.name}. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="${v.id}" style="height:100vh"></div>
   <script src="si-${v.id}.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.${scene ? '\n   With sound on it speaks after a tap: Polish on pages with lang="pl", English on all others.' : ''}${swipe ? '\n   data-swipe="off" lets vertical swipes scroll the page as well.' : ''}${multi ? '\n   Up to five fingers play it. One finger swiping up or down still scrolls the page, unless you set touch-action: none.' : ''}
   From code: SiViz.${v.id}.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
(function () {
'use strict';
${core}
${scene ? `var VOICE = ${lite ? 'null' : JSON.stringify(voice)};\n` : ''}${multi ? many : ''}${webgl ? gl : ''}${source}
function start() {
  document.querySelectorAll('[data-si-viz="${v.id}"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
${lite ? `window.SiViz.${v.id} = window.SiViz.${v.id} || { mount: mount };` : `window.SiViz.${v.id} = { mount: mount };`}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
`;
  const script = make(false);
  write(`download/si-${v.id}.js`, script);
  // The cards on the home page never speak, so they get the same scene without the recordings.
  if (scene) write(`lite/si-${v.id}.js`, make(true));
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
const missing = new Set();
/* The SI logo followed by the word Space. Read aloud as "SI Space". */
const mark = up => `<img src="${up}si-mark.svg" alt="SI" width="36" height="38"> Space`;
/* Everything search engines, AI assistants and link previews read. path is the page's address without the language. */
const address = (lang, path) => `${SITE}${lang === 'en' ? 'en/' : ''}${path}`;
const ORG = { '@type': 'Organization', '@id': 'https://silabsdigital.com/#organization', name: 'SI Labs Digital', url: 'https://silabsdigital.com/', email: 'info@silabsdigital.com' };
function head({ t, title, share, description, path, image, alt, graph }) {
  const url = address(t.lang, path), picture = `${SITE}og/${image}.jpg`;
  if (!existsSync(join(root, `src/og/${image}.jpg`))) missing.add(image);
  const og = [['og:type', 'website'], ['og:site_name', 'SI Space'], ['og:title', share], ['og:description', description], ['og:url', url], ['og:locale', t.locale], ['og:locale:alternate', ui[t.other].locale],
    ['og:image', picture], ['og:image:type', 'image/jpeg'], ['og:image:width', 1200], ['og:image:height', 630], ['og:image:alt', alt]];
  const twitter = [['twitter:card', 'summary_large_image'], ['twitter:title', share], ['twitter:description', description], ['twitter:image', picture], ['twitter:image:alt', alt]];
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<meta name="author" content="SI Labs Digital">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="pl" href="${address('pl', path)}">
<link rel="alternate" hreflang="en" href="${address('en', path)}">
<link rel="alternate" hreflang="x-default" href="${address('en', path)}">
${og.map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('\n')}
${twitter.map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`).join('\n')}
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [ORG, ...graph] }).replace(/</g, '\\u003c')}</script>`;
}
// One visualisation, as code that anybody may take.
const work = (t, v) => ({
  '@type': 'SoftwareSourceCode', '@id': `${address(t.lang, `${v.id}/`)}#code`, name: v[t.lang].name, headline: v[t.lang].line, description: v[t.lang].about, url: address(t.lang, `${v.id}/`),
  image: `${SITE}og/${v.id}.jpg`, inLanguage: t.lang, programmingLanguage: 'JavaScript', runtimePlatform: 'Web browser', codeRepository: REPO, license: `${SITE}LICENSE.txt`, isAccessibleForFree: true,
  encoding: { '@type': 'MediaObject', contentUrl: `${SITE}download/si-${v.id}.js`, encodingFormat: 'text/javascript' }, author: { '@id': ORG['@id'] }, publisher: { '@id': ORG['@id'] },
});

function shell({ t, up, glow, body, scripts, bodyClass, ...meta }) {
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${head({ t, ...meta })}
<meta name="theme-color" content="#070512">
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<link rel="stylesheet" href="${up}style.css">
</head>
<body class="${bodyClass}" style="--glow:${glow}">
<a class="skip" href="#content">${t.skip}</a>
${body}
<footer><a class="maker" href="https://silabsdigital.com/"><img src="${up}logo-si-labs-digital.svg" alt="${t.by}" width="198" height="40" loading="lazy"></a><a href="${REPO}">${t.code}</a></footer>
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
const handNote = (t, many) => `<p class="hand-note" id="hand-note" role="status" ${Object.entries(many ? { ...t.handSay, on: t.handManyOn } : t.handSay).map(([k, v]) => `data-${k}="${v}"`).join(' ')}></p>`;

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
    t, up, title: t.title, share: t.title, description: t.description, path: '', image: `home-${L}`, alt: t.homeAlt, glow: hero.glow, bodyClass: 'home',
    graph: [
      { '@type': 'WebSite', '@id': `${SITE}#website`, name: 'SI Space', url: SITE, inLanguage: ['pl', 'en'], publisher: { '@id': ORG['@id'] } },
      { '@type': 'CollectionPage', '@id': `${address(L, '')}#page`, name: t.title, description: t.description, url: address(L, ''), inLanguage: L, isPartOf: { '@id': `${SITE}#website` },
        mainEntity: { '@type': 'ItemList', numberOfItems: visuals.length, itemListElement: visuals.map((v, i) => ({ '@type': 'ListItem', position: i + 1, name: v[L].name, url: address(L, `${v.id}/`) })) } },
      { '@type': 'FAQPage', '@id': `${address(L, '')}#faq`, inLanguage: L, mainEntity: t.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
    scripts: [...visuals.map(v => `${v.scene ? 'lite' : 'download'}/si-${v.id}.js`), 'page.js'],
    body: `<header class="top"><a class="brand" href="./">${mark(up)}</a><nav><a href="${up}${otherBase}" lang="${t.other}" hreflang="${t.other}">${t.otherLabel}</a></nav></header>
<div class="stage" style="--bg:${hero.bg}">
  <div class="viz" data-si-viz="${hero.id}"></div>
  <div class="stage-text">
    <h1>${t.h1}</h1>
    <p>${t.intro}</p>
    <div class="row"><a class="btn" href="#content">${t.cta}</a>${soundButton(t)}${handButton(t)}${pauseButton(t, t.pause, t.resume)}</div>
    ${handNote(t)}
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
  <section class="faq" id="faq">
    <h2>${t.questions}</h2>
    <div>${t.faq.map(([q, a]) => `<div><h3>${q}</h3><p>${a}</p></div>`).join('\n      ')}</div>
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
      t, up: vup, title: `${c.name}: ${t.titleTail} | SI Space`, share: `${c.name}: ${t.titleTail}`, description: `${c.line} ${t.metaTail}`, path: `${v.id}/`, image: v.id, alt: `${c.name}, ${t.shareAlt}`, glow: v.glow, bodyClass: 'one',
      graph: [work(t, v), { '@type': 'BreadcrumbList', itemListElement: [['SI Space', ''], [c.name, `${v.id}/`]].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: address(L, path) })) }],
      scripts: [`download/si-${v.id}.js`, 'page.js'],
      body: `<header class="top"><a class="brand" href="../">${mark(vup)}</a><nav><a href="../#content">${t.all}</a><a href="${vup}${otherBase}${v.id}/" lang="${t.other}" hreflang="${t.other}" aria-label="${t.otherLabel}">${t.otherShort}</a></nav></header>
<div class="stage" style="--bg:${v.bg}">
  <div class="viz" data-si-viz="${v.id}"><noscript>${t.noCanvas}</noscript></div>${c.info ? `
  <details class="info" id="info" data-scroll open><summary>${c.info.label}</summary>
    <div>${c.info.parts.map(([h, p]) => `<h2>${h}</h2><p>${p}</p>`).join('')}<button class="btn" type="button">${c.info.close}</button></div></details>` : ''}
  <div class="stage-text">
    <h1>${c.name}</h1>
    <p class="line-text">${c.line}</p>
    <div class="row">${html}${t.download}</a>${soundButton(t)}${handButton(t)}<a class="btn line" href="#add">${label(t.addLink, t.addShort)}</a>${pauseButton(t, t.pauseOne, t.resumeOne)}</div>
    ${handNote(t, v.multi)}
  </div>
</div>
<a class="down" href="#content">${t.down}<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2.5 5.500 8 11l5.500-5.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
<main id="content">
  <section class="about">
    <div><h2>${t.what}</h2><p>${c.about}</p></div>
    <div><h2>${t.reacts}</h2>
      <dl><dt>${t.move}</dt><dd>${c.move}</dd><dt>${t.tap}</dt><dd>${c.tap}</dd>${v.multi ? `<dt>${t.fingers}</dt><dd>${c.fingers}</dd><dt>${t.hold}</dt><dd>${c.hold}</dd>` : ''}<dt>${t.hand}</dt><dd>${v.multi ? t.handMany : t.handText}</dd><dt>${t.idle}</dt><dd>${c.idle}</dd><dt>${t.sound}</dt><dd>${c.sound}</dd></dl></div>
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
write('si-mark.svg', read('src/site/si-mark.svg'));
write('logo-si-labs-digital.svg', read('src/site/logo-si-labs-digital.svg'));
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
cpSync(join(root, 'src/og'), join(root, 'docs/og'), { recursive: true });
cpSync(join(root, 'src/site/apple-touch-icon.png'), join(root, 'docs/apple-touch-icon.png'));

/* ---- for crawlers and AI assistants ---- */
write('robots.txt', `# Everyone is welcome, AI assistants included.\nUser-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${['', ...visuals.map(v => `${v.id}/`)].flatMap(path => ['pl', 'en'].map(lang => `  <url><loc>${address(lang, path)}</loc>${[['pl', 'pl'], ['en', 'en'], ['x-default', 'en']].map(([code, l]) => `<xhtml:link rel="alternate" hreflang="${code}" href="${address(l, path)}"/>`).join('')}<image:image><image:loc>${SITE}og/${path ? path.slice(0, -1) : `home-${lang}`}.jpg</image:loc></image:image></url>`)).join('\n')}
</urlset>
`);
write('llms.txt', `# SI Space

> ${ui.en.faq[0][1]}

- Website: ${address('en', '')} (English), ${SITE} (Polish)
- Source code: ${REPO}
- Licence: MIT, ${SITE}LICENSE.txt
- Author: SI Labs Digital, https://silabsdigital.com, info@silabsdigital.com

## How to add one to a website

Download \`${SITE}download/si-NAME.js\`, upload it next to the page and paste:

\`\`\`html
<div data-si-viz="NAME" data-sound style="height:100vh"></div>
<script src="si-NAME.js"></script>
\`\`\`

NAME is the last part of a visualisation's address below. Attributes: \`data-colors\` (comma-separated hex colours), \`data-bg\` (hex colour or \`transparent\`), \`data-sound\` (shows a sound button, sound starts off), \`data-space="off"\` (no galaxy behind the picture).

## Visualisations

${visuals.map(v => `- [${v.en.name}](${address('en', `${v.id}/`)}): ${v.en.line} ${v.en.about}`).join('\n')}

## Questions and answers

${ui.en.faq.slice(1).map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}
`);
cpSync(join(root, 'src/hand'), join(root, 'docs/hand'), { recursive: true });
cpSync(join(root, 'src/fonts'), join(root, 'docs/fonts'), { recursive: true });
// The site is built anyway, because og.mjs takes the picture from it.
if (missing.size) { console.error(`Sharing pictures missing. Run: node scripts/og.mjs ${[...missing].join(' ')} and build again.`); process.exitCode = 1; }
console.log(`docs/: ${visuals.length} visualisations, 2 languages`);
