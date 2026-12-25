/*! SI Space: Tsunami. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="tsunami" style="height:100vh"></div>
   <script src="si-tsunami.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   With sound on it speaks after a tap: Polish on pages with lang="pl", English on all others.
   From code: SiViz.tsunami.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
(function () {
'use strict';
/* SI Space core: canvas, glow, pointer and lifecycle shared by every visualisation.
   scripts/build.mjs wraps this file, sound.js, space.js and one file from src/viz/ into a single
   self-contained script, so nothing here may rely on anything outside it. */

var TAU = Math.PI * 2;
var rand = function (a, b) { return a + Math.random() * (b - a); };
var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
var mix = function (a, b, t) { return a + (b - a) * t; };

function parseHex(hex) {
  var h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.replace(/./g, '$&$&');
  var n = parseInt(h, 16);
  return /^[0-9a-f]{6}$/i.test(h) ? [n >> 16, n >> 8 & 255, n & 255] : null;
}

/* A jagged path between two points, by midpoint displacement. Returns [x0, y0, x1, y1, ...]. */
function boltPath(x0, y0, x1, y1, rough) {
  var pts = [x0, y0, x1, y1];
  var len = Math.hypot(x1 - x0, y1 - y0);
  var sway = len * (rough || 0.18);
  for (var seg = len; seg > 9 && pts.length < 260; seg /= 2, sway *= 0.54) {
    var next = [pts[0], pts[1]];
    for (var i = 2; i < pts.length; i += 2) {
      var ax = pts[i - 2], ay = pts[i - 1], bx = pts[i], by = pts[i + 1];
      var d = Math.hypot(bx - ax, by - ay) || 1, o = rand(-sway, sway);
      next.push((ax + bx) / 2 - (by - ay) / d * o, (ay + by) / 2 + (bx - ax) / d * o, bx, by);
    }
    pts = next;
  }
  return pts;
}

function tracePath(g, pts) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
}

