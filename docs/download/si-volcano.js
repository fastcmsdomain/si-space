/*! SI Space: Volcano. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="volcano" style="height:100vh"></div>
   <script src="si-volcano.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   With sound on it speaks after a tap: Polish on pages with lang="pl", English on all others.
   From code: SiViz.volcano.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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

var VOICE = {"pl":{"at":[[0.1,3.05,"Góra spała czterysta lat. Dziś się obudziła."],[3.45,2.23,"Słup popiołu sięga stratosfery."],[5.98,2.4,"Pod naszymi stopami płynie ogień."]],"data":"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qqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQsSjAAAAAAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAAAAAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NCxKMAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEowAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80DEpAAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQsSjAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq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VVVVVVVVVTJiR//zQsShC8gqLhZiQgQ6NPUdXTQRjCo+fyozmAC5Nl8PxUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMTNDIBQqAD/uARVVVVVVVVVVVVVVVVVVVVVVRHVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxLoFoBgAAP+AAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKYAYAQAAHgAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAAAAAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVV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VVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU="},"en":{"at":[[0.1,4.44,"The mountain slept for four hundred years. Today it woke up."],[4.84,2.74,"The ash column has reached the stratosphere."],[7.88,2.6,"There is fire flowing beneath our feet."]],"data":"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oGbiSGLpcmBAhF9/3q1VArP/80LEMRLQSRyi/7oA8JFv7CX94d/1/5b+PPfwr/WCxH+RDrv6P4SVwAOpG+FzL+Nxg8t8FKPRhPU3IT5jRCLDMqsdYxmBAzCtAoMlhPDeNwjVNO0ZTEFNRTMuMTAwVVVVVVVVVVVVVVX/80DEQQpQMGFA/7QEVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsRyALAEAADgAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAAAAAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAAAAAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVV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c1KFqGYCYBQEDJEfWn3ZYhwDOdBY7WT/80DEChSpxrGsMMqUvVwua+EYxr0i9jpWeZMVhqOqBNFK0xnS+ZmFnlqSjmaIsxDGLaUjNQzlto/Ky0DwseREoSVPVA0VO9KyIk8OeWxLrd5FZjlQDS5JbbD/cko4MCbUKJCiaCaqW//zQsQSEvjKulYYRuoFDBQElWB8TCqh4UFEOq3FXRFIw6GmxEVPIywCPeGuRQ5gdKuVxUNqKiI9LKCpCxX7m64lcv0MZkhECpxojeDFCCq1Q1e0rJPFhXKWnq35bfzOUqial5v/m8gyCv/zQMQiD6k+TBJ4hpyk1EhVQlEWJXHQE5od8BPEWs7/+t/RKlej/z3w7RpIBUFgaQgpZSINNKplYYEdLAYIO5H/qzWXsoIRusMcVFsWF+LCuKijf1C/+KNqFhXFWaxUW/iwr1iv/rFW//NCxD4QAJHUDMPGCP8WTEFNRTMuMTAwVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxFoAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"}};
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
/* Volcano: a mountain wakes at dusk. The hand turns the camera and stirs the magma, a tap sets off an eruption. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.12,
  // Rock, ash, dusk at the horizon, lava, white-hot lava.
  colors: ['#15131A', '#6A5F63', '#B5573F', '#FF4A12', '#FFD27A'],
  bg: '#0e0b12',

  music: { bpm: 72, root: 34.6, chords: [[0, 7, 12, 13], [0, 6, 12, 15], [1, 8, 13, 17], [-2, 5, 10, 13]], lead: 'triangle' },
  sound: {
    drone: { notes: [34.6, 51.9, 69.2], cut: 100, open: 10, gain: 0.28, wind: 1.6, q: 1.4 },
    tap: function (A, S, pan) {
      boom(A, pan, 1.15, 48); A.kick(0, 0.9, 110);
      for (var i = 0; i < 10; i++) A.noise({ filter: 'bandpass', cut: rand(200, 1100), q: 2, attack: 0.002, decay: rand(0.06, 0.25), gain: rand(0.2, 0.6), wait: 0.5 + rand(0, 2.2), pan: rand(-0.8, 0.8), hall: 0.6 });
    },
    live: natureLive
  },
  // The ground growls, lava bubbles.
  live: function (A, S, dt) {
    if ((S.growl = (S.growl || 0) - dt) <= 0) { S.growl = rand(1.5, 4); A.tone(rand(30, 46), { to: rand(24, 34), type: 'sawtooth', cut: 130, attack: 0.5, decay: 1.8, gain: 0.3 + S.rage * 0.3, pan: rand(-0.5, 0.5), hall: 0.5 }); }
    if (Math.random() < dt * (1.5 + S.rage * 4)) A.tone(rand(90, 200), { to: rand(220, 420), attack: 0.01, decay: 0.09, gain: 0.09, pan: rand(-0.8, 0.8), hall: 0.5 });
  },

  // A: wind at the top of the column, how hard it is blowing out, age of the last blast, position of the lightning.
  look: 'float ground(vec2 p){vec2 c=p-vec2(0.,12.);float r=length(c),a=atan(c.x,-c.y);float rid=n2(vec2(a*3.2+9.,r*.35))*.6+n2(vec2(a*7.5+4.,r*.8))*.4;' +
    'float h=5.*exp(-r*.36)-.62*smoothstep(.62,.1,r);h-=(1.-abs(rid*2.-1.))*.36*smoothstep(.3,2.2,r)*smoothstep(9.,3.,r);' +
    'return h+(fbm(p*.75+3.)-.5)*.62*smoothstep(.4,3.,r)+(n2(p*5.)-.5)*.07+(n2(p*13.)-.5)*.026;}' +
    // Rivers of lava in the gullies, and cracks in the plain.
    'float lava(vec2 p,float h){vec2 c=p-vec2(0.,12.);float r=length(c),a=atan(c.x,-c.y);float b=a+.16*(n2(vec2(r*1.3,2.))-.5)+.07*(n2(vec2(r*4.,7.))-.5);float w=.022+.1/(r+.8);float len=3.+5.*G;' +
    'float m=0.;m=max(m,smoothstep(w,w*.2,abs(b+.05)));m=max(m,smoothstep(w,w*.2,abs(b-.62))*.9);m=max(m,smoothstep(w*.8,w*.15,abs(b+.78))*.85);m=max(m,smoothstep(w*.6,.0,abs(b+.36+.05*r))*.8);' +
    'm*=smoothstep(len+1.5,len*.55,r+(n2(vec2(a*20.,1.))-.5)*2.);m*=.62+.75*n2(vec2(a*42.,r*2.3-T*1.1));' +
    'float k=abs(fbm(p*1.1+vec2(2.,5.))-.47);float cr=smoothstep(.034,.0,k)*smoothstep(8.6,4.5,p.y)*smoothstep(.62,.35,h)*(.45+.8*n2(p*2.3+T*.16));return max(m,cr*(.45+.7*G));}' +
    'vec3 glow(float v){return mix(lin(C[3])*1.5*smoothstep(0.,.5,v),lin(C[4])*2.4,smoothstep(.5,1.05,v));}' +
    'float ash(vec3 p){float h=(p.y-4.05)/3.4;if(h<0.)return 0.;vec2 c=p.xz-vec2(A.x*h*h*1.5,12.);float r=length(c),w=.34+1.05*pow(h,.7)+1.5*smoothstep(.55,1.5,h)+.3*A.y;vec3 s=vec3(c.x,p.y*.8-T*(.5+.4*A.y),c.y);' +
    'float n=n3(s*1.25)*.5+n3(s*2.7+1.)*.28+n3(s*5.8+3.)*.15+n3(s*12.)*.07;return smoothstep(.0,.26,(1.-r/w)*.6+(n-.5)*1.5+.03);}' +
    'vec3 look(vec2 q){vec3 o=vec3(P.x*1.1,1.05+P.y*.12,0),d=normalize(vec3(q.x-P.x*.1,q.y+.36,1.85));o.y=max(o.y,ground(o.xz)+.45);vec3 rk=lin(C[0]),as=lin(C[1]),dk=lin(C[2]),lv=lin(C[3]);' +
    'float y=max(d.y,0.);vec3 c=mix(dk*vec3(.2,.24,.36),vec3(.010,.014,.032),smoothstep(0.,.3,y));c+=(dk*.55+lv*.05)*exp(-y*13.);float cl=fbm(vec2(d.x*2.2/(y+.3)+T*.01,3./(y+.25)));c=mix(c,mix(as*.045,dk*.3,exp(-y*6.)),smoothstep(.45,.75,cl)*.75);' +
    'c+=vec3(.8,.85,1.)*step(.9982,h1(floor(q*230.)))*smoothstep(.25,.6,y)*(1.-smoothstep(.4,.6,cl))*.6;float vent=1.+.25*sin(T*9.)*sin(T*5.3)+A.y*2.2;float far=60.;' +
    'float t=.3,pt=.3;bool hit=false;for(int i=0;i<84;i++){vec3 p=o+d*t;float v=p.y-ground(p.xz);if(v<.003*t){hit=true;break;}if(t>24.||p.y>5.3&&d.y>0.)break;pt=t;t+=max(v*.5,.01+.008*t);}' +
    'if(hit){for(int i=0;i<4;i++){float m=(t+pt)*.5;vec3 p=o+d*m;if(p.y<ground(p.xz))t=m;else pt=m;}far=t;vec3 p=o+d*t;float e=.01+.005*t,h=ground(p.xz);vec3 n=normalize(vec3(h-ground(p.xz+vec2(e,0.)),e,h-ground(p.xz+vec2(0.,e))));' +
    'float sp=fbm(p.xz*7.);vec3 b=rk*(.5+1.3*sp);c=b*(dk*1.5*max(dot(n,normalize(vec3(-.8,.35,.3))),0.)+vec3(.2,.23,.42)*(.4+.6*n.y));vec3 vl=vec3(0.,5.3,12.)-p;float vd=length(vl);c+=b*lv*16.*vent*max(dot(n,vl/vd)+.3,0.)/(1.+vd*vd*.4);' +
    'c+=b*F*vec3(.7,.75,1.)*2.5*max(n.y,0.);float l=lava(p.xz,h),l2=lava(p.xz+vec2(.16,.1),h)+lava(p.xz-vec2(.16,-.1),h);c+=b*lv*3.2*l2;float cool=smoothstep(.35,.7,n2(p.xz*9.-vec2(0.,T*.12)));l*=1.-.55*cool;c=mix(c,vec3(.01),smoothstep(.05,.25,l)*.6)+glow(l*1.15)*smoothstep(.06,.3,l);' +
    'c=mix(c,mix(dk*vec3(.16,.17,.24),lv*.09,exp(-p.y*1.1)*G),1.-exp(-t*t*.0042));}' +
    // Glare of the crater.
    'vec3 vp=vec3(0.,4.62,12.)-o;vec2 vq=vec2(dot(vp,vec3(1.,0.,0.)),vp.y)/vp.z*1.85+vec2(P.x*.1,-.36);float gd=length((q-vq)*vec2(1.,1.25));c+=lv*vent*.0075/(gd*gd+.006)*smoothstep(-.12,.05,q.y-vq.y+.05)+lv*vent*.02*exp(-gd*2.2);' +
    // The ash column, lit from below by the vent and from within by lightning.
    'float zc=12.-o.z,b=zc/d.z,st=6./44.,al=1.;vec3 s=vec3(0.);float tt=b-3.+st*h1(gl_FragCoord.xy+fract(T)*61.);if(d.y>.08)for(int i=0;i<44;i++){if(tt>far||al<.02)break;vec3 p=o+d*tt;float v=ash(p);if(v>.01){float k=ash(p+vec3(-.24,.2,-.12));' +
    'float hh=p.y-4.2;vec3 m=as*(.05+.75*exp(-k*2.6))*mix(dk*1.7,vec3(.4,.38,.5),smoothstep(0.,3.4,hh));m+=lv*vent*1.1*exp(-hh*.95)*(.25+.75*exp(-ash(p-vec3(0.,.3,0.))*1.6));vec3 lp=p-vec3(A.w,6.1+.6*sin(A.w*9.),11.6);m+=F*vec3(.65,.6,1.)*3./(.25+dot(lp,lp)*2.);float ab=1.-exp(-v*st*11.);s+=m*ab*al;al*=1.-ab;}tt+=st;}c=c*al+s;' +
    // Fine ash in the air.
    'return c+lv*.012*vent*exp(-abs(q.y-vq.y)*1.5);}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [0, 0.2, 9, 0]; S.arcs = []; S.next = 2; },
  // Where the crater is on the screen, in the shader's coordinates.
  vent: function (S) { return [-S.look[0] * 1.1 / 12 * 1.85 + S.look[0] * 0.1, (4.55 - 1.05 - S.look[1] * 0.12) / 12 * 1.85 - 0.36]; },
  think: function (S, dt) {
    var a = S.own, v = VIZ.vent(S), n;
    a[0] += (S.look[0] * 0.9 + 0.35 - a[0]) * dt * 0.5; a[1] += (0.1 + S.rage * 0.35 - a[1]) * dt * 0.7;
    for (n = (S.preview ? 8 : 34) * (0.3 + a[1]) * dt; n > 0; n--) if (Math.random() < n) VIZ.bomb(S, v, 0.75 + a[1] * 0.4);
    S.bits = S.bits.filter(function (b) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= dt * 0.62; return b.t < b.life && b.y > v[1] - b.drop; });
    S.arcs = S.arcs.filter(function (q) { return (q.t += dt) < 0.32; });
    if ((S.next -= dt * (0.4 + S.rage)) < 0 && !S.calm) { S.next = rand(1.6, 4.5); VIZ.spark(S, v); }
  },
  bomb: function (S, v, k) { S.bits.push({ x: v[0] + rand(-0.03, 0.03), y: v[1], vx: rand(-0.24, 0.24) * k, vy: rand(0.25, 0.78) * k, t: 0, life: rand(1.2, 3), s: rand(0.5, 1.8), drop: rand(0.05, 0.4) }); },
  spark: function (S, v) {
    var x = v[0] + rand(-0.1, 0.18), y = v[1] + rand(0.22, 0.5), a = toScreen(S, x, y), b = toScreen(S, x + rand(-0.2, 0.2), y + rand(-0.24, -0.08));
    S.own[3] = (x - v[0]) * 6.5; S.flash = Math.max(S.flash, 0.75); S.arcs.push({ t: 0, list: [boltPath(a[0], a[1], b[0], b[1], 0.3)] });
    if (S.snd && !S.preview) S.snd.noise({ cut: 1800, cutTo: 90, attack: 0.004, decay: 1.4, gain: 0.3, wait: 0.25, pan: rand(-0.4, 0.4), hall: 0.9 });
  },
  strike: function (S) { var v = VIZ.vent(S), n = S.preview ? 25 : 130; S.own[1] = 1.25; S.shake = 1; while (n--) VIZ.bomb(S, v, rand(0.9, 1.7)); VIZ.spark(S, v); },
  over: function (S, g) {
    var U = S.unit; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    S.bits.forEach(function (b) {
      var q = toScreen(S, b.x, b.y), r = toScreen(S, b.x - b.vx * 0.03, b.y - b.vy * 0.03), k = clamp(1 - b.t / b.life, 0, 1);
      g.strokeStyle = S.col(0.75 + 0.25 * k * k, 0.25 + 0.75 * k); g.lineWidth = b.s * U / 460 * (0.5 + k * 0.6); g.beginPath(); g.moveTo(r[0], r[1]); g.lineTo(q[0], q[1] + 0.1); g.stroke();
    });
    S.arcs.forEach(function (a) { a.list.forEach(function (l) { lightning(g, l, (1 - a.t / 0.32) * 0.9, U / 900); }); });
    g.globalCompositeOperation = 'source-over';
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="volcano"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.volcano = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
