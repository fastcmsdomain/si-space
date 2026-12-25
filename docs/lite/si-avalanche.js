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

var VOICE = null;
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
window.SiViz.avalanche = window.SiViz.avalanche || { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