function mount(host, options) {
  options = options || {};
  if (host.__siViz) return host.__siViz;

  var data = host.dataset;
  var preview = options.preview || data.preview !== undefined;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var canvas = document.createElement('canvas');
  var out = canvas.getContext('2d');
  var layer = document.createElement('canvas');
  var g = layer.getContext('2d');
  // Glow: the picture is shrunk three times and added back on top of itself. Works in every browser, unlike ctx.filter.
  var blur = [0, 1, 2].map(function () {
    var c = document.createElement('canvas');
    return { c: c, g: c.getContext('2d') };
  });

  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  // A visible element with no height of its own gets one. A hidden one (a closed tab) keeps its size for later.
  if (host.clientWidth && host.clientHeight < 2) host.style.height = '420px';
  host.style.overflow = 'hidden';
  host.insertBefore(canvas, host.firstChild);
  // Pictures steered by swiping keep vertical swipes for themselves. data-swipe="off" gives them back to the page.
  if (VIZ.swipe && !preview && (options.swipe || data.swipe) !== 'off') host.style.touchAction = 'none';
  // Pictures for five fingers leave a single vertical swipe to the page and take everything that has more fingers.
  if (VIZ.multi && !preview) host.style.touchAction = 'pan-y';
  function keep(e) { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }
  if (VIZ.multi && !preview) ['touchstart', 'touchmove'].forEach(function (type) { host.addEventListener(type, keep, { passive: false }); });

  var colors = [], bg = null, quality = 1, space = null, wantSpace = !VIZ.flat && (options.space || data.space) !== 'off';

  var S = {
    g: g, W: 0, H: 0, t: 0, preview: preview, calm: reduce.matches,
    // Pointer: x/y are eased, tx/ty the target, vx/vy speed in px/s, power 0..1. "auto" means nobody is touching it,
    // "down" that a finger or the mouse button is held, "remote" that point() moves it, for example a hand in front of a camera.
    p: { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, power: 0, auto: true, down: false, remote: false },
    rgb: function (t) {
      var n = colors.length - 1;
      if (n < 1) return colors[0];
      var f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i, a = colors[i], b = colors[i + 1];
      return [mix(a[0], b[0], k) | 0, mix(a[1], b[1], k) | 0, mix(a[2], b[2], k) | 0];
    },
    col: function (t, alpha, white) {
      var c = S.rgb(t), w = white || 0;
      return 'rgba(' + (mix(c[0], 255, w) | 0) + ',' + (mix(c[1], 255, w) | 0) + ',' + (mix(c[2], 255, w) | 0) + ',' + clamp(alpha, 0, 1).toFixed(3) + ')';
    },
    pan: function (x) { return (x / S.W * 2 - 1) * 0.8; },
    snd: null, energy: 0,
    // Beat: step counts sixteenth notes, pulse jumps to 1 on every quarter and falls back.
    step: 0, pulse: 0,
    // Which finger a tap came from, 0 to 4.
    slot: 0,
    /* True once for every px of distance the visitor's pointer has covered: notes follow the hand, not a timer. */
    every: function (px) {
      if (S.p.auto || (S.path || 0) < px) return false;
      S.path = 0;
      return true;
    },
    /* Lightning: a wide coloured stroke with a thin white-hot core. */
    bolt: function (pts, tone, alpha, width) {
      g.lineJoin = 'round'; g.lineCap = 'round';
      tracePath(g, pts);
      g.strokeStyle = S.col(tone, alpha * 0.55); g.lineWidth = width * 3.2; g.stroke();
      g.strokeStyle = S.col(tone, alpha, 0.75); g.lineWidth = width; g.stroke();
    }
  };

  function setColors(list) {
    var ok = (typeof list === 'string' ? list.split(',') : list || []).map(parseHex).filter(Boolean);
    colors = ok.length ? ok : VIZ.colors.map(parseHex);
    if (space) space.paint();
    if (VIZ.paint && S.W) VIZ.paint(S);   // pictures prepared in the old colours
  }
  setColors(options.colors || data.colors);
  var touches = [], tips = null, fist = false, many = VIZ.multi ? makeMany(S, function (f) { S.slot = f.slot; hit(f.x, f.y); }, function (x, y, power) {
    VIZ.burst(S, x, y, power);
    if (S.snd && !S.p.auto) VIZ.sound.burst(S.snd, S, power);
  }) : null;
  bg = options.bg || data.bg || VIZ.bg;

  /* ---- size ---- */
  function resize() {
    var W = host.clientWidth, H = host.clientHeight;
    if (!W || !H) return;
    var dpr = Math.min(window.devicePixelRatio || 1, preview ? 1.5 : 2) * quality;
    if (W * H * dpr * dpr > 4.2e6) dpr = Math.sqrt(4.2e6 / (W * H));
    [canvas, layer].forEach(function (c) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); });
    blur.forEach(function (b, i) {
      var k = 4 << i;
      b.c.width = Math.max(1, Math.round(W / k)); b.c.height = Math.max(1, Math.round(H / k));
    });
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.W !== W || S.H !== H) {
      S.W = W; S.H = H;
      S.p.x = S.p.tx = W / 2; S.p.y = S.p.ty = H / 2;
      VIZ.init(S);
    }
    still();
  }

  /* ---- draw ---- */
  function compose(dt) {
    if (wantSpace && !space) space = makeSpace(S, S.col);   // only once it is first seen
    var w = canvas.width, h = canvas.height;
    out.globalCompositeOperation = 'source-over';
    out.clearRect(0, 0, w, h);
    if (bg !== 'transparent') { out.fillStyle = bg; out.fillRect(0, 0, w, h); if (space) space.draw(out, dt || 0, w / S.W); }
    out.globalAlpha = 1;
    out.globalCompositeOperation = 'source-over';
    out.drawImage(layer, 0, 0);
    var src = layer;
    blur.forEach(function (b) {
      b.g.globalCompositeOperation = 'copy';
      b.g.drawImage(src, 0, 0, b.c.width, b.c.height);
      src = b.c;
    });
    for (var i = blur.length - 1; i > 0; i--) {
      var up = blur[i - 1];
      up.g.globalCompositeOperation = 'lighter';
      up.g.drawImage(blur[i].c, 0, 0, up.c.width, up.c.height);
    }
    out.globalCompositeOperation = 'lighter';
    out.globalAlpha = VIZ.glow === undefined ? 0.75 : VIZ.glow;
    if (out.globalAlpha) out.drawImage(blur[0].c, 0, 0, w, h);
    out.globalAlpha = 1;
  }

  var autoSeed = rand(0, 100), nextAuto = 1.2;

  /* The groove. Visualisations with a "step" function are played like a drum machine: it runs while the hand moves
     and a moment longer, and stops with it. Steps are booked a little ahead on the audio clock, so the rhythm is steady. */
  var next = 0, going = 0, clock = null;
  function groove(dt, speed) {
    var spec = VIZ.sound;
    S.pulse *= Math.exp(-dt * 7);
    if (!spec.bpm) return;
    var loud = S.snd && (many ? many.fade() > 0 : !S.p.auto), now = loud ? S.snd.now() : S.t, idle = going <= 0;
    going = S.p.auto || many || speed > 0.035 ? 1 : going - dt;
    if (going <= 0) return;
    if (idle || clock !== !!loud || now - next > 0.3) { clock = !!loud; next = now; S.step = Math.ceil(S.step / 16) * 16; }
    while (next < now + (loud ? 0.09 : 0)) {
      if (S.step % 4 === 0) S.pulse = 1;
      if (loud) spec.step(S.snd, S, S.step, Math.max(0, next - now));
      if (VIZ.beat) VIZ.beat(S, S.step);
      S.step++; next += 15 / spec.bpm;
    }
  }

  function hit(x, y) {
    if (VIZ.sound.bpm) going = Math.max(going, 2);
    VIZ.tap(S, x, y);
    if (S.snd && !S.p.auto) VIZ.sound.tap(S.snd, S, S.pan(x));
  }

  function advance(dt) {
    var p = S.p;
    S.t += dt;
    if (p.auto) {
      // Nobody is here: a slow figure of eight keeps the picture alive.
      var a = S.t * 0.55 + autoSeed;
      p.tx = S.W * (0.5 + 0.34 * Math.sin(a)); p.ty = S.H * (0.5 + 0.28 * Math.sin(a * 1.7 + 1));
      if (S.t > nextAuto) {
        nextAuto = S.t + rand(3.5, 6);
        S.slot = Math.random() * 5 | 0;
        hit(p.x, p.y);
      }
    }
    var ox = p.x, oy = p.y, k = 1 - Math.exp(-dt * (p.auto ? 3 : 16));
    p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k;
    p.vx = (p.x - ox) / dt; p.vy = (p.y - oy) / dt;
    p.power += ((p.auto ? 0.6 : 1) - p.power) * (1 - Math.exp(-dt * 5));
    if (many) many.step(dt, touches, tips, fist);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    groove(dt, S.p.auto ? 0 : Math.min(1, Math.hypot(p.vx, p.vy) / 1200));
    if (S.snd) {
      // The visitor plays the sound: speed swells it, movement triggers notes. Untouched, only a faint hum is left.
      var speed = p.auto ? 0 : Math.min(1, Math.hypot(p.vx, p.vy) / 1200);
      S.energy = (S.energy || 0) + (speed - (S.energy || 0)) * (1 - Math.exp(-dt * (speed > (S.energy || 0) ? 14 : 2.5)));
      S.snd.swell(0.22 + S.energy * 1.2);
      if (!p.auto) S.path = (S.path || 0) + Math.hypot(p.x - ox, p.y - oy);
      VIZ.sound.live(S.snd, S, dt);
    }
    VIZ.frame(S, dt);
  }

  /* ---- loop: runs only while on screen, and in short bursts when the visitor prefers less motion ---- */
  var raf = 0, last = 0, seen = false, paused = false, burst = 0, slow = 0, frames = 0;

  function tick(now) {
    raf = 0;
    var gap = (now - last) / 1000;
    last = now;
    var dt = clamp(gap, 0.001, 0.034);
    advance(dt);
    compose(dt);
    // Slow device: drop the resolution once or twice rather than the frame rate.
    if (gap < 0.25) { frames++; if (gap > 0.026) slow++; }
    if (frames >= 90) {
      if (slow > 55 && quality > 0.5) { quality *= 0.72; resize(); }
      frames = slow = 0;
    }
    play();
  }
  function play() {
    hear();
    var go = seen && !paused && !document.hidden && S.W && (!S.calm || performance.now() < burst);
    if (go && !raf) {
      if (performance.now() - last > 100) last = performance.now() - 16;
      raf = requestAnimationFrame(tick);
    } else if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  /* ---- sound: only for what is on screen; on a card, only while the pointer is over it ---- */
  var wasLoud = null, button = null;
  function hear() {
    if (!S.snd) return;
    var loud = seen && !paused && !document.hidden && !(preview && S.p.auto) ? (many ? many.fade() : 1) : 0;
    if (loud !== wasLoud) { wasLoud = loud; S.snd.volume(loud); }
  }
  function sound(on) {
    if (on && !S.snd) { S.snd = makeSound(VIZ.sound); wasLoud = null; hear(); }
    else if (!on && S.snd) { S.snd.stop(); S.snd = null; }
    if (button) {
      button.setAttribute('aria-pressed', String(!!S.snd));
      button.style.opacity = S.snd ? '1' : '0.7';
      button.firstChild.lastChild.style.display = S.snd ? '' : 'none';
    }
    return !!S.snd;
  }
  // Browsers allow sound only after a click, so an embedded visualisation with data-sound brings its own button.
  if (options.sound || data.sound !== undefined) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '22'); svg.setAttribute('height', '22'); svg.setAttribute('aria-hidden', 'true');
    ['M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z', 'M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11'].forEach(function (d) {
      var path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.8'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(path);
    });
    button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', data.sound || (/^pl/i.test(document.documentElement.lang) ? 'Dźwięk' : 'Sound'));
    button.style.cssText = 'position:absolute;right:16px;bottom:16px;z-index:2;width:46px;height:46px;padding:0;display:grid;place-items:center;border-radius:50%;border:1.5px solid rgba(255,255,255,.55);background:rgba(5,4,16,.6);color:#fff;cursor:pointer';
    button.appendChild(svg);
    button.addEventListener('click', function () { sound(!S.snd); });
    host.appendChild(button);
    sound(false);
  }

  function still() {
    // A composed frame for visitors who prefer reduced motion, and for a resize while paused.
    if (!S.W || raf || !(S.calm || paused)) return;
    for (var i = 0; i < (VIZ.settle || 80); i++) advance(0.016);
    compose();
  }
  function wake() { burst = performance.now() + 1400; play(); }

  /* ---- input: listened for on the window, so the picture also reacts underneath your own text and buttons ---- */
  var leave = 0;
  function at(x, y) {
    var r = host.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? { x: x - r.left, y: y - r.top } : null;
  }
  function release(ms) {
    clearTimeout(leave);
    leave = setTimeout(function () { S.p.auto = true; hear(); }, ms);
  }
  function move(x, y, remote) {
    if (!seen) return;
    var q = at(x, y), p = S.p;
    p.remote = !!remote;
    if (!q) { if (!p.auto) release(250); return; }
    clearTimeout(leave);
    if (p.auto) { p.x = q.x; p.y = q.y; p.auto = false; hear(); }
    p.tx = q.x; p.ty = q.y;
    if (S.calm) wake();
  }
  function press(x, y, target, remote) {
    if (!seen || paused || (target && target.closest && target.closest('a,button,input,select,textarea,label,[data-scroll]'))) return;
    var q = at(x, y);
    if (!q) return;
    move(x, y, remote);
    S.p.down = !remote;
    S.slot = 0;
    hit(q.x, q.y);
  }
  /* The first finger down is the pointer. The others tap where they land, and pictures with "multi" follow each of them. */
  function touch(e, landed) {
    var first = touches[0] && touches[0].id, list = [], i, t, q;
    for (i = 0; i < e.touches.length; i++) {
      t = e.touches[i]; q = at(t.clientX, t.clientY);
      if (q) list.push({ id: t.identifier, x: q.x, y: q.y, cx: t.clientX, cy: t.clientY });
    }
    // Fingers keep their order, so the pointer stays with the one that came first.
    var order = touches.map(function (o) { return o.id; });
    list.sort(function (a, b) { var i = order.indexOf(a.id), k = order.indexOf(b.id); return (i < 0 ? 99 : i) - (k < 0 ? 99 : k); });
    touches = list;
    if (landed) tips = null;
    if (!list.length) { S.p.down = false; if (!S.p.auto) release(e.touches.length ? 250 : 900); return; }
    move(list[0].cx, list[0].cy);
    if (!landed) return;
    for (i = 0; i < e.changedTouches.length; i++) {
      t = e.changedTouches[i];
      if (list[0].id === t.identifier && first !== t.identifier) { press(t.clientX, t.clientY, e.target); continue; }
      q = at(t.clientX, t.clientY);
      if (!q || !seen || paused || !S.p.down) continue;
      S.slot = Math.min(4, list.map(function (o) { return o.id; }).indexOf(t.identifier));
      hit(q.x, q.y);
    }
  }
  // Touch has its own passive listeners: they keep reporting while the page scrolls, pointer events do not.
  var listeners = [
    [window, 'pointermove', function (e) { if (e.pointerType !== 'touch') move(e.clientX, e.clientY); }],
    [window, 'pointerdown', function (e) { if (e.pointerType !== 'touch' && e.button === 0) press(e.clientX, e.clientY, e.target); }],
    [window, 'pointerup', function (e) { if (e.pointerType !== 'touch') S.p.down = false; }],
    [document.documentElement, 'pointerleave', function () { release(250); }],
    [window, 'touchstart', function (e) { touch(e, true); }],
    [window, 'touchmove', function (e) { touch(e); }],
    [window, 'touchend', function (e) { touch(e); }],
    [window, 'touchcancel', function (e) { touch(e); }],
    [document, 'visibilitychange', play]
  ];
  listeners.forEach(function (l) { l[0].addEventListener(l[1], l[2], { passive: true }); });

  function onReduce() { S.calm = reduce.matches; still(); play(); }
  if (reduce.addEventListener) reduce.addEventListener('change', onReduce);

  var ro = new ResizeObserver(resize);
  ro.observe(host);
  var io = new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; play(); });
  io.observe(host);

  var api = {
    sound: sound,
    /* Any other controller can play the picture too: x and y from 0 to 1, click for a tap, point(null) to let go.
       A whole hand can come along: fingers is a list of { id, x, y } for the raised ones, fist is true for a closed hand. */
    point: function (x, y, click, fingers, closed) {
      tips = x === null || !fingers ? null : fingers.map(function (f) { return { id: 'tip' + f.id, x: f.x * S.W, y: f.y * S.H }; });
      fist = !!closed;
      if (x === null) { release(250); return; }
      var r = host.getBoundingClientRect(), cx = r.left + x * r.width, cy = r.top + y * r.height;
      if (click) press(cx, cy, null, true); else move(cx, cy, true);
    },
    pause: function () { paused = true; play(); },
    play: function () { paused = false; play(); },
    set: function (o) {
      if (o.colors) setColors(o.colors);
      if (o.bg) bg = o.bg;
      if (!raf) { advance(0.016); compose(); }
    },
    destroy: function () {
      paused = true; play(); sound(false);
      if (button) button.remove();
      clearTimeout(leave);
      ro.disconnect(); io.disconnect();
      if (reduce.removeEventListener) reduce.removeEventListener('change', onReduce);
      listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
      if (VIZ.multi) ['touchstart', 'touchmove'].forEach(function (type) { host.removeEventListener(type, keep); });
      canvas.remove();
      if (VIZ.end) VIZ.end(S);
      delete host.__siViz;
    }
  };
  host.__siViz = api;
  return api;
}

