/*! SI Space: Butterfly. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="butterfly" style="height:100vh"></div>
   <script src="si-butterfly.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   Up to five fingers play it. One finger swiping up or down still scrolls the page, unless you set touch-action: none.
   From code: SiViz.butterfly.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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

/* Five fingers: shared by the visualisations with "multi: true".
   S.f is the list of fingers on the picture, whatever they come from: touches, the raised fingers of a hand in front
   of the camera, the mouse (one finger), or, when nobody is here, a wandering ghost hand.
     finger  { slot 0..4, tone 0..1, x, y, vx, vy, on 0..1 (fades in and out), gone, age }
     S.grip  0 for an open hand, 1 for a fist, fingers pinched together, or one finger or the mouse button held still
     S.level 0..5, how much of the music is awake: a finger each, or lively movement of a single one
   Letting go of a grip calls VIZ.burst(S, x, y, power). */
function makeMany(S, raised, burst) {
  var heat = 0, away = 99, wide = 0, before = 0, still = 0, held = 0, full = false, hand = 0;
  S.f = []; S.count = 0; S.grip = 0; S.level = 0; S.cx = S.cy = 0;

  function ghosts() {
    var list = [], n = S.calm ? 2 : [3, 5, 2, 4, 5, 1][Math.floor(S.t / 4) % 6], reach = Math.min(S.W, S.H) * 0.27 * (1 - S.grip * 0.8), turn = Math.sin(S.t * 0.37) * 0.9;
    for (var i = 0; i < n; i++) {
      var a = -2.7 + i * 0.6 + turn, r = reach * (1 + 0.3 * Math.sin(S.t * (0.7 + i * 0.13) + i * 2));
      list.push({ id: 'g' + i, x: S.p.x + Math.cos(a) * r, y: S.p.y + Math.sin(a) * r });
    }
    return list;
  }

  return {
    /* How loud the music still is: it plays on for a moment after the last touch and then fades away. */
    fade: function () { return S.p.auto ? Math.ceil(clamp((12 - away) / 9, 0, 1) * 10) / 10 : 1; },
    step: function (dt, touches, tips, fist) {
      var p = S.p, list, grab = 0, i, speed = Math.min(1, Math.hypot(p.vx, p.vy) / 1200);
      if (p.auto) list = ghosts();
      else if (tips) list = fist || !tips.length ? [{ id: 'fist', x: p.tx, y: p.ty }] : tips;
      else if (touches.length) list = touches.slice(0, 5);
      else list = [{ id: 'mouse', x: p.tx, y: p.ty }];
      hand = tips && !p.auto ? hand + dt : 0;

      S.f.forEach(function (f) { f.gone = !list.some(function (w) { return w.id === f.id; }); });
      list.forEach(function (w) {
        var f = S.f.filter(function (o) { return o.id === w.id; })[0];
        if (!f) {
          for (i = 0; i < 4 && S.f.some(function (o) { return o.slot === i && !o.gone; }); i++);
          f = { id: w.id, slot: i, tone: i / 4, x: w.x, y: w.y, vx: 0, vy: 0, on: 0, age: 0, gone: false };
          S.f.push(f);
          if (hand > 0.6 && w.id !== 'fist') raised(f);        // a finger lifted in front of the camera plays like a tap
        }
        f.tx = w.x; f.ty = w.y;
      });
      var k = 1 - Math.exp(-dt * (p.auto ? 4 : 18)), n = 0, cx = 0, cy = 0;
      S.f = S.f.filter(function (f) {
        var ox = f.x, oy = f.y;
        f.age += dt; f.x += (f.tx - f.x) * k; f.y += (f.ty - f.y) * k;
        f.vx = (f.x - ox) / dt; f.vy = (f.y - oy) / dt;
        f.on += ((f.gone ? 0 : 1) - f.on) * (1 - Math.exp(-dt * (f.gone ? 7 : 10)));
        if (!f.gone) { n++; cx += f.x; cy += f.y; speed = Math.max(speed, Math.min(1, Math.hypot(f.vx, f.vy) / 1200)); }
        return !f.gone || f.on > 0.03;
      });
      if (n) { S.cx = cx / n; S.cy = cy / n; }

      if (p.auto) grab = S.t % 15 > 12 && !S.calm ? 1 : 0;
      else if (tips) grab = fist ? 1 : 0;
      else if (n > 1) {
        // Fingers drawn together, measured against the widest they have been since the last one landed or left.
        for (i = 0, cx = 0; i < S.f.length; i++) if (!S.f[i].gone) cx += Math.hypot(S.f[i].x - S.cx, S.f[i].y - S.cy) / n;
        wide = n !== before ? Math.max(cx, 60) : Math.max(cx, wide);
        grab = clamp((0.72 - cx / wide) / 0.28, 0, 1);
      } else {
        still = !p.down ? 0 : Math.hypot(p.vx, p.vy) < 60 || S.grip > 0.6 ? still + dt : Math.max(0, still - dt * 3);
        grab = clamp((still - 0.3) / 0.6, 0, 1);
      }
      before = n;
      S.grip += (grab - S.grip) * (1 - Math.exp(-dt * (grab > S.grip ? 5 : 12)));
      if (grab > 0.6 && S.grip > 0.5) { full = true; held += dt; }
      if (full && grab < 0.25) { burst(S.cx, S.cy, Math.min(1.6, 0.7 + held * 0.3)); full = false; held = 0; }

      S.count = p.auto ? 0 : n;
      away = p.auto ? away + dt : 0;
      heat = clamp(heat + dt * (p.auto ? -0.2 : speed > 0.08 ? 0.22 : -0.05), 0, 1);
      var level = p.auto ? 1 : Math.max(S.count, 1 + heat * 4);
      S.level += (level - S.level) * (1 - Math.exp(-dt * (level > S.level ? 4 : 0.8)));
    }
  };
}
/* Butterfly: the butterfly effect, drawn by a strange attractor. Two mirrored wings of dust, tens of thousands of points a frame.
   Four numbers decide the whole shape, and the fingers hold those numbers: the smallest move grows a different creature. */
