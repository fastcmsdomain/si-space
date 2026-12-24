/* Page controls: sound, pause, hand control, colours, copying the code and downloading it with the visitor's colours.
   Links between pages of this site do not reload the browser page (see "Moving between pages" below), so the camera
   and the hand recogniser, started once, keep working on every visualisation the visitor opens. */
(function () {
var me = document.currentScript.src;

/* ---- hand control: everything heavy is fetched only after the button is pressed. It needs https and a camera. ---- */
var hand = { able: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && /^http/.test(location.protocol)), on: false, key: '', turn: 0, stop: null, view: {} };

function showHand() {
  var b = document.getElementById('hand'), note = document.getElementById('hand-note');
  if (!b) return;
  b.setAttribute('aria-pressed', String(hand.on));
  b.firstChild.textContent = hand.on ? b.dataset.on : b.dataset.off;
  note.textContent = hand.key ? note.dataset[hand.key] : '';
}
function setHand(on, key) { hand.on = on; hand.key = key || ''; showHand(); }

function toggleHand() {
  var mine = ++hand.turn;
  if (hand.on) { if (hand.stop) hand.stop(); hand.stop = null; setHand(false); return; }
  setHand(true, 'ask');
  import(new URL('hand/hand.js', me).href).then(function (m) {
    return m.start(hand.view, function (key) { if (mine === hand.turn) setHand(key !== 'ended', key); });
  }).then(function (stop) {
    if (mine === hand.turn) hand.stop = stop; else stop();       // switched off while it was still loading
  }).catch(function (e) {
    if (mine === hand.turn) setHand(false, e && e.name === 'NotAllowedError' ? 'denied' : e && /NotFound|NotReadable|Overconstrained/.test(e.name) ? 'none' : 'fail');
  });
}

/* ---- the buttons and forms of the page on screen ---- */
function wire() {
  var all = Array.prototype.slice.call(document.querySelectorAll('[data-si-viz]'));

  var pause = document.getElementById('pause');
  if (pause) pause.addEventListener('click', function () {
    var stopped = pause.dataset.stopped !== '1';
    pause.dataset.stopped = stopped ? '1' : '';
    pause.firstChild.textContent = stopped ? pause.dataset.resume : pause.dataset.pause;
    pause.lastChild.textContent = stopped ? pause.dataset.resumeShort : pause.dataset.pauseShort;
    all.forEach(function (el) { if (el.__siViz) el.__siViz[stopped ? 'pause' : 'play'](); });
  });

  var sound = document.getElementById('sound');
  if (sound) sound.addEventListener('click', function () {
    var on = sound.getAttribute('aria-pressed') !== 'true';
    all.forEach(function (el) { if (el.__siViz) el.__siViz.sound(on); });
    sound.setAttribute('aria-pressed', String(on));
    sound.firstChild.textContent = on ? sound.dataset.on : sound.dataset.off;
  });

  // The note over the picture leaves as soon as the visitor starts, and comes back from its own button.
  var info = document.getElementById('info');
  if (info) {
    info.querySelector('button').addEventListener('click', function () { info.open = false; info.firstElementChild.focus({ preventScroll: true }); });
    // While it is open the picture ignores presses (data-scroll), so closing the warning never sets off a fright.
    var picture = document.querySelector('.stage .viz');
    picture.addEventListener('pointerdown', function () { info.open = false; });
    var guard = function () { if (info.open) picture.setAttribute('data-scroll', ''); else setTimeout(function () { if (!info.open) picture.removeAttribute('data-scroll'); }, 350); };
    // Whoever closes the note is about to play, so the picture stops wandering on its own.
    info.addEventListener('toggle', function () { if (!info.open && picture.__siViz) picture.__siViz.point(0.5, 0.5); });
    info.addEventListener('toggle', guard); guard();
  }

  // The title steps aside while somebody plays and comes back when they stop. The home page keeps its headline.
  var stage = document.querySelector('.one .stage'), began = 0, calm = 0;
  function playing() {
    stage.classList.add('playing');
    clearTimeout(calm);
    calm = setTimeout(function () { stage.classList.remove('playing'); began = 0; }, 1800);
  }
  if (stage) {
    stage.addEventListener('pointerdown', function (e) { if (!e.target.closest('a,button,.info')) playing(); });
    stage.addEventListener('pointermove', function (e) {
      if (e.target.closest('a,button,.info')) { began = 0; return; }
      // A mouse only passing by, on its way to a button, hides nothing.
      var now = performance.now();
      if (!began || now - began > 1800 && !stage.classList.contains('playing')) began = now;
      if (e.pointerType !== 'mouse' || now - began > 700) playing();
    });
  }

  // Hand control: one camera and one recogniser for the whole visit. Here they are only pointed at this page's picture.
  var button = document.getElementById('hand');
  if (button && hand.able) {
    var el = document.querySelector('.stage .viz');
    hand.view.stage = el.parentNode;
    hand.view.glow = getComputedStyle(document.body).getPropertyValue('--glow').trim();
    hand.view.point = function (x, y, click, fingers, fist) {
      if (x !== null && info && info.open) return;   // a pinch must not set anything off before the warning is closed
      if (x !== null && stage) playing();
      if (el.__siViz) el.__siViz.point(x, y, click, fingers, fist);
    };
    button.hidden = false;
    button.addEventListener('click', function () {
      if (!hand.on && info) info.open = false;       // the camera picture needs that corner
      toggleHand();
    });
    showHand();
  }

  document.querySelectorAll('[data-copy]').forEach(function (b) {
    var label = b.textContent;
    b.addEventListener('click', function () {
      var text = document.getElementById(b.dataset.copy).textContent;
      var say = function (s) { b.textContent = s; setTimeout(function () { b.textContent = label; }, 2200); };
      if (!navigator.clipboard) return say(b.dataset.fail);
      navigator.clipboard.writeText(text).then(function () { say(b.dataset.done); }, function () { say(b.dataset.fail); });
    });
  });

  var form = document.getElementById('colours');
  if (!form) return;
  var picked = document.querySelector('.stage .viz'), code = document.getElementById('snippet');
  var id = picked.dataset.siViz, plain = code.textContent, attrs = '';
  var inputs = Array.prototype.slice.call(form.querySelectorAll('input[data-tone]')), back = form.querySelector('input[data-back]');

  function apply() {
    var colors = inputs.map(function (i) { return i.value; }).join(',');
    var changed = inputs.some(function (i) { return i.value !== i.defaultValue.toLowerCase(); });
    attrs = (changed ? ' data-colors="' + colors + '"' : '') + (back.value !== back.defaultValue.toLowerCase() ? ' data-bg="' + back.value + '"' : '');
    code.textContent = plain.replace('data-si-viz="' + id + '"', '$&' + attrs);
    picked.__siViz.set({ colors: colors, bg: back.value });
  }
  form.addEventListener('input', apply);
  form.addEventListener('reset', function () { setTimeout(apply, 0); });

  document.querySelectorAll('[data-html]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!attrs) return;                       // default colours: the browser downloads the file as it is
      e.preventDefault();
      fetch(a.href).then(function (r) { if (!r.ok) throw r; return r.text(); }).then(function (html) {
        var blob = new Blob([html.replace('<div data-si-viz="' + id + '"', '$&' + attrs)], { type: 'text/html' });
        var link = document.createElement('a');
        link.href = URL.createObjectURL(blob); link.download = a.getAttribute('download');
        link.click();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 4000);
      }).catch(function () { location.href = a.href; });
    });
  });
}
wire();