/* Sound: everything is synthesised here, except the voice in the realistic scenes. Silent until the visitor turns it on.
   Every visualisation on a page shares one audio context and one hall, kept on window.SiViz. */

function audioHub() {
  var root = window.SiViz = window.SiViz || {};
  if (root.hub) return root.hub;
  var Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  var ctx = new Ctx(), rate = ctx.sampleRate, i, c, data;

  var out = ctx.createDynamicsCompressor();
  out.threshold.value = -16; out.ratio.value = 8; out.attack.value = 0.004; out.release.value = 0.3;
  var master = ctx.createGain(); master.gain.value = 0.8;
  out.connect(master); master.connect(ctx.destination);

  // The hall: five seconds of stereo noise that decays and darkens, like a very large empty space.
  var len = Math.floor(rate * 5), ir = ctx.createBuffer(2, len, rate);
  for (c = 0; c < 2; c++) {
    data = ir.getChannelData(c);
    for (i = 0, data.last = 0; i < len; i++) {
      var t = i / len, dull = 0.25 + 0.7 * t;
      data.last = data.last * dull + (Math.random() * 2 - 1) * (1 - dull);
      data[i] = data.last * Math.pow(1 - t, 2.6) * Math.min(1, i / (rate * 0.02));
    }
  }
  var hall = ctx.createConvolver(); hall.buffer = ir;
  var hallGain = ctx.createGain(); hallGain.gain.value = 1.5;
  hall.connect(hallGain); hallGain.connect(out);

  // An echo that feeds itself and the hall.
  var echo = ctx.createDelay(1.5), back = ctx.createGain(), dark = ctx.createBiquadFilter();
  echo.delayTime.value = 0.38; back.gain.value = 0.46; dark.type = 'lowpass'; dark.frequency.value = 2600;
  echo.connect(dark); dark.connect(back); back.connect(echo); dark.connect(out); dark.connect(hall);

  var noise = ctx.createBuffer(1, rate * 3, rate);
  data = noise.getChannelData(0);
  for (i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  return root.hub = { ctx: ctx, out: out, hall: hall, echo: echo, noise: noise };
}

/* One voice box per visualisation: a drone that plays while it is on screen, and short notes and noises on top. */
function makeSound(spec) {
  var hub = audioHub();
  if (!hub) return null;
  var ctx = hub.ctx, live = 0, nodes = [], duckHall = null;
  var bus = ctx.createGain(), send = ctx.createGain(), repeat = ctx.createGain();
  bus.gain.value = send.gain.value = repeat.gain.value = 0;
  // Everything that should breathe with the kick drum goes through here.
  var pump = ctx.createGain(), most = VIZ.multi || VIZ.scene ? 64 : spec.step ? 46 : 28;
  pump.connect(bus);
  bus.connect(hub.out); send.connect(hub.hall); repeat.connect(hub.echo);
  // A voice has its own way out, so that music and thunder can step back while it speaks.
  var talk = ctx.createGain(), duck = ctx.createGain();
  talk.gain.value = 0; duck.gain.value = 0.82; talk.connect(hub.out);
  if (VIZ.scene) { bus.disconnect(); send.disconnect(); bus.connect(duck); duck.connect(hub.out); send.connect(duckHall = ctx.createGain()); duckHall.gain.value = 0.82; duckHall.connect(hub.hall); }

  function chain(src, o, end) {
    var f = ctx.createBiquadFilter(), g = ctx.createGain(), now = ctx.currentTime + (o.wait || 0);
    var a = o.attack || 0.005, d = o.decay || 0.5, level = Math.max(0.0002, (o.gain || 0.2));
    if (VIZ.multi) level /= Math.sqrt(1 + live / 12);       // five fingers at once must not be five times as loud
    f.type = o.filter || 'lowpass'; f.Q.value = o.q || 0.7;
    f.frequency.setValueAtTime(o.cut || 9000, now);
    if (o.cutTo) f.frequency.exponentialRampToValueAtTime(o.cutTo, now + a + d);
    if (o.wob) {
      // The dubstep wobble: a slow oscillator turning the filter knob.
      var lfo = ctx.createOscillator(), deep = ctx.createGain();
      lfo.frequency.value = o.wob; deep.gain.value = (o.cut || 900) * 0.85;
      lfo.connect(deep); deep.connect(f.frequency); lfo.start(now); lfo.stop(now + a + d + 0.05);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(level, now + a);
    g.gain.exponentialRampToValueAtTime(0.0001, now + a + d);
    src.connect(f); f.connect(g);
    var tail = g;
    if (ctx.createStereoPanner) { tail = ctx.createStereoPanner(); tail.pan.value = clamp(o.pan || 0, -0.9, 0.9); g.connect(tail); }
    var dry = ctx.createGain(); dry.gain.value = o.dry === undefined ? 0.7 : o.dry;
    tail.connect(dry); dry.connect(o.pump ? pump : bus);
    if (o.hall !== 0) { var h = ctx.createGain(); h.gain.value = o.hall || 0.5; tail.connect(h); h.connect(send); }
    if (o.echo) { var e = ctx.createGain(); e.gain.value = o.echo; tail.connect(e); e.connect(repeat); }
    live++;
    src.onended = function () { live--; f.disconnect(); g.disconnect(); tail.disconnect(); dry.disconnect(); if (end) end(); };
    src.start(now); src.stop(now + a + d + 0.05);
  }

  var A = {
    /* A pitched note. "to" glides it; "fm" adds a metallic, glassy edge. */
    tone: function (hz, o) {
      if (live > most) return;
      var osc = ctx.createOscillator(), now = ctx.currentTime + (o.wait || 0), span = (o.attack || 0.005) + (o.decay || 0.5), mod;
      osc.type = o.type || 'sine';
      if (o.detune) osc.detune.value = o.detune;
      osc.frequency.setValueAtTime(hz, now);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, now + span * (o.glide || 1));
      if (o.fm) {
        mod = ctx.createOscillator(); var depth = ctx.createGain();
        mod.frequency.value = hz * (o.ratio || 3.51);
        depth.gain.setValueAtTime(hz * o.fm, now); depth.gain.exponentialRampToValueAtTime(1, now + span * 0.6);
        mod.connect(depth); depth.connect(osc.frequency);
        mod.start(now); mod.stop(now + span + 0.05);
      }
      chain(osc, o);
    },
    /* Filtered noise: crackle, thunder, wind, splinters. */
    noise: function (o) {
      if (live > most) return;
      var src = ctx.createBufferSource();
      src.buffer = hub.noise; src.loop = true; src.loopStart = Math.random() * 2;
      chain(src, o);
    },
    /* Drum machine. w is the wait in seconds, v the strength. The kick pushes everything marked "pump" down for a moment. */
    kick: function (w, v, hz) {
      var at = ctx.currentTime + (w || 0), g = pump.gain;
      A.tone(hz || 175, { to: 44, glide: 0.22, attack: 0.002, decay: 0.34, gain: 0.95 * (v || 1), wait: w, dry: 1, hall: 0 });
      A.noise({ cut: 3200, attack: 0.001, decay: 0.016, gain: 0.3 * (v || 1), wait: w, hall: 0 });
      g.cancelScheduledValues(at); g.setValueAtTime(0.22, at); g.linearRampToValueAtTime(1, at + 0.26);
    },
    snare: function (w, v, hz) {
      A.noise({ filter: 'highpass', cut: 1500, attack: 0.001, decay: 0.17, gain: 0.42 * (v || 1), wait: w, hall: 0.12 });
      A.tone(hz || 220, { to: 130, glide: 0.4, type: 'triangle', attack: 0.001, decay: 0.12, gain: 0.4 * (v || 1), wait: w, hall: 0 });
    },
    clap: function (w, v) {
      [0, 0.011, 0.023].forEach(function (d, i) { A.noise({ filter: 'bandpass', cut: 1700, q: 1.3, attack: 0.001, decay: i === 2 ? 0.18 : 0.02, gain: 0.55 * (v || 1), wait: w + d, hall: 0.25 }); });
    },
    hat: function (w, v, open) { A.noise({ filter: 'highpass', cut: 8200, attack: 0.001, decay: open ? 0.17 : 0.035, gain: 0.2 * (v || 1), wait: w, pan: 0.15, hall: 0.05 }); },
    /* A wide synth chord: every note is two saws, slightly out of tune with each other. */
    chord: function (list, o) {
      list.forEach(function (hz, i) {
        [-1, 1].forEach(function (side) {
          var q = {}; for (var k in o) q[k] = o[k];
          q.type = o.type || 'sawtooth'; q.detune = side * (o.fat || 11); q.pan = side * 0.5 + i * 0.08; A.tone(hz, q);
        });
      });
    },
    /* Called every frame: brightness 0..1 opens the drone, bend shifts its pitch. */
    shape: function (bright, bend) {
      var now = ctx.currentTime, d = spec.drone;
      filter.frequency.setTargetAtTime(d.cut * Math.pow(d.open || 5, clamp(bright, 0, 1)), now, 0.12);
      nodes.forEach(function (n) { if (n.hz) n.osc.frequency.setTargetAtTime(n.hz * (bend || 1), now, 0.12); });
    },
    /* How loud the drone is, driven by the visitor's hand. */
    swell: function (v) { bed.gain.setTargetAtTime(spec.drone.gain * v, ctx.currentTime, 0.1); },
    now: function () { return ctx.currentTime; },
    /* A recording kept in the script as base64. The result has a "buffer" once the browser has unpacked it. */
    read: function (text) {
      var raw = atob(text), bytes = new Uint8Array(raw.length), out = {}, i;
      for (i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      ctx.decodeAudioData(bytes.buffer, function (b) { out.buffer = b; }, function () {});
      return out;
    },
    /* Speaks a part of it, close to the ear, with a little of the hall behind. */
    say: function (buffer, from, long) {
      var src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), near = ctx.createGain(), far = ctx.createGain(), now = ctx.currentTime;
      src.buffer = buffer; low.type = 'highpass'; low.frequency.value = 110; near.gain.value = 1.5; far.gain.value = 0.22;
      src.connect(low); low.connect(near); near.connect(talk); low.connect(far); far.connect(send);
      src.onended = function () { low.disconnect(); near.disconnect(); far.disconnect(); };
      src.start(now + 0.35, from, long);
      [duck, duckHall].forEach(function (g) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0.34, now, 0.12); g.gain.setTargetAtTime(0.82, now + long + 0.35, 0.5); });
    },
    volume: function (v, time) {
      [bus, send, repeat, talk].forEach(function (g) { g.gain.setTargetAtTime(v, ctx.currentTime, time || 0.25); });
      if (v > 0 && ctx.state !== 'running') ctx.resume();
    },
    stop: function () {
      A.volume(0, 0.08);
      setTimeout(function () {
        nodes.forEach(function (n) { n.osc.stop(); });
        [bus, send, repeat, filter, pump, talk, duck].forEach(function (n) { n.disconnect(); }); if (duckHall) duckHall.disconnect();
      }, 700);
    }
  };

  var filter = ctx.createBiquadFilter(), bed = ctx.createGain(), wash = ctx.createGain();
  filter.type = 'lowpass'; filter.frequency.value = spec.drone.cut; filter.Q.value = spec.drone.q || 1.5;
  bed.gain.value = spec.drone.gain; wash.gain.value = 0.7;
  filter.connect(bed); bed.connect(pump); bed.connect(wash); wash.connect(send);
  spec.drone.notes.forEach(function (hz, i) {
    // Two slightly detuned oscillators per note, each fading in and out at its own slow pace.
    [-1, 1].forEach(function (side) {
      var osc = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      osc.type = spec.drone.type || 'sawtooth'; osc.frequency.value = hz; osc.detune.value = side * (5 + i * 2);
      g.gain.value = 0.5 / spec.drone.notes.length; depth.gain.value = 0.3 / spec.drone.notes.length;
      lfo.frequency.value = 0.05 + 0.031 * i + (side > 0 ? 0.017 : 0);
      lfo.connect(depth); depth.connect(g.gain); osc.connect(g); g.connect(filter);
      osc.start(); lfo.start();
      nodes.push({ osc: osc, hz: hz }, { osc: lfo });
    });
  });
  if (spec.drone.wind) {
    var wind = ctx.createBufferSource(), wg = ctx.createGain();
    wind.buffer = hub.noise; wind.loop = true; wg.gain.value = spec.drone.wind;
    wind.connect(wg); wg.connect(filter); wind.start();
    nodes.push({ osc: wind });
  }
  return A;
}

