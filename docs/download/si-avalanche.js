/*! SI Space: Avalanche. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="avalanche" style="height:100vh"></div>
   <script src="si-avalanche.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   With sound on it speaks after a tap: Polish on pages with lang="pl", English on all others.
   From code: SiViz.avalanche.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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

var VOICE = {"pl":{"at":[[0.1,2.56,"Cisza. A potem pęka cały stok."],[2.96,2.19,"Śnieg pędzi szybciej niż pociąg."],[5.45,2.1,"Za chwilę wszystko będzie białe."]],"data":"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qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAAAAAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NCxKMAAAAAAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEowAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80DEpAAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQsSjAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NCxKMAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqroKyWw0CoiZkMjHMaPCzfjc0v89zwvyAVCn8/FQwVEI/6GMinnjySiAECEgbf88/nnzxJGwuFiIQVwtkf/9756N8blwpxcIQD/80LEowAAA0gAAAAAvEEOFyALwAgJn//6u/RvycRA0KCIIyclFsfg3k5OSGGf//////kmSZ2jBiSCkELlItOCAbg1OhkGOwM9AT74pTnrPvXO3/Xx09uXKtMQHiZL7t6UMFB2V061+FD/80DEpAAAA0gBQAAA2ZtVVEwZrJOICoiG6E0JUtxC9dWPoaO/xXVyw2sgcVqm/pMNGlsxsWx/KxxnZqyzi1DVkxIwfp1zYrw9q+9ZcSoTExgyNt+iKLImVz7W1/ZshMneR1x5W+/SlP/zQsT/HCvSfAGHUAEygj5jfp0PtHw86N/lCoH/yYoLqtJhIJAPA692pD4h9phBJBDIrOey0WQDx4sC4aAgEqAiefKmQuRnj5MwZE5AoXC5EFjTMna5Jpj9jDD0oWQ81LMKC4jn/5l7d//zQMTqKEsKnAGPYABXn2Y9F//Uv8qmargtTUoA/9auLIDpK6h7Vxe0Kp49rCXUuP7v0uPNDiWzmKJNIDbcgQU5QihjG5jPNlWqGd91Yqkehkcpet+uu1Pc12Q2MOHCZhALN2Yo8K7P//NCxKMUcfroy484ACOhgAiXsBubiEGofCHQSNneaAGBJqcSILLNFSJpV1+l0MPcaf03KNWpQCTZG8zqjbV2elDFUxcrH+VqeiPbV2oGe8RLkoWlG91/2Ivsq9BIgPUfHkJUAIZMLxVe//NAxK0Ueer6F9gQAkiJsZS6jTQZgsXSWnlZTJi+aRSatGSNzkFQVA0vRDKeLf9rIVsM//XlUZwlukiZRqeUxic8/q5O3wjDIfNjs27tU3vojFsQIIXCnLeXUDh+qA0rU4UzfrnKTnL/80LEthN5ysX2WkSUDcU8gjSTbRtiuYXRPtP42ggYHvYTscqGC9VyNqEAIKlHlCxRy4rDCcJgajxYP6KIF5gtVbVNms/GLBM0UwoSDckXe0kabJ1IlFjE0pYMinYqH1fISkqMfEJf1UT/80DExCBK/qVGSNPk9VF8eMMGRClHokAgfDgcFTFXMnodlNwLctPj2w8ple+aBAbIHgqhDIMtEiqjksen3kKeZp3I2TCEhUlWI8mQgqQdxcfrBldAgqQOBKRX8iZFGu7zpqp6gyIlY//zQsSdHuNisk5BR+CC1P1Bo+TnNjqht+c2/shTtv/ok7xC3+ySni4+T25ek3+xLpFQDdaxW0u//uIKCtyHiGQm+FvHLmuhPg2ZC6asehjaoKQUuZmfqZn37SpEp9BXIvKX/+25kM0UKP/zQMR9E5nyxu4YR4BN1Qrzr3g6IxVds3/8OEyFEVyE5ne1P17FE9qmogiGJbKxVn4merMHCGjAVUMxteNhdyJJv2AX9XQxSq0XI+4T8ibFCEmmoJH5ecn3szorCqfR0KY3MWVvxiLm//NCxIkSsTLfFgpGKBOCxpkf6hcSFObpQn9m25sf+b+o0VxzgtnR11ImsSgf2kRWU5qQna5y1je4gwhkFo0Ov+cL/PrAjZ96UIze//f/tn2tJoKXEQcEr9alWrsQaNnhahxYEUFV0PqY//NAxJoTeirC5BhFaP0//NIKq5iqdjjcclA9ATCshAoaOYWisZvBAIO89oau6+d9+pSDjB8jSJES137EcWiT6ZaHpCd/hd3eueQBXFhcgQqGqvrRvFLIv7skhEe6qlpUbQu3h6d0WGX/80LEpxPpurJKCkZMSgf9DG5hFvVZuv4czHuPTUtt5j/GNYmFM8ivOMRHThf/5Ex+pe0bkQAD2KTOiUkfzcv7rUy2YLhHorjbvTzpbVUxtkskDPYV6QUAaza7FbKyACAp+Bp48lgaEsL/80DEsxPprtceCwZEGnvwBmQ+YKuKm+XrECpp76JuUCsFMMlSnxqA1RHpX6V7h65fbncDsgv2U9J8ZmZmdzturtOa8nhfN48ej+mE47IIo2OaRduIjzow2qBHtjd81OPvMQJ7z8tbPf/zQsS+FAGuzxdPGADv/Lu197zXe///zQ8VbeO93x/+26RF4G9TfFBOsQn+FQ9FlbxZulWsp54h1oBKAwzquNooWRatX+576mi5gRgjSpdaXDEb4E3C4l01Nh7jvC7EktA3NkylVqMDfv/zQMTKJRJK0l2YeALzh1H/6D/PmrdRioKRvO6MuIsngEO6f/////9NKmwlJdZoqlA/va5hiJq7e9MSw+jjJZADCZhgQJBQpAlAONqY08xqtiE7TGCNuyLzOnKJdUIXVAc4wj/i7G00//NCxJAUWVL6f89oAp4uBFoT8CzL4808+cM5/XPKauqDQsCbjV25H5gqymDhE5RMQ2tAGYCUDv2NyhlCnMB36srTueyL/kK8Ddq0WnhaWb1cJ/7a6ESACItgjHBze/HTx/bfarMw2SkN//NAxJoUERLiVnmEll0aleDYdB8NSRgZjmvyNZUn5mV0qKK/lIXXK32KFbM604NaYUMCFWws3/sxNC8pke5tTG8aci4cFBVEgfrJ/yXjaRtSsrcMuZVb7LECV7LOPLzMWLGiLz1tsYP/80LEpCI6pqUGywr8hh1rwPalBCBCEcIi+eTwI+SrDHO4w+l3rWEfz3+dh0IzDMm5muTeG/wqO9/c29/0ohGuUvSAsHxzao0BSdWvHcnuwzNIcmj9VyXXIsLFuhxgkM/HIQoraHN9Nz//80DEdyOqttW20wdu/+ZxCE6R3SorA4qIAWi2GCGEc4B//91awCa0OYfhX/MgEIoZzPdRVNYb8nhhCfxzFSDeHW4lmKLW78EFn5fuvnKDAIfyxrC+yCWa/O60e3z7V+LXv+oXMvijU//zQsRDH6tOxYbKxW79bnjRWo8gwYaxrRGN7ZNqk7uW5O/fjp67UJ83vop/w1+x/v/tMruis/dWVk17qDOKBKRLz///f/kCJKXFJqS5hSTphFARZL1nBXQuLmJaHsClIIpLUwLlYprauf/zQMQgGYGmzYaLxtJML+mcPlwWFL08FsN1zr4SKPJ1r+tcfqqn/snrQFpqAgK0sCFL6qsvVWwoBAQkcNFdrDKHiJP0SzfYpBougGhoUSj//h2RwF+S6nJR9270LUKU786tcOpy56Iw//NCxBUUQTbRlnsGUkpF/nlq3pSAnX+ARl7N/mAiW+Mbcj2ryhc/1CkyHbuIntBWIgdvksWPO4j258ng+7JxzEZghl9/3ENNiKnrrbrLJJbh9Q7sFbxh4arGWFp5ZuRInSSm5FCdKIpd//NAxCAUMrLuXjDEegn6MSdzuRXRPydLfefP/b//U//t7/ntHLPRjOh6XOjedziChwe8WEAITam05xCyDKkN+P/5R/kbj9an2M1iE0GsLtTkuTzRzjP3UMScXRBgUMGOgFDc0dJ12Ln/80LEKhPh3sTICkcQ73S7hB85AgjJ3hPCRPrnYUggThbPmTk4y0uZcDiETP1gN7hxaZX/+f4lyLGKlkm9fTYrhsPPScRPDvYFI1APQ7DDSXIvqIJlapSTqsYdhhYZbHgkGeihEDnhPXL/80DENhMiatAAAscRLhfevpUI9qxIkccNVmZKZf0UWnU38qUN3supuEhBAJojJlufZ0YXqrxpbtb0LTTuUfdnV/LONxBoGWF//9LnV4ag12VnOXIPzweM8VUBRBBxaaplIjqulHXl1v/zQsREFCl+6x4BhhzXFFvBDqlxr1s//7h6DN7Zmqg3EB1NhAQzAvVzKObZH2QGEEjhyx9rnDf/uSuEMer//7Z+3btxjqkYJ28z5oa6HUEkaIkYeOTIKnu04xii5qLsGNCUu57skBnCUf/zQMRPFAmy5xgKRkhk1QmFh5iqadgjB5mIIFUDbD2TaTlA5xCUWWhm26KZ6mOZzyTMazUTnLFkMrt9lQlJ/mdKkOhn//sY0rUcpVaarMnfN//l/N/2/r5WdDlswVoKv+lt9aibbgH6//NCxFkT6s7nHGmEWebiANAjGQo8ACDOchxB4/smQeRtbzJ7os+5t5xIZwjAmaa/1iErIfw5i7b/VQ6fYP/9jqBs/92o46kCSYgannv/qS1XopyAZCwVABomTW3hagbAAiL1PbCY01Hx//NAxGUTcVb6XtvEWvZx83fzknywlOLUGnAMAnaC3S8ZOolQbP8pZ+oAazwAxRhNa8vLyC3qGwQJqOHBO+DjWT/lmkJcIDQfB8L1Dd332skbTdH+NQWFtiSAXEmtcTxJrqhMUs2tM0X/80LEchUYfspWC8wEz9SsDI81eqd6q23bSyOaYql/X9PWR9vMp5WkN0ROgItCiKeUPsaSbQJylKWNlbUiobQrQRJx2/Fp+X7yUsr3v3Lyq9kplZETbkbQlFtJhLNJAxgff/bfbWNaAwX/80DEeRv7avJeQJM6AQoDDDqAqAqs1Um+NGY7hQFWFVV8vCkxk1U2P44imtUtvqlVUEKW5bizppa4we0SncX/7pX/K05Zyyo0FX//1Q5dXd4f+wgQOQDGtktDKtsfnJzyBi44uCAAAP/zQsRkEjlC3lwAhgYB5AaDoWSFQYcgmtAuFnLQ2aJrarc/g4ck+XeAROs+Yh9W1TliQBiRofBe2IA8c//chQnJJJJJIoTMzmMxPkEShYE4zXks/WLlkFIS4TEqM/oXz5AEceCyFYkKT//zQMR3EyCmnnwARhzQy0DQTwPoRPk4WMtEg5QS4oQy2YHhfMh0loGifFQwHcSGi+dKRLKjNVw7jwlnU6cng71CcYbEoT7ORQlaFnIHp8yURBqWeDR9jkVq37Hg9oyV46pGLJQZVWmh//NCxIUjuiq6WmPNowBynY+n4Zf/Yax6zNplVsjTGAwkJOSOSJTLBTd5y2cWbAUSioTLQJFHEziRJGqeTAoSEuRARUBQ6SDoKlRFLDgoFTpUq7ZjwEwYeUwRHg0BTX8NUdSqEERgdkq6//NAxFIUYL6uejJMpAGnG7o2twhqd/pZK5u+HNzY6Bh3zMfJE9zkNx1J3CoFTAjP8kTCBT9oWSQ3BqE6oBCaRHtMOMGhO9y3E1n9bREECSY70Uv7IaYkGnnHHxql3toEi1SC7/fTgID/80LEWxRhPnm9QxgA3IcQxIpJLJoxAnFQMywP4/VSDlMXGK3EtBADY3YGwADEDgFCANjQCkoDND7VCAYhOLjHAHYLA7CHdbk5lxh0HTRZZQ0kak3lxBjMvNUVDU6pCq1NE3N0GnyYJwn/80DEZSSjCpmVjKAB/SSNi6Ux8kotbK1fdaRQJw0TTTNELKG0RYnTU7RXSrX////t9FBSt5mTpqk1ugF8FxUhyggjYhV98Xs2c5pM4ymahc6acJthqHiXllMbwO4AI4EmFvDaEAC2if/zQMQtHyI2pCuZaABAigF4lhfNCOpZcKRqxII6CmuzoZqYKZPVZ6CrsjQrNEzck0FoqWxscR06lpJGRLyXOGhuXDw8DMzNXt/PVOlr+SB40YPB8Tn/KEOp9od5OvbDqUbVkXRDQ8mb//NCxAsWui7QAZhoAHJYSDoM6Jz3S+EwFQLxODePDvBYoAoQfglx4BVi8LUoCfkFJGtZ9SDP/6/7VrQM1bz7ei7mCFPSRWVMgfUiRR7LKK91D1MStda7f0KO39E7pQKkZRV4H9bKcCsC//NAxAwWMqrNH88QAsDW+GMboYJCYtYNt4Zrb758+ASgIkylKUMKMYWMKDCisiG+pSq30yt8xuhSlZity5jGUvSYyhQxv+pW///zOrf7dL/xRRcOc2KtUtmhSGbd/9k24H5Z5TgLaJL/80LEDhXpUsG+wYZOXWssjQCScpLmhLJbcDihUMsM1nGp4iMZmZFVHNcOUUjStSY75+XfUSdQxT4alQ0IpY9rGKFXXoNbNXW00AmspEUBkzBg2fa2sNoJlNzXSSTAZXFMDpIcr9CA02f/80DEEhPBtsG+C9AGohBh9PaaGJdDR/OXdpoGTlPk0PyBt08KmktV1d8JTxPf/kKexmKVln/83zaPZC+mx5AQSdVybpBf/y/n7hiv//wKjyx+A9GM4ubG5pAB0JKGGxD4ByC1/NCQaP/zQsQeG6m6xPSD2DC+zixZ3uQk9IYA4EACw/ODBlXhLEuOtuyZmja/9m7D/zNGKUoxRz1kpwFhWImsXOy3M31e/Sc7+v8ET+wRLyQYBJYPvPveCA95xR0EHFGmf13/yuU4gbVjvVe7Bv/zQMQLFZHSwADL1rAW3sNS+GZg4RVVi+RpMn9qndE/zzRpq16BWmTNZ6e5+UjkiLfyUM/QZ/Jh/yNzKiDcAwl1LkYj4RP3xlUX9Du+EkCXPwrb5OoxQbqVyI6m1gJIvSD9AXjV8T0l//NCxA8UQerZjIPUeiTPbxZD8Kx8uRTkPjW+W5A//A5oGM+hj7x9L41XRqThxuRt5vyf4mMs0JQbqY6ir6jxujeM1tlPUk9i+ewyhT876cyIXD5UAfOPgPoIw/p+iU1enqME7T9YG2xX//NAxBoUMabhrnnFLm/8yFpH+W0uYzFY8cSeAw/QcBa3KG9R9vKP44/j5iJGgLlWqD9Tt1N7DYI7M7Wepf1iQOqY+G1pKiu3AAYALs5dAawqn6khAYrjgV/hj+Su62YRLb+6lGs7vTD/80LEJBQJouI+g8p+dN8/KSB/yRazlU021vJ/QK58qoFBA8TMYruYCenxLfN6t6+gm6X0bN1f0fUqyMbQKloriJ9AbQRNs/sqERIeF9GnBN8UFE9/IkfmMS2+0AwMhdNSYI9WDiLqekb/80DELxPhwtV2eYrOP//ymbUpXZlL+WR5nbILOEVF0QJEVYK/O15X///T/CSKQhwL1RJOgD/fuC7AmxeK/K4WEeqnKoUK8LFZcDgKqocSGX4uzf0mixo5rBRmDNSNqF//5mpYQSBSKP/zQsQ6EzlW4j55RoofDYsEjLRGImrfDC0i2T/1ahLTIAzzVIoAh/Ms44bj8n1T4aJACZq/K1bUchJNLWDeNU9JhVF/I+VG8RUf3R+2JWnkRS5iLiQCaaSpSJ2P+j2Q0z8339zf6kNqDP/zQMRJE8HurlrSxLgrO8CPzhUA5NyFUnQP/ldYA01V5lSStYKqEXqGBJ6kynUVuvCcOVM9mjrX6pUkc6uV0N+hnxAsQkVO7uoi/606s1eYh4LpHtd/v2fjFPYx4uwDAYfz426AehAy//NCxFUSwPq9tsMEduLJY/Vm1vWv///mB0L//+BFMgSg8+AyZDXbnP1UL9XTCBK/OaOULhBAXJ21HI2IQtHcIRQRLkwYOk6TkGLpJk9ChA0qTwhTDeEiRJBAxPzqEMX1TJwUYmu3OSBs//NAxGYbuta4VHhSvEBwTjwx+zYsPgcAfz/NjfAzgaarfxDfLGwTblRRAXgXf3/9OjGKW2ETKi30v+5enzeufVjK2OHbdbYKT1MevNLQ195d86dxunzBWB8NhONyKnjTLU4kn5x4/Hr/80LEUiTjUrjkeFiZtOS4My0VTg5aMjm6nDE5JSs+KxG/0rUCCPJZLRNjZdOWSkqLt11j5s1bcPk66D36PO/ePatXmtfmten5mZneaCpaBGaoeXh/ZHBgN4KtUlKqFuIFlNkYHIrq2tj/80DEGhfJWxseBlIaVzn+dR2IDkN2DFMBMrkSMThw1RACAfQbBBi1WRn3NYu09myKA2CQyyRtw9ro6jcGMnFJAgSQrdMHDRAWacN/T/X////31V27G3FCgZZKg1zyROowIiVGXRYkz//zQsQVFfmu4a4L0BY8zpCjxR3AwPX3Dsy6exPNyWLcFigln5tasOBUHjrqLb4X9Bl07kWtkEwc3e3/NV/bRKHMCQlCZd0Uof///0qHNiIchJTskdPXcCpagSg3SkWBFmSHHCEl8G0LOv/zQMQZEvDe5lZqRjIFWLVCiegICdJvXrN7NfCgkkkIkgrslTpYRFQaJcRHlnZV3wEHW8JPXlYkP5b/C7Dx5S4BduRVfHAOfG33DRLCcqxtj9fHGSQxEJbOwVGtaypst4uFVSrQxDOZ//NCxCgUmfKtt1gQAj5V7MV1mZDOv2KyekgZft6bEZtS3Zm7+3wRgIYE1gkSkhEL6f/XbWhVvRUJW9zYjzfEZo4Jp4zWEU/0m1A2JMEUHW3MKoR5R1/zHQgZjRUMb40FcnZsx5g3JFEC//NAxDEfat6Yy5pQAdOciNR2YLYFAEIBAF9Sp5yIPiRp6GqGoX4gAtAVBBiyW6rUxXehiqgiyIUjQRY9LiwProazv+vf/NJzScwox5C48Q3/////Jw4wPP/aAAAtW2022hZIpGaAAAz/80LEDhfKMuZfjygBFlUt+SUuBkKUl9Dueu4c7bvEBkXOqKPZXQa4uV2FHHKyDzkqIjCeLchlOyh9B5B5hphgOJSiZQ+IDXGFQQHHQllug6Ob0qyxBVT9j3P/qYQg1WCXtZHpKmA/LLX/80DEChUpYu5X2CgCAFq1l684Fs2WUJ8Eyo1MIT2hZ5V33neYkBDGxz40WeQup0fchpGNQhRJWY5WbueXU7qomIDzg+acWhnXWl7TRY+tNjvs//YPDtNKDbdsjcjMYDo0Opv30WtVwf/zQsQQE+EC7lYGDBafky0RH0axDjPr+UraOCDEcMABqL2mltnpbabTJ/z/LbImvDroKCz7ZkcARpV9e6ekbuDwlAaKVlkOZ//4hOlKLNCdRKDYB8A+BIj4FxMaqs/ZbDsoTQKE9+AGgf/zQMQcFAlS0lReBm07UibZ9QgQ1cOK6HDNgAOJh0ShLcMJU3DGyRfshBATRAG0KwoU+Lhdr6pWdKtV/O2RwaL11fmDYoH+20atOuzirpJqjPwXuBRnMuLERBeHvkTNKMB0Ne3T8CB///NCxCYUIS7QznpLBlwTalwHBWsLa9jauaQe1h45IJLOlxVwPJXDxMqgTIFlcwsRi9qbP//YKoU/oYZWd4HH2C6c4fZT3oVKAvo9y1Zek2m3KB7XrhBWoUBSUyx0+WcMzTCWpepQk9X0//NAxDETATbdloPOPn75hy1Fy5GFmfp4ZQWs5VP/Lf/oDIQGLbMaaOuQC1aXAf0PkLa2hoitXcwd41cNZnjP/N1N/J3bvUQH+XBs9oyOs/SES10ms9joYMKNC0o/fBO9RRkcYsp9f6//80LEQBQJotGWekTqvg1sBMX9bn19f//eIhMHdSqpgBmipLgNENTBan4bkF+ZnQ4sSRioFkhf0BY2+pOc98PrW0xddBLo+JPo7RJ9unR9DZeIto/6Pl5tQMFoIiIDARtEBPGjD3///eX/80DESxNJosmeiwqqv/RVA+NGbYD8qEhVRJ5RoOFb74w+YTrNnxfk4yWuQTil8412bAAbmdZyHpNYZOnilBj1OiROj5S3J1/yvoZJjs7Ga3T9WzuNoaUob89Wmj//t1pJ+akAFAZYPv/zQsRYE+m2nF7LBOAfpZgsMNOs+XOi2l0B5FmUNHgTHBpDbVqqR4ZJGI81BkmCh93UzwgHWo852oT/696O9NG/1vZ6mRHFy73SfhZlK6//7uyEkAAy7KW0zkP0VtdivuMkgDTrQJAC6//zQMRkE0GWqFYWSh72QR/yVOaPSp9Zof4iRYGsAnKeQ7Dg3ggbj7LGEP2ztE9sb9BsMxwIRIcW1f50f7ln0CBRghRqOh6D+5IQQP9VkqnVnadzr25UFaEUPjwOcpLHiodVfjpzcXBR//NCxHIToaa2WHmFKapjAEARUQew7ULZzAWLVfUvCDGcKFJBOs+lFW4kLyjR+Nf6v+mr6aD3kbba5kDEXMABXboN8akeQbsV4kg9zuBBhSL4BrMsSGhO7QWjGk9TUI/8yLorncjWXiJd//NAxH8ToaKgMMvKzLYmbAOcjglhnfGedhAWsR8z/4Vb+3qTyR654YPhKmvTgUFqUAVkawlsPeCDRPYW6sMgIPZ48FlgexKcnlrnypjnldJiM7eHKPbOv8Y/b5WPK3WDCiXYrzPd9lL/80LEixP5srF+eUdIMi5EV6sYgx8upltyhbV/292pyq+4AVAh6RW0wfqUvlOrFWUsKrICowyDx3ZNUx3ZKV50Fh6MrsekmpwvX/x3DdrQ+RPda09X3FG6VENM3Jx5Yw424a1n//X+TUn/80DElxMxnrVWewTO3Ev+VLb6iyoCB6/wB9LEEwz4lH243NyS2pOyakXIR8DY1B4rklospr/MsPR0utds1x2oOT0NieEmUO53sjMu7HRFGkCxQXCIeHlOPM8pjGn2S/4dcRFEOqqX///zQsSlFEnqtLYT0A6zXpecoiSCQrnpJMvWAQyhilxgCDIJGCBG4MZYRnlXLK6YnyxHMJ6TIvxMQfBpy0R6hk4XnC1iF1+KMgiK+OtQCgKP1DK1atdr7q2pWpZrsyCxmAUGOHpn1vVfM//zQMSvGQIOiVbDClyVriw0RFQgpW/LCRTWm2CJAWC3RaNFR7D0iGYE4A05MCasO3Wka4pjr611COamagtOj6BZXyNdQhchSZbZaaR/iJG4RDpUQqH0riwtB8TKqyqjXIUFDPRvJTb9//NCxKYZcZpoDnsK7LmWq/YYVhwWREENuI9djYFFgNnaBn3DuekeRIy4iyYKqqAquSmtSf+3qjdFOAkFEnQ4WDrTtcCyoxr4NUoCYALHsuWv6NNFdNHP/3XGqbf//SsHSCVEmwMBWVzz//NAxJwU4a5UFGJG7AjJLRfe4q2o8uuw8obMAaSjoofPNeumqfFGBtDnXjDs+1L+k7jiA6ONH1tMLFxzwk802j/9DJA1QMAgolVPX7zMzNf///HmZmZCX/mFV/+KEIQhCXr+Hm/kz8j/80LEow+AzkgSMEZEQmX/kzM2qszbM2pw+H/1dqWuv0ofcMKeVCYwGnh39URfxFVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEwRBAFjTySYQAVVVVVVVVVVVVVVVVVVVVVTy9FUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsTbEZqaEAAwRxhVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSnAJAEAADQAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"},"en":{"at":[[0.1,3.06,"Silence. And then the whole slope breaks."],[3.46,2.4,"The snow is moving faster than a train."],[6.16,3.01,"The mountain breathes out, and everything turns white."]],"data":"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VVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSlAGgEAACAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAAAAAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxJsAwAQAAOgAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEpAAoBAAACAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAAAAAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAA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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU="}};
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
/* Avalanche: a snow slope breaks away under a blue winter sky and rolls down as a cloud of powder.
   The hand is the wind and steers the cloud, a tap breaks the slope at that spot. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.1,
  // Deep sky, sky at the horizon, shadow on snow, rock, sunlight.
  colors: ['#0F3F86', '#9CC6E6', '#7FA3D0', '#4A4340', '#FFF1D6'],
  bg: '#9cc6e6',

  music: { bpm: 70, root: 43.7, chords: [[0, 7, 12, 16], [2, 9, 12, 17], [-3, 4, 9, 12], [-5, 2, 7, 14]], lead: 'sine' },
  sound: {
    drone: { notes: [43.7, 65.4, 87.3], cut: 150, open: 8, gain: 0.17, wind: 2.8, q: 0.7 },
    tap: function (A, S, pan) {
      // The slab lets go with a dull crack, and only then comes the roar.
      A.noise({ filter: 'bandpass', cut: 900, q: 1.2, attack: 0.001, decay: 0.16, gain: 1, pan: pan, hall: 0.9 }); A.tone(180, { to: 44, attack: 0.001, decay: 0.3, gain: 0.6, pan: pan, hall: 0.8 });
      boom(A, pan, 0.8, 50); A.noise({ cut: 180, cutTo: 1300, attack: 1.6, decay: 4, gain: 0.8, wait: 0.2, hall: 0.6 });
    },
    live: natureLive
  },
  live: function (A, S, dt) {
    if ((S.howl = (S.howl || 0) - dt) <= 0) { S.howl = rand(1, 2.6); A.noise({ filter: 'bandpass', cut: rand(420, 900), cutTo: rand(300, 1200), q: 5, attack: 0.7, decay: 1.4, gain: 0.22, pan: rand(-0.8, 0.8), hall: 0.8 }); }
    var run = S.own[0] < 11.5 ? 1 - S.own[0] / 12 : 0;
    if (run > 0 && (S.roar = (S.roar || 0) - dt) <= 0) { S.roar = 0.4; A.noise({ cut: 160 + run * 900, attack: 0.3, decay: 0.7, gain: 0.25 + run * 0.6, pan: rand(-0.4, 0.4), hall: 0.4 }); }
    if (Math.random() < dt * 0.7) A.tone(rand(1900, 3400), { fm: 0.6, ratio: 2.7, attack: 0.002, decay: 0.6, gain: 0.018, pan: rand(-0.9, 0.9), hall: 1 });
  },

  // A: how far away the front is, where it runs, how thick it has grown, how white the air around the camera is.
  look: 'float hill(vec2 p){float z=p.y,rise=pow(max(z-1.6,0.),1.2)*.3;float e=abs(n2(p*.33+vec2(4.,1.))*2.-1.),g=abs(n2(p*.8+7.)*2.-1.),l=abs(n2(p*1.9+3.)*2.-1.);float a=smoothstep(2.5,9.,z);' +
    'float h=rise+(1.-e)*(1.-e)*2.3*a+(1.-g)*.5*(.2+a)+(1.-l)*.15*(.1+a);h-=exp(-pow((p.x-.15*sin(z*.6))/(.9+z*.1),2.))*.8*a;return h+(n2(p*.7)-.5)*.35*(1.-a);}' +
    'float fine(vec2 p){return hill(p)+(fbm(p*3.7)-.5)*.13*smoothstep(2.,8.,p.y)+(n2(p*vec2(9.,4.))-.5)*.016;}' +
    'float powder(vec3 p,float g){float z=p.z-A.x,w=.6+A.z*.85,x=p.x-A.y-.15*sin(p.z*.6);if(z<-.9)return 0.;float th=A.z*(1.7*smoothstep(-.8,.45,z)*exp(-max(z,0.)*.2)+.05);' +
    'float side=smoothstep(w*1.75,w*.35,abs(x));vec3 s=vec3(p.x*.95,p.y*1.05-T*.4,p.z*.95+T*.8);float n=abs(n3(s*1.5)*2.-1.)*.85+abs(n3(s*3.4+4.)*2.-1.)*.45+abs(n3(s*7.3+2.)*2.-1.)*.22+n3(s*15.)*.08;' +
    'float y=(p.y-g)/max(th*side,.02);y*=1.+.45*y;return smoothstep(0.,.22,n*1.15-y+.08)*step(.02,side*th);}' +
    'vec3 sky(vec3 d,vec3 L){float y=max(d.y,0.);vec3 c=mix(lin(C[1]),lin(C[0]),smoothstep(0.,.62,y));float g=max(dot(d,L),0.);c+=lin(C[4])*(pow(g,6.)*.18+pow(g,220.)*2.5);float cl=fbm(d.xz/(y+.12)*vec2(.7,1.6)+vec2(T*.02,0.));return mix(c,vec3(.95),smoothstep(.52,.8,cl)*.55*smoothstep(.02,.2,y));}' +
    'vec3 look(vec2 q){vec3 L=normalize(vec3(-.62,.62,.12)),o=vec3(P.x*.3,.95+P.y*.1,0),d=normalize(vec3(q.x+P.x*.05,q.y+.42,1.75));vec3 sun=lin(C[4]),sh=lin(C[2]),rk=lin(C[3]);vec3 c=sky(d,L);float far=40.,t=.4,pt=.4;bool hit=false;' +
    'for(int i=0;i<88;i++){vec3 p=o+d*t;float v=p.y-fine(p.xz);if(v<.002*t){hit=true;break;}if(t>26.||p.y>13.)break;pt=t;t+=max(v*.45,.01+.007*t);}' +
    'if(hit){for(int i=0;i<4;i++){float m=(t+pt)*.5;vec3 p=o+d*m;if(p.y<fine(p.xz))t=m;else pt=m;}far=t;vec3 p=o+d*t;float e=.008+.004*t,h=fine(p.xz);vec3 n=normalize(vec3(h-fine(p.xz+vec2(e,0.)),e,h-fine(p.xz+vec2(0.,e))));' +
    // Shadow: a few steps towards the sun.
    'float s=1.;for(int i=1;i<9;i++){vec3 r=p+L*(float(i)*float(i)*.045+.05);s=min(s,.5+(r.y-hill(r.xz))*5./float(i));}s=smoothstep(0.,1.,s);' +
    'float steep=smoothstep(.74,.5,n.y+(fbm(p.xz*4.)-.5)*.34);float gr=fbm(vec2(p.x*7.,p.y*17.));vec3 stone=rk*(.35+1.1*gr);vec3 snow=vec3(.86,.9,.96);float dif=max(dot(n,L),0.)*s;' +
    'vec3 am=sh*(.34+.28*n.y);c=mix(snow,stone,steep);c*=sun*dif*1.5+am;c+=sun*(1.-steep)*dif*pow(max(h1(floor(p.xz*220.)),0.),90.)*.8*exp(-t*.5);' +
    // Forest at the foot of the mountain gives the size away.
    'vec2 f=p.xz*vec2(26.,11.),fi=floor(f),ff=fract(f)-.5-(vec2(h1(fi),h1(fi+7.))-.5)*.5;float fr=smoothstep(.42,.6,n2(p.xz*1.1+2.))*smoothstep(2.3,1.2,p.y)*smoothstep(2.6,3.8,p.z)*smoothstep(.45,.95,abs(p.x-.15*sin(p.z*.6)));float tr=smoothstep(.5,.3,length(ff*vec2(1.25,.8))+.25*h1(fi+3.))*step(h1(fi+9.),fr*.9);c=mix(c,vec3(.02,.042,.036)+vec3(.09,.12,.1)*dif*smoothstep(.2,-.4,ff.x),tr*.92);' +
    'float ps=smoothstep(.02,.3,powder(p+L*.45,h));c*=1.-.45*ps;c=mix(c,lin(C[1])*.95,1.-exp(-t*t*.0011));}' +
    // The powder cloud: white where the sun reaches, blue in its own shadow.
    'if(A.z>.01){float a=max(.3,(A.x-1.)/d.z),b=min(min(far,(A.x+9.)/d.z),a+6.5),st=(b-a)/54.,al=1.;vec3 s=vec3(0.);float tt=a+st*h1(gl_FragCoord.xy+fract(T)*61.);if(b>a)for(int i=0;i<54;i++){if(al<.02||tt>b)break;vec3 p=o+d*tt;float g=hill(p.xz);' +
    'if(p.y<g+3.6){float v=powder(p,g);if(v>.01){vec3 r=p+L*.2,r2=p+L*.55;float k=powder(r,hill(r.xz))*.6+powder(r2,hill(r2.xz))*.7;float li=exp(-k*3.);vec3 m=mix(sh*vec3(.5,.56,.66),mix(sun,vec3(1.),.8)*1.35,li)*(.62+.45*clamp((p.y-g)/max(A.z,.1),0.,1.));float ab=1.-exp(-v*st*(7.+3./st*.05));s+=mix(m,lin(C[1])*.95,1.-exp(-tt*tt*.0011))*ab*al;al*=1.-ab;}}tt+=st;}c=c*al+s;}' +
    // Inside the cloud there is nothing but white.
    'float w=A.w*(.75+.35*fbm(q*1.6+vec2(T*1.3,-T*.4)));return mix(c,vec3(.74,.82,.92)*(.75+.5*fbm(q*2.4+vec2(T*2.,T*.3))),clamp(w,0.,.97));}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [8.5, 0, 0.75, 0]; S.run = 1; S.rest = 0; },
  think: function (S, dt) {
    var a = S.own;
    if (S.run) {
      // It gathers speed and size on the way down.
      a[0] -= dt * (0.36 + (12 - Math.max(0, a[0])) * 0.06) * (0.8 + S.rage * 0.6); a[2] += (0.6 + (12 - Math.max(0, a[0])) * 0.075 + S.rage * 0.25 - a[2]) * dt * 1.2;
      a[1] += (S.look[0] * 0.9 - a[1]) * dt * 0.5; S.shake = Math.max(S.shake, clamp(1 - a[0] / 7, 0, 1) * 0.55);
      if (a[0] < 1.6) a[3] = Math.min(1.25, a[3] + dt * 0.9);
      if (a[0] < -2.5) { S.run = 0; S.rest = 5; }
    } else {
      a[3] = Math.max(0, a[3] - dt * 0.34); a[2] = 0;
      if ((S.rest -= dt) < 0 && S.p.auto) VIZ.release(S, rand(-0.5, 0.5));
    }
    var most = S.preview ? 30 : 150;
    while (S.bits.length < most) S.bits.push({ x: rand(-1.7, 1.7), y: rand(-1.6, 1.6), z: rand(0.3, 1), o: rand(0, TAU) });
    var wind = S.look[0] * 0.7 + 0.15 + a[3] * 1.6;
    S.bits.forEach(function (b) { b.o += dt * 2; b.x += (wind + Math.sin(b.o) * 0.12) * dt * b.z; b.y -= (0.16 + a[3] * 0.25) * dt * b.z; if (b.y < -1.6) b.y = 1.6; if (b.x > 1.7) b.x = -1.7; if (b.x < -1.7) b.x = 1.7; });
  },
  release: function (S, x) { S.run = 1; S.own[0] = 11; S.own[1] = x; S.own[2] = 0.3; },
  // While one avalanche is still far away a tap makes it larger; otherwise the slope breaks again.
  strike: function (S, x) { S.shake = 0.6; if (S.run && S.own[0] > 3) { S.own[2] = Math.min(1.9, S.own[2] + 0.55); S.own[1] = mix(S.own[1], x * 1.6, 0.4); } else if (!S.run) VIZ.release(S, clamp(x * 1.6, -1.6, 1.6)); },
  over: function (S, g) {
    S.bits.forEach(function (b) { var q = toScreen(S, b.x, b.y), s = b.z * b.z * S.unit / 330; g.fillStyle = 'rgba(255,255,255,' + (0.28 + 0.5 * b.z * b.z).toFixed(2) + ')'; g.beginPath(); g.arc(q[0], q[1], s, 0, TAU); g.fill(); });
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="avalanche"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.avalanche = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