/* ---- Moving between pages: the next page is fetched and put in place of this one, without a reload.
   Anything that goes wrong falls back to an ordinary visit. ---- */
if (!/^http/.test(location.protocol) || !window.fetch || !history.pushState) return;

var loaded = {}, pages = {}, places = {}, trip = 0, count = 0, shown = location.pathname, here;
Array.prototype.forEach.call(document.scripts, function (s) { if (s.src) loaded[s.src] = Promise.resolve(); });

function script(src) {
  return loaded[src] = loaded[src] || new Promise(function (done, fail) {
    var s = document.createElement('script');
    s.src = src; s.onload = done;
    s.onerror = function () { delete loaded[src]; s.remove(); fail(new Error(src)); };
    document.head.appendChild(s);
  });
}

/* Fetches a page and lists its scripts. Kept, so pointing at a link prepares the page and the click only shows it. */
function get(path) {
  return pages[path] = pages[path] || fetch(path).then(function (r) {
    if (!r.ok || r.redirected) throw new Error(path);
    return r.text();
  }).then(function (html) {
    var doc = new DOMParser().parseFromString(html, 'text/html'), base = new URL(path, location.origin), scripts = [];
    doc.querySelectorAll('body script[src]').forEach(function (s) {
      var src = new URL(s.getAttribute('src'), base).href;
      if (src !== me) scripts.push(src);
    });
    return { html: html, scripts: scripts };
  }).catch(function (e) { delete pages[path]; throw e; });
}
// A visualisation comes with its script. The home page has one for every card, so those are fetched once it is on screen.
function ready(path) {
  return get(path).then(function (page) { return page.scripts.length > 1 ? page : script(page.scripts[0]).then(function () { return page; }); });
}