/* Deep space behind every visualisation: nebula clouds you slowly sink into, a distant spiral galaxy, and stars drifting past. */
function makeSpace(S, tint) {
  var stars = [], i, count = S.preview ? 70 : 190;
  for (i = 0; i < count; i++) stars.push({ a: rand(0, TAU), r: rand(0.06, 1), z: Math.random(), hue: Math.random(), size: rand(0.5, 1.5) });

  function sheet(size, draw) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    var x = c.getContext('2d'); x.globalCompositeOperation = 'lighter'; draw(x, size);
    return c;
  }
  function blob(x, px, py, r, color, clear) {
    var f = x.createRadialGradient(px, py, 0, px, py, r);
    f.addColorStop(0, color); f.addColorStop(1, clear);
    x.fillStyle = f; x.fillRect(px - r, py - r, r * 2, r * 2);
  }

  var clouds, galaxy;
  function paint() {
    clouds = [0, 1].map(function () {
      return sheet(256, function (x, n) {
        // Puffs along a wandering path make filaments rather than round spots.
        for (var k = 0; k < 5; k++) {
          var px = rand(0.2, 0.8) * n, py = rand(0.2, 0.8) * n, a = rand(0, TAU), tone = k / 4;
          for (var j = 0; j < 26; j++) {
            a += rand(-0.7, 0.7); px += Math.cos(a) * 9; py += Math.sin(a) * 9;
            var edge = smooth(1.15 - Math.hypot(px - n / 2, py - n / 2) / (n * 0.46));
            blob(x, px, py, rand(12, 38), tint(tone, 0.075 * edge), tint(tone, 0));
          }
        }
      });
    });
    galaxy = sheet(512, function (x, n) {
      var m = n / 2;
      blob(x, m, m, m * 0.85, tint(0.3, 0.2), tint(0.3, 0));
      blob(x, m, m, m * 0.26, tint(1, 0.8, 0.6), tint(0.7, 0));
      for (var k = 0; k < 5200; k++) {
        var t = Math.pow(Math.random(), 0.65), arm = Math.floor(rand(0, 3)) * TAU / 3;
        var spread = (Math.random() + Math.random() - 1) * (0.5 + 0.5 * (1 - t)), a = arm + t * 6.4 + spread, r = t * m * 0.94;
        x.fillStyle = tint(1 - t * 0.9 + rand(-0.1, 0.1), rand(0.1, 0.75) * (1.05 - t), Math.random() * 0.6);
        var s = Math.random() < 0.04 ? 2.4 : rand(0.6, 1.4);
        x.fillRect(m + Math.cos(a) * r, m + Math.sin(a) * r, s, s);
      }
    });
  }
  paint();

  return {
    paint: paint,
    draw: function (x, dt, scale) {
      var W = S.W, H = S.H, big = Math.max(W, H), t = S.t, calm = S.calm ? 0.25 : 1;
      var lookX = (S.p.x / W - 0.5) * -1, lookY = (S.p.y / H - 0.5) * -1;
      x.save();
      x.scale(scale, scale);
      x.globalCompositeOperation = 'lighter';
      // Two cloud layers grow and fade in turn, so the dive never ends.
      clouds.forEach(function (c, k) {
        var f = (t * 0.03 * calm + k * 0.5) % 1, size = big * (1.1 + f * 2.1);
        x.globalAlpha = Math.pow(Math.sin(f * Math.PI), 1.2) * (VIZ.haze || 0.9);
        x.save();
        x.translate(W / 2 + lookX * 40 * (1 + f), H / 2 + lookY * 40 * (1 + f)); x.rotate(k * 2 + t * 0.012);
        x.drawImage(c, -size / 2, -size / 2, size, size);
        x.restore();
      });
      var g = VIZ.galaxy(S);
      x.globalAlpha = g[3];
      x.save();
      x.translate(g[0] + lookX * 26, g[1] + lookY * 26); x.rotate(-0.42); x.scale(1, 0.5); x.rotate(t * 0.05);
      x.drawImage(galaxy, -g[2] / 2, -g[2] / 2, g[2], g[2]);
      x.restore();
      stars.forEach(function (s) {
        s.z -= dt * 0.045 * calm;
        if (s.z <= 0) { s.z = 1; s.a = rand(0, TAU); s.r = rand(0.06, 1); }
        var k = 0.34 / (s.z + 0.12), px = W / 2 + Math.cos(s.a) * s.r * big * k * 0.6 + lookX * 60 * k, py = H / 2 + Math.sin(s.a) * s.r * big * k * 0.6 + lookY * 60 * k;
        if (px < 0 || py < 0 || px > W || py > H) return;
        x.globalAlpha = smooth((1 - s.z) * 4) * (0.65 + 0.35 * Math.sin(t * 2 + s.a * 9));
        x.fillStyle = tint(s.hue, 1, 0.65);
        var d = s.size * (0.5 + k * 0.75);
        x.fillRect(px - d / 2, py - d / 2, d, d);
      });
      x.restore();
    }
  };
}

