/*! SI Space: Supercell. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="supercell" style="height:100vh"></div>
   <script src="si-supercell.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   With sound on it speaks after a tap: Polish on pages with lang="pl", English on all others.
   From code: SiViz.supercell.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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

var VOICE = {"pl":{"at":[[0.1,3.13,"Lej dotknął ziemi. Skręca w naszą stronę."],[3.53,3.12,"Wiatr przekracza trzysta kilometrów na godzinę."],[6.95,3.64,"Nie uciekniesz przed nim. Możesz tylko zejść mu z drogi."]],"data":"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Qy//yysn/+xUf/+XL//UqF//5U//6GKrf/6lCgL/PfiJTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVWEAA6CvsGMuP/zQsTsFfh+QAxjBhS9EE8FAFnPGtLY2vjtTQHKeP1VFUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMTwFzLUzKD/hAxVVVVVVVVVVVVVVVVVVVVVVQolTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxL8G4Bwl4P+4AFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKYAcAQAAMAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAAAAAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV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f2T9aTeJnRYXPN1WVXURL9X//7IheAkZgSRLjGzOTVDX4agnEgQUOMxrPWk1RlJoa7UgIKHGY1n1YazqhgTq3/ssNf/zQsTME+H+aPRZhlyOTQ/yNQ0AvCplrAVIgJr1En7XypIen/29Yt/+E04STEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqrRAN4pkgDcGvcc6lhK0NJzBIjLZgtUx2kP/zQMTYEzICVCowhqCUD9ZFzpENDXwrjTqgAPJhZU+VTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxOYTgZIYAmJGAFVVVVVVVVVVMoiRFzLKhSIylkXITEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxNAK6DS54P92IFVVVVVVVVVVVVVVVVVVVVVVVSVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LErwMADAAA+AAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpQAgBAAACAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAAAAAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVV8WaAKXws2B5f4FhkU/CKAhAyPwL8C7BI/8C8C0DAH//A7gNMG25L//4K4JgUCWC6DILn//4bAbiZMJQLQIwMAf////2NzpJk//NCxKMAAANIAAAAALgnALYMgOeS5udHv/////m5gSix6D0JQcY53UXGHIXEP//////x7l9Ny4yDASu4jP2ajjJ6uvFFGrxwOjaY81uKYwiXMLXFLEnp+IDzbGnhufkNY2mJjuRojLjx//NAxKQAAANIAUAAABGY8hwZHfKEjjCfYbPVnpg+K58w+88yh2icmFb6EXWnl6il+urOlJWPNTL2diYgczsh7X/ms22m/nvt276w/8+//wXzJi3v77Vndb6003q7Ls/Nfu7uUm/zNdz/80LE/xy72hgBk2gA6en56ZrMzPzAJ/+ETv8/RQBGlKaatJxHcGBo0vjQjXGRzQHGcx1HTsqbMZL8xAdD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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ=="},"en":{"at":[[0.1,3.64,"The funnel has touched the ground. It is turning towards us."],[4.04,3.29,"The wind is over three hundred kilometres an hour."],[7.62,3.71,"You cannot outrun it. You can only get out of its way."]],"data":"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Vf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVV8AAAEA+AGMRh4XRAOn+AzYfITf4fOL4Ok/w4wcZBBOn/j7FxijkQIP//ilx0DsIQtkEFwf//kPJ8rGpBxkyYNDX////LxEBk//NAxKQAAANIAAAAAAm3OGJEx3lxZfMv////8nCIF9AuHSfJM0TJ84ThUNzT//////8nDM3LZ43VpOd+2u222+31/31ooAFTHgEBjy2EjgnHSaTjogLNTEHFSKWH5DkCALAlggX4+gn/80LEowAAA0gBQAAARGIw6iaTHyQqxLG0oHevvlpPNOxKPwIRAgkcspxombmhuaDUQo2j0PabP+s32PfrkIZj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qqqqqqqqqqqqqqqqqqqqqv/zQsSjAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEowAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80DEpAAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqg=="}};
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
/* Supercell: a tornado crosses an open plain under a turning storm. The hand leads the funnel, a tap calls down lightning. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.1,
  // Cloud shadow, cloud light, the gap at the horizon, dust, fields.
  colors: ['#1B2326', '#8E9A97', '#E8C27A', '#7A5B3C', '#8A7A3E'],
  bg: '#12181a',

  music: { bpm: 84, root: 36.7, chords: [[0, 7, 12, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [0, 7, 14, 15]] },
  sound: {
    drone: { notes: [36.7, 55, 73.4], cut: 120, open: 9, gain: 0.24, wind: 2.6, q: 1.2 },
    tap: function (A, S, pan) {
      A.noise({ filter: 'highpass', cut: 1800, attack: 0.001, decay: 0.12, gain: 0.8, pan: pan, hall: 0.6 });
      for (var i = 0; i < 5; i++) A.noise({ cut: 2600 - i * 420, cutTo: 200, attack: 0.002, decay: 0.12, gain: 0.5, wait: 0.03 + i * rand(0.03, 0.08), pan: pan, hall: 0.7 });
      boom(A, pan, 1, 55);
    },
    live: natureLive
  },
  // The funnel roars, and now and then something heavy is torn loose.
  live: function (A, S, dt) {
    if ((S.gust = (S.gust || 0) - dt) > 0) return; S.gust = rand(0.5, 1.4) / (0.6 + S.rage);
    A.noise({ filter: 'bandpass', cut: rand(140, 420), cutTo: rand(90, 700), q: 1.6, attack: 0.6, decay: 1.6, gain: 0.3 + S.rage * 0.5, pan: clamp(S.own[0] / 4, -0.8, 0.8), hall: 0.5 });
    if (Math.random() < S.rage * 0.4) A.tone(rand(90, 240), { fm: 2.4, ratio: 1.47, attack: 0.002, decay: 0.5, gain: 0.1, pan: rand(-0.8, 0.8), hall: 0.9 });
  },

  look: 'vec2 ax(float y){return A.xy+vec2(sin(y*.9+T*.45)*.3,cos(y*1.2+T*.38)*.22)*(1.-y*.27);}' +
    // Funnel and the skirt of dust around its foot. x: density, y: how much of it is earth.
    'vec2 den(vec3 p){float h=clamp(p.y/3.4,0.,1.);vec2 e=p.xz-ax(p.y);float r=length(e),w=.13+.16*G+.2*h*h+2.3*pow(h,7.);' +
    'vec3 s=vec3(rot(T*2.6-p.y*1.7)*e*(1.1/(.35+w*.6)),p.y*1.25-T*.35);float n=n3(s*2.1)*.55+n3(s*4.7)*.3+n3(s*10.)*.15-.5;' +
    'float f=smoothstep(w,w*.45,r+n*(.16+w*.75));float b=.75+G*.9,y=p.y/(.62+.5*G);vec3 z=vec3(rot(T*1.3)*e*1.6,p.y*2.6-T*.8);' +
    'float m=n3(z)*.55+n3(z*2.3)*.3+n3(z*5.1)*.15;float d=smoothstep(1.,.25,length(vec2(r/b,y))+(m-.45)*2.3)*smoothstep(-.02,.1,p.y+(m-.5)*.12);return vec2(max(f,d*.75),d/(f+d+.01));}' +
    'float deck(vec2 p){vec2 e=p-A.xy;float r=length(e);e=rot(3.6*exp(-r*.16)+T*.045)*e;return fbm(e*.42+3.)*.7+fbm(e*vec2(1.3,.9)+T*.02)*.3;}' +
    'vec3 look(vec2 q){vec3 o=vec3(0,.2,0),d=normalize(vec3(q.x+P.x*.06,q.y+.3+P.y*.05,1.75));' +
    'vec3 dk=lin(C[0]),lt=lin(C[1]),gap=lin(C[2]),dirt=lin(C[3]),crop=lin(C[4]);vec3 L=normalize(vec3(.75,.22,.5));' +
    'float warm=smoothstep(-.9,.9,d.x);vec3 hor=mix(lt*.3,gap*.95,warm);vec3 c;float far;' +
    'if(d.y>0.){float t=(3.3-o.y)/max(d.y,.015);vec2 p=o.xz+d.xz*t;far=t;float k=deck(p),k2=deck(p+L.xz*.8);' +
    'vec3 cl=mix(dk*.35,lt*.36,smoothstep(.3,.75,k));cl*=1.+(k-k2)*3.;cl=mix(cl,cl*vec3(.78,1.02,.86),.7);' +
    'float r=length(p-A.xy);cl*=.42+.58*smoothstep(1.,9.,r);cl+=gap*.3*smoothstep(12.,34.,t)*warm*k;' +
    'cl+=F*vec3(.75,.85,1.1)*smoothstep(.35,.75,k)*2.2*exp(-abs(d.x-K.x*.5)*1.6);c=mix(cl,hor,1.-exp(-t*.028));' +
    // Curtains of rain in the distance.
    'float rn=n2(vec2(d.x*26.+T*.2,d.y*1.3+T*.9))*n2(vec2(d.x*4.-T*.03,3.));c=mix(c,dk*1.6+lt*.06,rn*.85*smoothstep(.42,.02,d.y)*smoothstep(.35,-.5,d.x));}' +
    'else{float t=-o.y/min(d.y,-.0012);vec3 p=o+d*t;far=t;vec2 g=p.xz;float w=n2(g*vec2(1.2,.5)+vec2(T*1.6,0.))*.6+n2(g*3.+vec2(T*3.,0.))*.4;' +
    'float s=fbm(g*vec2(9.,5.)),field=smoothstep(.42,.58,n2(g*vec2(.35,.16)+4.));float bl=n2(vec2(d.x/-d.y*70.,-1./d.y*2.4))*.6+n2(vec2(d.x/-d.y*160.,-1./d.y*5.))*.4;s=mix(s,bl,.5*exp(-t*.12));vec3 base=mix(crop,crop*vec3(.55,.72,.42),field);' +
    'c=base*(.05+.5*s*s+.3*w*w*s);c*=mix(.55,1.15,smoothstep(.35,.75,n2(g*.22-T*.06)));' +
    // A road with a worn centre line.
    'float x=g.x+1.05-.02*g.y,ed=abs(x)+(s-.5)*.05;vec3 road=vec3(.055,.06,.062)*(.7+.6*n2(g*vec2(30.,8.)))+.05*hor;road=mix(road,vec3(.5,.37,.08),smoothstep(.022,.012,abs(x))*step(.42,fract(g.y*.55))*.8);' +
    'c=mix(c,dirt*.22,smoothstep(.5,.4,ed));c=mix(c,road,smoothstep(.36,.34,ed));' +
    'c*=1.-.5*exp(-length(g-A.xy)*.9);c+=F*.12*vec3(.7,.8,1.);c=mix(c,hor*.62,1.-exp(-t*.05));}' +
    // Telegraph poles and sagging wires along the road.
    'float tp=(-.52-o.x)/d.x;if(d.x<0.&&tp>0.&&tp<far){vec3 p=o+d*tp;float s=mod(p.z,1.7),pole=min(s,1.7-s);float u=(s/1.7-.5);float aa=.0016*tp;' +
    'float m=smoothstep(.02+aa,.02,pole)*step(p.y,.92);m=max(m,smoothstep(.12+aa,.12,pole)*smoothstep(.012+aa,.01,abs(p.y-.85)));m=max(m,.75*smoothstep(.005+aa,.003,abs(p.y-.78-u*u*.4)));c=mix(c,mix(vec3(.012),hor*.5,1.-exp(-tp*.05)),m*step(p.y,1.));}' +
    // The funnel itself: light gathered step by step through turning dust.
    'vec2 a=A.xy-o.xz;float b=dot(a,d.xz)/dot(d.xz,d.xz),h=length(a-d.xz*b),rr=2.9;if(h<rr){float hw=sqrt(rr*rr-h*h)/length(d.xz),t=max(b-hw,.5),e=min(b+hw,far),st=(e-t)/46.;t+=st*h1(gl_FragCoord.xy+fract(T)*61.);float al=1.;vec3 s=vec3(0);' +
    'for(int i=0;i<46;i++){if(t>e||al<.02)break;vec3 p=o+d*t;if(p.y>3.35)break;vec2 v=den(p);if(v.x>.01){float sh=den(p+L*.22).x;float lit=exp(-sh*2.4);' +
    'vec3 m=mix(mix(dk*.55,lt*.75,lit),mix(dirt*.3,dirt*1.25+gap*.12,lit),v.y);m+=gap*.3*lit*warm;m+=F*vec3(.6,.7,.95)*(.25+lit*.6);float ab=1.-exp(-v.x*st*(9.+G*5.));s+=m*ab*al;al*=1.-ab;}t+=st;}' +
    's=mix(s,hor*.55*(1.-al),.22);c=c*al+s;}return c*1.1;}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [0, 9.5, 0, 0]; S.arcs = []; },
  think: function (S, dt) {
    S.own[0] += (S.look[0] * 3.6 - S.own[0]) * (1 - Math.exp(-dt * 0.9));
    S.arcs = S.arcs.filter(function (a) { return (a.t += dt) < 0.42; });
    var most = S.preview ? 26 : 90;
    while (S.bits.length < most) S.bits.push({ a: rand(0, TAU), r: rand(0.25, 1.5), y: Math.pow(Math.random(), 1.8) * 1.5, s: rand(0.6, 2.6), v: rand(1.8, 4), n: rand(0, TAU) });
    S.bits.forEach(function (b) { b.a += b.v * dt * (0.6 + S.rage); b.n += dt * 7; b.y += dt * 0.1; if (b.y > 1.6) b.y = 0; });
  },
  strike: function (S, x, y, px, py) {
    S.flash = 1; S.shake = 0.7;
    var foot = Math.max(py, S.H * 0.6);
    S.arcs.push({ t: 0, list: [boltPath(px + rand(-80, 80), -10, px, foot, 0.2), boltPath(px, foot * 0.45, px + rand(-160, 160), foot * 0.8, 0.26)] });
  },
  over: function (S, g) {
    var U = S.unit, base = S.own[1], i;
    // Boards, branches and straw circling the funnel.
    S.bits.forEach(function (b) {
      var z = base + Math.sin(b.a) * b.r, x = S.own[0] + Math.cos(b.a) * b.r, f = 1.75 / z, q = toScreen(S, x * f - S.look[0] * 0.06, (b.y - 0.2) * f - 0.3 - S.look[1] * 0.05), s = b.s * U / 760;
      g.fillStyle = Math.sin(b.a) > 0 ? 'rgba(34,29,24,.5)' : 'rgba(20,17,14,.9)';
      g.save(); g.translate(q[0], q[1]); g.rotate(b.n); g.fillRect(-s * 2, -s * 0.5, s * 4, s * Math.max(0.35, Math.abs(Math.sin(b.n)))); g.restore();
    });
    S.arcs.forEach(function (a) { var k = a.t < 0.1 ? 1 : (1 - a.t / 0.42); g.globalCompositeOperation = 'lighter'; a.list.forEach(function (l, n) { lightning(g, l, k * (n ? 0.5 : 1), U / 420); }); g.globalCompositeOperation = 'source-over'; });
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="supercell"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.supercell = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