var VIZ = {
  multi: true,
  colors: ['#2433FF', '#00C8D7', '#FFB454', '#FF4F9A', '#FFF1DC'],
  bg: '#05061A',
  flat: true,
  glow: 0.4,

  // Drifting ambient, 66 beats a minute: slow lydian chords. Each finger wakes a layer: bass, glass bells, an arpeggio, a heartbeat.
  chords: [[146.8, 220, 277.2, 329.6], [123.5, 185, 246.9, 329.6], [98, 196, 246.9, 370], [110, 164.8, 220, 277.2]],
  sound: {
    bpm: 66,
    drone: { notes: [73.4, 110, 146.8], cut: 240, open: 6, gain: 0.2, wind: 0.02 },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 5) % 4], s = n % 32, L = S.level, high = 1 - S.cy / S.H;
      if (s === 0) A.chord(c, { cut: 420 + high * 1400, cutTo: 300, attack: 2.2, decay: 6.5, gain: 0.05, wait: w, hall: 1, dry: 0.5, fat: 8 });
      if (L > 1.6 && (s === 0 || s === 20)) A.tone(c[0] / 2, { attack: 0.08, decay: 3.2, gain: 0.34, wait: w, hall: 0.3 });
      if (L > 2.4 && [3, 9, 14, 21, 27].indexOf(s) >= 0) A.tone(c[(n * 5) % 4] * 4, { fm: 1.4, ratio: 3.01, attack: 0.004, decay: 2.6, gain: 0.07, wait: w, pan: Math.sin(n) * 0.8, hall: 1, echo: 0.6 });
      if (L > 3.3 && s % 2 === 0) A.tone(c[(s / 2) % 4] * (s % 8 ? 2 : 4), { type: 'triangle', cut: 900 + high * 3000, attack: 0.01, decay: 0.32, gain: 0.07, wait: w, pan: Math.cos(n * 0.7) * 0.6, hall: 0.5, echo: 0.5 });
      if (L > 4.2 && (s % 16 === 0 || s % 16 === 3)) A.kick(w, s % 16 ? 0.28 : 0.42, 95);
    },
    tap: function (A, S, pan) {
      // Wings: a few quick soft beats of air, then one bell whose note belongs to the finger.
      for (var i = 0; i < 6; i++) A.noise({ filter: 'bandpass', cut: 500 + i * 160, q: 1.2, attack: 0.02, decay: 0.07, gain: 0.3 - i * 0.035, wait: i * 0.075, pan: pan, hall: 0.4 });
      A.tone([587.3, 740, 880, 1108.7, 1318.5][S.slot], { fm: 0.9, ratio: 2.76, attack: 0.004, decay: 3, gain: 0.13, pan: pan, hall: 1, echo: 0.6 });
    },
    burst: function (A, S, k) {
      for (var i = 0; i < 14; i++) A.tone(VIZ.chords[0][i % 4] * (1 << (i / 4 | 0)), { fm: 0.8, ratio: 3.5, attack: 0.005, decay: 2.4, gain: 0.06 * k, wait: i * 0.045, pan: rand(-0.9, 0.9), hall: 1, echo: 0.5 });
      A.noise({ cut: 6000, cutTo: 200, attack: 0.02, decay: 2.2, gain: 0.35 * k, hall: 1 });
    },
    live: function (A, S) {
      A.shape(0.15 + S.energy * 0.5 + S.grip * 0.5, 1 + S.grip * 0.12);
      if (S.every(130)) A.tone(1174.7 * [1, 1.122, 1.26, 1.5, 1.682][(S.path2 = (S.path2 || 0) + 1) * 3 % 5], { attack: 0.003, decay: 0.7, gain: 0.03, pan: S.pan(S.p.x), hall: 1, echo: 0.4 });
    }
  },

  // Starting points picked so that nothing within a hand's reach of them collapses into a thin loop.
  kinds: [[-1.77, -1.9, -1.37, 1.26], [1.62, -2.01, 1.6, -1.54], [2.02, -2.12, -1.48, 1.26], [1.83, 1.85, 1.47, 1.46], [-1.97, -1.79, -0.96, 1.59], [-2.11, 1.89, 1.43, -1.28], [2.19, 2.03, -1.21, -1.54], [-1.7, 2.03, 1.39, 1.48]],
  paint: function (S) { S.dye = new Float32Array(64 * 3); for (var i = 0; i < 64; i++) { var c = S.rgb(i / 63); for (var k = 0; k < 3; k++) S.dye[i * 3 + k] = c[k] / 255; } },
  init: function (S) {
    VIZ.paint(S);
    var k = Math.min(1, Math.sqrt((S.preview ? 52e3 : 250e3) / (S.W * S.H)));
    S.bw = Math.max(8, S.W * k | 0); S.bh = Math.max(8, S.H * k | 0); S.k = k;
    S.sum = new Float32Array(S.bw * S.bh * 3); S.film = document.createElement('canvas'); S.film.width = S.bw; S.film.height = S.bh; S.fx = S.film.getContext('2d'); S.img = S.fx.createImageData(S.bw, S.bh);
    S.kind = VIZ.kinds[Math.random() * 8 | 0]; S.lean = [0, 0, 0, 0]; S.now = []; S.u = 0.1; S.v = 0.1; S.beatUp = 0; S.dust = 0; S.mx = S.W / 2; S.my = S.H / 2; S.rings = [];
  },
  tap: function (S, x, y) {
    S.kind = VIZ.kinds[Math.random() * 8 | 0]; S.beatUp = 1; S.dust = Math.max(S.dust, 0.22);
    S.rings.push({ x: x, y: y, age: 0 }); if (S.rings.length > 6) S.rings.shift();
  },
  burst: function (S, x, y, k) { S.kind = VIZ.kinds[Math.random() * 8 | 0]; S.dust = 1.1 * k; S.beatUp = 1.4; },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, w = S.bw, h = S.bh, sum = S.sum, t = S.t, calm = S.calm ? 0.3 : 1, i, j, f, goal = [0, 0, 0, 0];
    // Every finger leans on two of the four numbers.
    S.f.forEach(function (f) { goal[f.slot % 4] += (f.x / W - 0.5) * 1.1 * f.on; goal[(f.slot + 1) % 4] += (f.y / H - 0.5) * 1.1 * f.on; });
    for (i = 0; i < 4; i++) { S.lean[i] += (clamp(goal[i], -0.45, 0.45) - S.lean[i]) * (1 - Math.exp(-dt * 2.2)); S.now[i] = S.kind[i] + S.lean[i] + Math.sin(t * (0.23 + i * 0.07) + i) * 0.09; }
    // A slow device gets fewer points, exposed for longer.
    S.thin = clamp((S.thin || 1) + (dt > 0.021 ? -dt * 0.25 : dt * 0.04), 0.35, 1);
    S.dust *= Math.exp(-dt * 2.4); S.beatUp *= Math.exp(-dt * 1.7);
    var q = 1 - Math.exp(-dt * 1.6); S.mx += (mix(W / 2, S.cx, 0.45) - S.mx) * q; S.my += (mix(H * 0.5, S.cy, 0.35) - S.my) * q;

    var fade = Math.pow(0.02, dt * 1.25); for (i = 0; i < sum.length; i++) sum[i] *= fade;
    var a = S.now[0], b = S.now[1], c = S.now[2], d = S.now[3], R = 1 + Math.abs(c), D = 1 + Math.abs(d), x = S.u, y = S.v, n = (S.preview ? 7000 : 42000) * S.thin * clamp(dt * 60, 0.5, 1.6) | 0;
    var flap = 0.72 + 0.28 * Math.cos(t * 1.7 * calm) - 0.5 * S.beatUp * Math.abs(Math.sin(t * 13 * calm)), size = Math.min(w * 0.47, h * 0.62) * (1 - S.grip * 0.6), sx = size / R * flap, sy = Math.min(h * 0.33, size) / D * (1 - S.grip * 0.3), mx = S.mx * S.k, my = S.my * S.k, dust = S.dust * size * 0.5;
    var list = S.f.map(function (f) { return [f.x * S.k, f.y * S.k, f.on * 0.85, f.slot % 2 ? 1 : -1]; }), r2 = Math.pow(Math.min(w, h) * 0.16, 2), dye = S.dye;
    for (i = 0; i < n; i++) {
      var nx = Math.sin(a * y) + c * Math.cos(a * x), ny = Math.sin(b * x) + d * Math.cos(b * y), tone = Math.min(63, (Math.abs(nx - x) + Math.abs(ny - y)) * 13 | 0) * 3;
      x = nx; y = ny;
      var side = i & 1 ? 1 : -1, wing = (x + R) * 0.5 * sx, px = mx + side * (wing + 1.5), py = my + y * sy + size * 0.13 - wing * 0.34 + S.grip * wing * 0.3;
      if (dust > 0.5) { px += (Math.random() + Math.random() - 1) * dust * 2; py += (Math.random() + Math.random() - 1) * dust * 2; }
      // Near a finger the dust is drawn in and wound around it.
      for (j = 0; j < list.length; j++) { f = list[j]; var ex = f[0] - px, ey = f[1] - py, m = f[2] * r2 / (r2 + ex * ex + ey * ey); m *= m; px += (ex * 0.7 - ey * f[3]) * m; py += (ey * 0.7 + ex * f[3]) * m; }
      px |= 0; py |= 0;
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      var o = (py * w + px) * 3; sum[o] += dye[tone]; sum[o + 1] += dye[tone + 1]; sum[o + 2] += dye[tone + 2];
    }
    S.u = x; S.v = y; if (!(Math.abs(x) < 9)) { S.u = S.v = 0.1; }
    var out = S.img.data, half = (S.preview ? 2.6 : 4.2) * S.thin * (1 + S.grip * 2.5 + Math.min(1, S.dust) * 3);
    for (i = 0, j = 0; j < out.length; i += 3, j += 4) {
      var cr = sum[i], cg = sum[i + 1], cb = sum[i + 2], top = cr > cg ? cr : cg; if (cb > top) top = cb;
      if (top < 0.02) { out[j + 3] = 0; continue; }
      var e = top / (top + half), white = e * e * e * 0.55, z = 255 * (1 - white) / top; out[j] = cr * z + 255 * white; out[j + 1] = cg * z + 255 * white; out[j + 2] = cb * z + 255 * white; out[j + 3] = e * 330;
    }
    S.fx.putImageData(S.img, 0, 0);
    g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(S.film, 0, 0, W, H);

    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    // Feelers, and a thread of light from the body to each finger.
    var body = Math.min(W, H) * 0.16 * (1 - S.grip * 0.6);
    for (i = -1; i < 2; i += 2) { g.strokeStyle = S.col(1, 0.6); g.lineWidth = 1.5; g.beginPath(); g.moveTo(S.mx, S.my - body * 0.5); g.bezierCurveTo(S.mx + i * body * 0.1, S.my - body * 1.3, S.mx + i * body * 0.5, S.my - body * 1.5, S.mx + i * body * (0.75 + 0.08 * Math.sin(t * 3 + i)), S.my - body * 1.75); g.stroke(); }
    S.f.forEach(function (f) {
      var bend = Math.sin(t * 2 + f.slot * 2) * 40;
      g.strokeStyle = S.col(f.tone, 0.3 * f.on); g.lineWidth = 1.2; g.beginPath(); g.moveTo(S.mx, S.my); g.quadraticCurveTo((S.mx + f.x) / 2 + bend, (S.my + f.y) / 2 - bend, f.x, f.y); g.stroke();
      g.fillStyle = S.col(f.tone, f.on, 0.5); g.beginPath(); g.arc(f.x, f.y, 3 + 2 * S.pulse, 0, TAU); g.fill();
    });
    S.rings = S.rings.filter(function (r) { r.age += dt; if (r.age > 1.4) return false; g.strokeStyle = S.col(0.6, 0.6 * (1 - r.age / 1.4)); g.lineWidth = 1.5; g.beginPath(); g.arc(r.x, r.y, smooth(r.age / 1.4) * Math.min(W, H) * 0.35, 0, TAU); g.stroke(); return true; });
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="butterfly"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.butterfly = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