var VOICE = {"pl":{"at":[[0.1,3.5,"Morze się cofnęło. To znak, że zaraz wróci."],[3.9,2.89,"Fala ma trzydzieści metrów i nie zwalnia."],[7.09,1.99,"Woda pamięta każdy brzeg."]],"data":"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MDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80DEpwCQBAAA0AAAqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQsSjAAAAAAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAAAAAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NCxKMAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEowAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80DEpAAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQsSjAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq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qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEowAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80DEpAAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQsSjAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqg=="},"en":{"at":[[0.1,3.54,"The sea has pulled back. That means it is coming."],[3.94,3.72,"The wave is thirty metres high, and it is not slowing down."],[7.96,2.2,"Water remembers every shore."]],"data":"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6fy8eyn9vzjguZBW9WluJUaNIQ1f/otoQBjUlrKlblFquR0Fdq4w5sbLCPGMbJ443oyac+Qa9lYwAmYY3cnjn1sj2m0+tP71OJMYGJke//NCxDYUESraXnmE5tSxLgAFYc+tXrysVTqxbS4bL5hv/9aHpc1y1QW0nIy5G4B+44SamKeC1jS5VAtekLVNrbzqATOCYZIRArlOalSrFuJiFJdOSm0UtilEr/1KwEPd/EIaU8kv/Tz2//NAxEETMR7JvsJEXouSxElV/tLAJx2/qYG5vktkuA7ky40YWoS5nuenggWznbpsgDMekTZAWgJmQMG3iQJHMq5tMuOxomQa7tAiMGurNmuiNp12p///0b4mm9Xrd/JNSfLkTRs3fXz/80LETxQR+rmeyMSeylUAZVm4A5AM4YCrZ41J5vygii950q94DjCBV4zQyI/VbG62dUwpHRMNv6dgY7KMKQKMKBOAiFei3LN//////tti3s//6iLgUNBQkallABclt23+2AG42OtGgQL/80DEWhLh+qmeyMR+V3lxwivNy77FPfuWeYU/1rdrMDYqsu4Y0pgYlHVjKq0eVilVZTJWZzPUjpVfZmoktOn//egWon1AFNUthf//Kgm22AMV42MkEGGaBgSGAiMWEHjDAysZYCBxvP/zQsRpE3n6wl9YEAKielVws4l+g6SjBQc8wGCrLSZgIAgQgdjy4tyfJEiJEjL6kDRZuSRMkPNwyJ/N0GQTc3IMOMkCVRJoXN//0LEypObn0jxf//rv99aZFFEEIugmgVzhmmRpS///7//zQMR3JBPaiCubiAB/9aS0C6kbl4xUaKMz55X///f///ZIzTNUqtxmYHbDuBSJZyzgrLvu8wIIvCGYKHRR46lswHGr1t0JBZ2Xw62hUhLwB8W03znJW2OCLYq3gRd7iYznet/634bd//NCxEEhig6wAdl4AA2V6r4kd/bESn+//rGotZ3k8RWZ+cav///////n5tSPSJDki0rq19yOd97iKATCbVrBmZFzLjR84fnMy2yPjB4oZbhax1UwOBBMAZez4qFEWngnYFmYMAsCP74q//NAxBYZEf7SvHpOrMhmuVH/w8ZnMYrZlbyQHgVKJ0S6O13LY1J467U48uWfP5/aksfHgjPPkXa7J/+plENdDCFTxu5aFxrh18VJbFlB9zf38a971uUksMK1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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSnAMAEAADoAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAAAAAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAAAAAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LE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VVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"}};
/* A small WebGL helper, shared by the visualisations with "gl: true". They draw into their own canvas, S.view,
   which is then copied onto the shared one. "solid" asks for depth and smooth edges.
   Returns null where WebGL is missing. */