function pictures() {
  document.querySelectorAll('[data-si-viz]').forEach(function (el) {
    var viz = window.SiViz && window.SiViz[el.dataset.siViz];
    if (viz) viz.mount(el);
  });
}

function put(page) {
  var doc = new DOMParser().parseFromString(page.html, 'text/html'), meta = 'meta[name]:not([name=viewport]),meta[property],link[rel=canonical],link[rel=alternate],script[type="application/ld+json"]';
  document.querySelectorAll('[data-si-viz]').forEach(function (el) { if (el.__siViz) el.__siViz.destroy(); });
  doc.querySelectorAll('body script,noscript').forEach(function (n) { n.remove(); });
  document.title = doc.title;
  document.documentElement.lang = doc.documentElement.lang;
  document.head.querySelectorAll(meta).forEach(function (n) { n.remove(); });
  doc.head.querySelectorAll(meta).forEach(function (n) { document.head.appendChild(n); });
  document.body.className = doc.body.className;
  document.body.style.cssText = doc.body.style.cssText;
  document.body.replaceChildren.apply(document.body, Array.prototype.slice.call(doc.body.childNodes));
  pictures();
  wire();
  page.scripts.forEach(function (src) { script(src).catch(function () {}); });   // each one starts its own pictures when it arrives
}

function scroll(hash, y) {
  var to = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
  if (y === undefined && to) to.scrollIntoView({ behavior: 'instant' }); else window.scrollTo({ top: y || 0, behavior: 'instant' });
}
// Each entry in the browser's history has a key, under which its scroll position is kept.
function remember() { places[here] = window.scrollY; }
function key() { here = Date.now().toString(36) + (++count); return { key: here }; }

/* Shows the page at url. "back" is set when the browser has already changed the address (back and forward). */
function visit(url, back) {
  var mine = ++trip, y = back ? places[here] : undefined;
  document.documentElement.classList.add('going');
  return ready(url.pathname).then(function (page) {
    if (mine !== trip) return;
    var swap = function () {
      if (mine !== trip) return;
      if (!back) { remember(); history.pushState(key(), '', url.href); }   // first, because the new page's links are relative
      shown = url.pathname;
      put(page);
      scroll(url.hash, y);
      var h1 = document.querySelector('h1');
      if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }              // screen readers announce the new page
      document.documentElement.classList.remove('going');
    };
    if (!document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
    var change = document.startViewTransition(swap);
    change.ready.catch(function () {}); change.finished.catch(function () {});
    return change.updateCallbackDone;
  }).catch(function () { if (mine === trip) { if (back) location.reload(); else location.href = url.href; } });
}

/* The address of a page of this site, or null for downloads, other sites and links that open elsewhere. */
function link(e) {
  var a = e.target.closest && e.target.closest('a[href]');
  if (!a || a.target || a.hasAttribute('download')) return null;
  var url = new URL(a.href);
  return url.origin === location.origin && /\/$/.test(url.pathname) ? url : null;
}

history.scrollRestoration = 'manual';
history.replaceState(key(), '');
addEventListener('pagehide', function () { history.scrollRestoration = 'auto'; });
addEventListener('pageshow', function (e) { if (e.persisted) history.scrollRestoration = 'manual'; });

document.addEventListener('click', function (e) {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  var url = link(e);
  if (!url) return;
  if (url.pathname === shown && url.hash) { remember(); return; }                  // a jump within this page
  e.preventDefault();
  visit(url);
});
addEventListener('popstate', function () {
  if (!history.state) { history.replaceState(key(), ''); return; }        // the jump above has just happened
  remember(); here = history.state.key;
  if (location.pathname === shown) { trip++; document.documentElement.classList.remove('going'); scroll(location.hash, places[here]); return; }
  visit(new URL(location.href), true);
});
['pointerover', 'touchstart', 'focusin'].forEach(function (type) {
  document.addEventListener(type, function (e) {
    var url = link(e), c = navigator.connection;
    if (url && url.pathname !== shown && !(c && c.saveData)) ready(url.pathname).catch(function () {});
  }, { passive: true });
});
})();