function makeGL(S, solid) {
  var c = document.createElement('canvas'), gl = c.getContext('webgl', { antialias: !!solid, depth: !!solid, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  c.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (S.gx) S.gx.lost = true; });
  c.addEventListener('webglcontextrestored', function () { S.gx = null; });       // built again on the next frame
  return {
    gl: gl, view: c, lost: false,
    size: function (w, h) { w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (c.width === w && c.height === h) return false; c.width = w; c.height = h; return true; },
    /* names: the uniforms, separated by spaces */
    program: function (vertex, fragment, names, attributes) {
      var prog = gl.createProgram(), u = {};
      [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, 'precision highp float;' + fragment]].forEach(function (s) {
        var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(prog, o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn(gl.getShaderInfoLog(o));
      });
      (attributes || ['a']).forEach(function (n, i) { gl.bindAttribLocation(prog, i, n); });
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
      names.split(' ').forEach(function (n) { u[n] = gl.getUniformLocation(prog, n); });
      return { prog: prog, u: u };
    },
    /* One triangle that covers everything. */
    screen: function () {
      var b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    },
    colors: function (n) {
      var list = []; for (var i = 0; i < n; i++) S.rgb(i / (n - 1)).forEach(function (v) { list.push(v / 255); });
      return new Float32Array(list);
    },
    end: function () { var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
  };
}
/* Realistic scenes, shared by the visualisations with "scene: true". Each one brings a landscape written as a shader
   (vec3 look(vec2 q)), a think(S, dt) that moves the weather, an over(S, g) for sparks, snow and debris in front of it,
   a score for the music and three spoken lines. Everything else is here: light, film, camera shake, music and voice. */

/* What every landscape can use.
   T time, P pointer (-1 to 1), G how fierce it is (0 to 1), F lightning or explosion light, A four numbers of its own,
   K the last tap (x, y, seconds since, strength), C the colours. n2 and n3 are smooth noise, fbm and fbm3 are clouds made of it. */
var NATURE = 'uniform sampler2D N;uniform vec2 R,P,J;uniform float T,G,F;uniform vec4 A,K;uniform vec3 C[5];' +
  'float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}' +
  'mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}' +
  'float n2(vec2 x){vec2 i=floor(x),f=x-i;f=f*f*(3.-2.*f);return texture2D(N,(i+f+.5)/256.).x;}' +
  'float n3(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);vec2 r=texture2D(N,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.).yx;return mix(r.x,r.y,f.z);}' +
  'float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}' +
  'float fbm3(vec3 p){return n3(p)*.52+n3(p*2.03+5.1)*.27+n3(p*4.1+9.7)*.14+n3(p*8.3+2.2)*.07;}' +
  'vec3 lin(vec3 c){return c*c*(c*.3+.7);}';
/* Film: exposure curve, darker corners, a breath of grain. */
var FILM = 'void main(){vec2 f=gl_FragCoord.xy,q=(2.*f-R)/min(R.y,R.x*1.35)+J;vec3 c=max(look(q),0.);vec2 v=f/R-.5;c*=1.-.62*dot(v,v);' +
  'c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(.4545));c+=(h1(f+fract(T)*97.)-.5)*.028;gl_FragColor=vec4(c,1.);}';

function natureInit(S) {
  S.unit = Math.min(S.H, S.W * 1.35);
  if (S.rage !== undefined) return;
  S.rage = 0.25; S.flash = 0; S.shake = 0; S.scale = 1; S.lag = 0.016; S.look = [0, 0]; S.own = [0, 0, 0, 0]; S.hit = [0, 0, 99, 0]; S.bits = [];
  if (VIZ.start) VIZ.start(S);
}

/* Screen position of a point in the shader's coordinates (q), and the other way round. */
function toScreen(S, x, y) { return [S.W / 2 + (x - S.jx) * S.unit / 2, S.H / 2 - (y - S.jy) * S.unit / 2]; }
function toScene(S, x, y) { return [(x - S.W / 2) * 2 / S.unit, (S.H / 2 - y) * 2 / S.unit]; }

function natureTap(S, x, y) {
  var q = toScene(S, x, y), soon = S.hit[2] < 0.4, light = S.flash;
  S.hit = [q[0], q[1], 0, 1]; S.rage = Math.min(1, S.rage + 0.22);
  VIZ.strike(S, q[0], q[1], x, y);
  if (soon) S.flash = light;                        // fast tapping must not become a strobe
  if (!S.p.auto && !S.preview) S.wish = true;       // the voice may speak now
}

function natureBuild(S) {
  var x = S.gx = makeGL(S); if (!x) { S.gx = false; return; }
  var gl = x.gl, n = 256, d = new Uint8Array(n * n * 4), i, seed = 7;
  S.film = x.program('attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}', NATURE + VIZ.look + FILM, 'N R P J T G F A K C');
  if (!S.film) { S.gx = false; return; }
  // Noise the graphics card can read quickly: green repeats red, shifted by one layer, which gives a third dimension.
  for (i = 0; i < n * n; i++) { seed = (seed * 16807) % 2147483647; d[i * 4] = seed >> 8 & 255; d[i * 4 + 3] = 255; }
  for (i = 0; i < n * n; i++) d[i * 4 + 1] = d[(((i % n) + 37) % n + (((i / n | 0) + 17) % n) * n) * 4];
  x.screen();
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}

function natureThink(S, dt) {
  var p = S.p, k = 1 - Math.exp(-dt * 2.2), speed = p.auto ? 0 : Math.min(1, Math.hypot(p.vx, p.vy) / 1100);
  S.look[0] += (clamp(p.x / S.W * 2 - 1, -1, 1) * (p.auto ? 0.5 : 1) - S.look[0]) * k;
  S.look[1] += (clamp(1 - p.y / S.H * 2, -1, 1) * (p.auto ? 0.5 : 1) - S.look[1]) * k;
  S.rage = clamp(S.rage + speed * dt * 0.5 - (S.rage - (p.auto ? 0.3 : 0.38)) * dt * 0.1, 0, 1);
  S.flash *= Math.exp(-dt * 5); S.shake *= Math.exp(-dt * 1.7); S.hit[2] += dt;
  var j = S.calm ? 0 : S.shake * 0.02;
  S.jx = Math.sin(S.t * 31) * j + Math.sin(S.t * 0.7) * 0.006; S.jy = Math.sin(S.t * 37 + 1) * j + Math.sin(S.t * 0.9) * 0.005;
  VIZ.think(S, dt);
}

function natureFrame(S, dt) {
  var g = S.g, W = S.W, H = S.H, i;
  natureThink(S, dt);
  // Heavy pictures: fewer pixels on slow devices, never a slower film.
  S.lag += (dt - S.lag) * 0.04;
  if (S.lag > 0.024 && S.scale > 0.3) { S.scale *= 0.8; S.lag = 0.016; }
  g.clearRect(0, 0, W, H);
  if (!S.gx && S.gx !== false) natureBuild(S);
  var x = S.gx;
  if (x && !x.lost) {
    var gl = x.gl, u = S.film.u, k = Math.min(1, Math.sqrt((S.preview ? 5.5e4 : 4.6e5) * S.scale / (W * H)));
    x.size(W * k, H * k); gl.viewport(0, 0, x.view.width, x.view.height); gl.useProgram(S.film.prog);
    gl.uniform2f(u.R, x.view.width, x.view.height); gl.uniform2f(u.P, S.look[0], S.look[1]); gl.uniform2f(u.J, S.jx, S.jy);
    gl.uniform1f(u.T, S.t % 900 + 20); gl.uniform1f(u.G, S.rage); gl.uniform1f(u.F, S.calm ? Math.min(0.3, S.flash) : S.flash);
    gl.uniform4fv(u.A, S.own); gl.uniform4fv(u.K, S.hit); gl.uniform3fv(u.C, x.colors(5));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    g.imageSmoothingQuality = 'high'; g.drawImage(x.view, 0, 0, W, H);
  } else if (!x) {
    var f = g.createLinearGradient(0, 0, 0, H); for (i = 0; i < 5; i++) f.addColorStop(i / 4, S.col(i / 4, 1));
    g.fillStyle = f; g.fillRect(0, 0, W, H);
  }
  VIZ.over(S, g);
  if (!S.preview) subtitle(S, g, dt);
}
function natureEnd(S) { if (S.gx) S.gx.end(); }

/* A bolt as a camera sees it: a hot core, a blue edge and a wide halo. */
function lightning(g, pts, k, w) {
  g.lineJoin = g.lineCap = 'round'; tracePath(g, pts);
  g.strokeStyle = 'rgba(120,150,255,' + (0.16 * k).toFixed(3) + ')'; g.lineWidth = w * 11; g.stroke();
  g.strokeStyle = 'rgba(170,190,255,' + (0.5 * k).toFixed(3) + ')'; g.lineWidth = w * 3.4; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,' + k.toFixed(3) + ')'; g.lineWidth = w * 1.2; g.stroke();
}

/* ---- voice: three lines, spoken one at a time after a tap, never closer together than the film can carry.
   The words are also shown as subtitles, so nobody misses them. VOICE is put in by the build. ---- */
function speech() { return /^pl/i.test(document.documentElement.lang) ? 'pl' : 'en'; }
function speak(A, S, dt) {
  S.hush = Math.max(0, (S.hush || 0) - dt);
  var v = VOICE && VOICE[speech()]; if (!v) return;
  if (!v.sound) v.sound = A.read(v.data);
  if (!S.wish || S.hush > 0 || !v.sound.buffer) return;
  var n = S.line = S.line === undefined ? 0 : (S.line + 1) % v.at.length, long = v.at[n][1];
  S.wish = false; S.hush = long + 9; S.words = { text: v.at[n][2], t: 0, long: long + 0.7 };
  A.say(v.sound.buffer, v.at[n][0], long);
}
function subtitle(S, g, dt) {
  var w = S.words; if (!w || !S.snd) return;
  w.t += dt; if (w.t > w.long) { S.words = null; return; }
  var size = clamp(S.W * 0.024, 16, 27), a = clamp(Math.min(w.t * 4, (w.long - w.t) * 3), 0, 1), list = [], row = '', i;
  g.font = '500 ' + size + 'px "Instrument Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  w.text.split(' ').forEach(function (s) { if (g.measureText(row + s).width > Math.min(S.W * 0.84, 680)) { list.push(row); row = ''; } row += s + ' '; }); list.push(row);
  g.save(); g.globalAlpha = a; g.lineJoin = 'round'; g.lineWidth = size * 0.2; g.strokeStyle = 'rgba(8,8,14,.62)'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 12; g.fillStyle = '#f7f4ee';
  for (i = 0; i < list.length; i++) ['strokeText', 'fillText'].forEach(function (put) { g[put](list[i].trim(), S.W / 2, S.H * 0.2 + i * size * 1.35); });
  g.restore();
}

/* ---- music: a slow film score. Strings and a low pulse are always there, drums and a figure in the high strings join
   as the scene grows fierce, so the visitor's hand conducts it. ---- */
function score(A, S, dt) {
  var m = VIZ.music, now = A.now(), beat = 60 / m.bpm / 2;
  if (!S.barAt || now - S.barAt > 1) { S.barAt = now + 0.05; S.note = Math.ceil((S.note || 0) / 16) * 16; }
  while (S.barAt < now + 0.12) {
    var n = S.note++, w = Math.max(0, S.barAt - now), chord = m.chords[(n >> 4) % m.chords.length], root = m.root, r = S.rage, s = n % 16;
    var hz = function (st) { return root * Math.pow(2, st / 12); };
    if (s === 0) {
      A.chord(chord.map(function (c) { return hz(c + 12); }), { cut: 380 + r * 900, cutTo: 260, attack: beat * 5, decay: beat * 13, gain: 0.032 + r * 0.012, wait: w, hall: 0.9, dry: 0.6, fat: 9 });
      A.tone(hz(chord[0] - 12), { type: 'triangle', attack: 0.3, decay: beat * 14, gain: 0.2, wait: w, hall: 0.3 });
    }
    if (s % 8 === 4) A.tone(hz(chord[(n >> 3) % chord.length] + 24), { type: m.lead || 'triangle', cut: 2200, attack: 0.25, decay: beat * 7, gain: 0.05, wait: w, hall: 1, echo: 0.35, pan: 0.3 });
    if (r > 0.42 && (s === 0 || s === 6 || s === 10)) { A.tone(78, { to: 40, glide: 0.4, attack: 0.003, decay: 0.75, gain: 0.55 * r, wait: w, hall: 0.6 }); A.noise({ cut: 520, attack: 0.002, decay: 0.16, gain: 0.35 * r, wait: w, hall: 0.6 }); }
    if (r > 0.6) A.tone(hz(chord[[0, 1, 2, 1][n % 4] % chord.length] + 24), { type: 'sawtooth', cut: 900 + r * 1600, attack: 0.008, decay: 0.16, gain: 0.045 * r, wait: w, pan: n % 2 ? 0.45 : -0.45, hall: 0.4 });
    S.barAt += beat;
  }
}
function natureLive(A, S, dt) {
  score(A, S, dt); speak(A, S, dt);
  A.shape(0.12 + S.rage * 0.6 + S.energy * 0.3, 1 + S.energy * 0.06);
  if (VIZ.live) VIZ.live(A, S, dt);
}
/* A blow the whole hall answers: brass, a deep drum and rolling thunder. */
function boom(A, pan, k, hz) {
  A.tone(hz || 62, { to: 27, glide: 0.7, attack: 0.004, decay: 2.2, gain: 0.8 * k, hall: 0.7, dry: 1 });
  A.chord([VIZ.music.root, VIZ.music.root * 1.5, VIZ.music.root * 2.01], { cut: 900, cutTo: 130, attack: 0.05, decay: 2.6, gain: 0.07 * k, hall: 0.9, fat: 16 });
  A.noise({ cut: 1500, cutTo: 60, attack: 0.01, decay: 3.4, gain: 0.7 * k, pan: pan, hall: 0.9 });
}
/* Tsunami: a wall of water stands up behind a lighthouse. The hand moves the crest and draws the sea higher, a tap makes it break. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.12,
  // Deep water, water with light behind it, storm cloud, the low sun, foam.
  colors: ['#04181E', '#1F8A86', '#39464C', '#E9C48C', '#E6F1F0'],
  bg: '#0a1518',

  music: { bpm: 66, root: 32.7, chords: [[0, 7, 12, 16], [-3, 4, 9, 12], [-7, 0, 5, 9], [-5, 2, 7, 11]], lead: 'sine' },
  sound: {
    drone: { notes: [32.7, 49, 65.4], cut: 110, open: 9, gain: 0.24, wind: 3, q: 0.7 },
    tap: function (A, S, pan) {
      boom(A, pan, 1, 58);
      A.noise({ cut: 300, cutTo: 3800, attack: 0.5, decay: 1.2, gain: 0.9, pan: pan, hall: 0.6 });
      A.noise({ filter: 'highpass', cut: 2600, attack: 0.7, decay: 3.4, gain: 0.34, wait: 0.25, pan: -pan, hall: 0.8 });
    },
    live: natureLive
  },
  // Swell rolling past, gulls that have already left, and a fog horn.
  live: function (A, S, dt) {
    if ((S.roll = (S.roll || 0) - dt) <= 0) { S.roll = rand(1.6, 3.4); A.noise({ cut: rand(260, 700), cutTo: rand(900, 2200), attack: 1.1, decay: 2, gain: 0.3 + S.rage * 0.4, pan: rand(-0.8, 0.8), hall: 0.6 }); }
    if ((S.horn = (S.horn === undefined ? 5 : S.horn) - dt) <= 0) { S.horn = rand(17, 26); A.chord([98, 123.5], { cut: 420, attack: 0.3, decay: 2.4, gain: 0.05, hall: 1, dry: 0.3 }); }
  },

  // A: distance of the crest, its height, how much of it is breaking, where along the shore it is highest.
  look: 'float swell(vec2 p){float t=T*.7;return (n2(p*.55+vec2(0.,t*.5))-.5)*.34+(n2(p*1.35+vec2(t*.3,t*.8))-.5)*.16;}' +
    'float ripple(vec2 p){float t=T;return (n2(p*3.4+vec2(t*.5,t*1.1))-.5)*.075+(n2(p*8.+vec2(-t,t*1.7))-.5)*.032+(n2(p*19.+t*2.)-.5)*.011;}' +
    'float top(float x){float k=x-A.w;return A.y*(.72+.34*exp(-k*k*.09)+.16*(n2(vec2(x*.45+T*.05,3.))-.5)+.07*(n2(vec2(x*1.9-T*.1,9.))-.5));}' +
    // The crest leans forward: the higher the point, the closer to the camera its water is taken from.
    'float wave(vec3 p,out float u,out float h){h=top(p.x);float y=clamp(p.y/h,0.,1.3);u=p.z-A.x-1.1*sin(p.x*.22+.6)+y*y*y*1.25;float s=u<0.?exp(-u*u*(1.1-.35*y)):exp(-u*u*.05);return h*s;}' +
    'float sea(vec3 p){float u,h;float w=wave(p,u,h);return p.y-w-swell(p.xz)*(1.-.45*w/h)-ripple(vec2(p.x,p.z+p.y*1.2-w*.2));}' +
    'vec3 sky(vec3 d){vec3 st=lin(C[2]),su=lin(C[3]);float y=max(d.y,0.);vec2 p=d.xz/(y+.16);float a=fbm(p*.55+vec2(T*.02,0.)),b=fbm(p*.55+vec2(T*.02,0.)+vec2(.22,.12));' +
    'vec3 c=mix(st*.35,st*1.7,smoothstep(.28,.75,a))*(1.+(a-b)*3.2);float g=max(dot(d,normalize(vec3(.42,.2,1.))),0.);c+=su*(pow(g,7.)*.75+pow(g,60.)*1.4)*(.35+.9*smoothstep(.4,.7,a));' +
    'c=mix(c,mix(st*1.3,su*.8,pow(g,3.)),exp(-y*7.));return c+F*vec3(.7,.8,1.)*smoothstep(.3,.7,a);}' +
    'vec3 look(vec2 q){vec3 o=vec3(P.x*.25,.62+P.y*.08+swell(vec2(0.,0.))*.5,0),d=normalize(vec3(q.x+P.x*.04,q.y+.1,1.7));vec3 dp=lin(C[0]),tl=lin(C[1]),fo=lin(C[4]),su=lin(C[3]);vec3 L=normalize(vec3(.42,.26,1.));' +
    'float t=.35,pt=.35,v,pv=1.;bool hit=false;for(int i=0;i<96;i++){vec3 p=o+d*t;v=sea(p);if(v<.004*t){hit=true;break;}if(t>34.||p.y>5.5&&d.y>0.)break;pt=t;pv=v;t+=max(v*.42,.012+.006*t);}' +
    'vec3 c;float far=60.;if(!hit)c=sky(d);else{for(int i=0;i<4;i++){float m=(t+pt)*.5;if(sea(o+d*m)<0.)t=m;else pt=m;}far=t;vec3 p=o+d*t;vec2 e=vec2(.012+.004*t,0.);' +
    'vec3 n=normalize(vec3(sea(p+e.xyy)-sea(p-e.xyy),sea(p+e.yxy)-sea(p-e.yxy),sea(p+e.yyx)-sea(p-e.yyx)));float u,h;float w=wave(p,u,h),y=clamp(p.y/h,0.,1.2),face=smoothstep(.12,.45,w/h)*step(u,.6);' +
    'float fr=.03+.97*pow(1.-max(dot(n,-d),0.),5.);vec3 rf=reflect(d,n);rf.y=abs(rf.y);' +
    // Light comes through where the wall is thin, near the top.
    'float thin=face*smoothstep(.35,1.,y)*(.35+.65*pow(max(dot(d,L),0.),3.));vec3 body=dp*(.8+.8*max(n.y,0.))+tl*(.05+.13*max(dot(n,L),0.)+.1*face*y)+tl*thin*(1.1+su*.6);' +
    'c=mix(body,sky(rf),fr*.85);c+=su*pow(max(dot(rf,L),0.),90.)*1.3;' +
    // Foam: lace pulled up the face, a boiling crest, white water at the foot.
    'vec2 k=vec2(p.x*1.6,p.y*.75-T*.55+p.z*.35);k.x+=.35*(n2(k*1.7)-.5);float f1=n2(vec2(k.x*2.6,k.y*1.1))*.5+n2(vec2(k.x*6.,k.y*2.3))*.3+n2(vec2(k.x*14.,k.y*6.))*.2;float f2=abs(f1-.5)*2.;' +
    'float lace=smoothstep(.16,.02,f2)*(.25+.75*smoothstep(.35,.7,n2(k*.8+4.)));float br=n2(vec2(p.x*2.3,T*.7))*.22+n2(vec2(p.x*7.,T*1.6+p.y*3.))*.1;' +
    'float cr=smoothstep(.97-A.z*.42,1.06-A.z*.3,y+br*.75)*step(u,1.2);float ft=smoothstep(.34,.06,y+(f1-.5)*.5)*smoothstep(-2.7,-1.1,u)*step(u,.2)*(.5+.5*G);' +
    'float flat_=(1.-face)*smoothstep(.63,.78,fbm(p.xz*vec2(1.1,1.7)+vec2(0.,T*.25)))*.8;float foam=clamp(lace*face*(.45+.5*y)+cr+ft*(.35+f1)+flat_*(.4+f1*.8),0.,1.);' +
    'float fs=.5+.6*n2(p.xy*vec2(9.,9.)+T)+.35*n2(p.xy*24.);c=mix(c,fo*fs*(.34+.62*max(dot(n,normalize(vec3(.3,.8,-.35))),0.)+su*.35*thin+F*.7),foam);' +
    'c=mix(c,sky(normalize(vec3(d.x,.03,d.z)))*.9,1.-exp(-t*t*.0022));}' +
    // Spindrift torn off the crest, seen against the sky.
    'float zc=A.x-.9,tc=(zc-o.z)/d.z;vec3 s=o+d*tc;float ht=top(s.x),up=(s.y-ht*.93)/ht;if(up>-.12&&up<.5&&tc<far+3.){float m=fbm(vec2(s.x*2.3+T*.4+s.y*.5,s.y*2.1-T*1.1))*.8+fbm(vec2(s.x*13.,s.y*8.-T*4.))*.26;float a=smoothstep(.38,.92,m+A.z*.24-up*1.25+.03)*smoothstep(-.12,.02,up);c=mix(c,fo*(.55+su*.5+F),a*.72);}' +
    // The lighthouse on its rock, for scale.
    'float zl=5.2;if(far>zl/d.z){vec3 r=o+d*((zl-o.z)/d.z);vec2 b=r.xy-vec2(1.55,.0);float rk=.2*(1.-pow(abs(b.x)/.62,1.6))+.13*(fbm(vec2(b.x*5.,1.))-.4)+.05*n2(vec2(b.x*21.,2.));vec3 fog=sky(normalize(vec3(d.x,.05,1.)))*.3;' +
    'float bw=.062-.02*clamp((b.y-.1)/.75,0.,1.),y=b.y-.12;float tw=smoothstep(bw+.004,bw-.002,abs(b.x))*step(0.,y)*step(y,.62);float sh=.35+.65*smoothstep(-1.,.8,b.x/bw);vec3 st=mix(vec3(.62),vec3(.34,.03,.02),step(.5,fract(y*3.2+.1)));' +
    'c=mix(c,st*sh*.42+fog*.4,tw);float gl=step(abs(b.x),.05)*step(.62,y)*step(y,.72);c=mix(c,vec3(.03),smoothstep(.075,.07,abs(b.x))*step(.61,y)*step(y,.635));float an=T*.9,on=pow(max(cos(an),0.),24.);c=mix(c,vec3(1.,.86,.55)*(.8+3.*on),gl*step(.012,abs(abs(b.x)-.024)));' +
    'c=mix(c,vec3(.03),step(abs(b.x),.056*(1.-(y-.72)/.09))*step(.72,y)*step(y,.81));vec2 lb=b-vec2(0.,.79);float ba=exp(-abs(lb.y+lb.x*.02)*(16./(.25+abs(lb.x))))*smoothstep(3.6,0.,abs(lb.x))*pow(abs(sin(an)),1.5)*step(0.,lb.x*sin(an));c+=vec3(1.,.85,.6)*ba*.3+vec3(1.,.8,.5)*exp(-dot(lb,lb)*170.)*(.35+1.6*on);' +
    'c=mix(c,vec3(.02,.022,.022)*(.6+2.6*fbm(b*13.))+fog*.25,step(b.y,rk));float sp=fbm(vec2(b.x*6.,b.y*7.-T*1.6));c=mix(c,fo*.6,smoothstep(.42,.75,sp+.32-(b.y-.02)*2.3*(1.-.5*G)-abs(b.x)*.35)*smoothstep(1.,.7,abs(b.x))*.85*step(b.y,.7));}' +
    'return c;}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [8.6, 2.2, 0.3, 0]; },
  think: function (S, dt) {
    var a = S.own, k = 1 - Math.exp(-dt * 0.8);
    a[1] += (2 + S.rage * 1.5 + Math.sin(S.t * 0.23) * 0.2 - a[1]) * k; a[0] += (8.7 - S.rage * 1.5 + Math.sin(S.t * 0.17) * 0.5 - a[0]) * k;
    a[2] += (0.22 + S.rage * 0.45 - a[2]) * dt * 0.35; a[3] += (S.look[0] * 5 - a[3]) * k;
    S.bits = S.bits.filter(function (b) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= dt * 0.75; b.vx *= 1 - dt * 0.6; return b.t < b.life; });
    var n = (S.preview ? 0.15 : 0.9) * S.rage;
    if (Math.random() < n) VIZ.spray(S, rand(-1.4, 1.4), VIZ.crest(S), 2, 0.25);
  },
  crest: function (S) { return (S.own[1] * 0.98 - 0.62) / (S.own[0] - 1.1) * 1.7 - 0.1; },
  spray: function (S, x, y, n, k) { while (n--) S.bits.push({ x: x + rand(-0.06, 0.06), y: y + rand(-0.03, 0.03), vx: rand(-0.4, 0.4) * k, vy: rand(0.1, 1) * k, t: 0, life: rand(0.7, 2.2), s: rand(0.4, 1.8) }); },
  strike: function (S, x) { S.own[2] = 1.15; S.shake = 0.9; S.flash = 0.25; VIZ.spray(S, x, VIZ.crest(S), S.preview ? 20 : 130, 0.95); },
  over: function (S, g) {
    S.bits.forEach(function (b) {
      var q = toScreen(S, b.x, b.y), k = Math.min(1, (b.life - b.t) * 1.6), s = b.s * S.unit / 640;
      g.fillStyle = 'rgba(226,240,240,' + (0.62 * k).toFixed(3) + ')'; g.beginPath(); g.ellipse(q[0], q[1], s * 0.8, s * (1 + Math.min(2, Math.abs(b.vy) * 2)), Math.atan2(b.vx, b.vy || 0.01), 0, TAU); g.fill();
    });
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="tsunami"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.tsunami = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
