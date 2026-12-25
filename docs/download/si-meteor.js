/*! SI Space: Meteor. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="meteor" style="height:100vh"></div>
   <script src="si-meteor.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   With sound on it speaks after a tap: Polish on pages with lang="pl", English on all others.
   From code: SiViz.meteor.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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

var VOICE = {"pl":{"at":[[0.1,2.46,"Jest większy, niż mówiły obliczenia."],[2.86,2.51,"Za chwilę na niebie będą dwa słońca."],[5.67,2.74,"Najpierw światło. Dopiero potem dźwięk."]],"data":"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VVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAAAAAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVQGFAIBAGBAIBAIBAGAPAWJAahFumBqAgNjXgYIAKh+AJgOMDP/GOSwmH+F6C4CXhl/8FbIYc8YgwH/+OwlRMyRHmPQhf//jkf/zQsSjAAADSAAAAAASAO8pj3Jw5Cr////LB7kqOdRDJA0JQrJcrP/////5okaJnjNzdRpIGhjgcjb67b7X/f/7bagAAwSAQ2p4/YwAPUbDLUQTCoQx4C4KSzm2HKNKAILmDoJg4Nlo5v/zQMSkAAADSAFAAABQwcPIHQ9Qq14TRjjhGcoY8c2Gxf35ex6DNJOkSIeIa9Q1FItPsa7WzjnIwjEMbmKHZfUqZrGtqS6tR7kxvc1XtNT6Mwtri3Y197xre9/6+a5nlt41XsHT6S0H//NCxP8cewKiX5RoA8G9LQcfFvvf9nTmrMQZky3d/dgqHbbaAP5NQ0wYd/AaY/FNJZlXIYDfOkx9mYKAQLfxplAGmSvPEcfZY5IkNTnOSxhY1yfBOEIl34sduZKNjWr3DcNMs0SHajc1//NAxOkoAjrGX514A7/dJsXyyZj0hs8kGeqQRhf1uinJ2LeHQ22rhgiXkf7zukFD2djZX87ArE44l3QoesnajSDq8N/fO9QGR5TN9Xvv4186/x//9/OIAAZm/CoQkBkEAH/34iI5BEP/80LEpCXSeqhf2ngBbla7NQ+uTOzS3iQCFTLyd5GxwoHMYt2/gqmoFZ73j4sZrfhWbkOhXCvV60Bgf9/eG9Gz/1y32/8BgrTN0QEjcqyaSIMds7WzCSAtFHCYYawBro6afTGSty1rbAj/80DEaCLykrD209FQZW2sMBb0fTHfnPAzt8EgYBC/QOx/y7/8JX6C7/u/1Mw03NY6gQ8FGP/X+OQIW/+VRo7He/lpD8WCu5Y1BAgt/L+7UXe3n9zbu32Ov26CkvudvszFmH/7lNppyP/zQsQ3ISpGvU7Lz26ww/BoIL4tRiSus4YCoH9NJDT4WsypmBgcAURaOTXSOW8f00CPZDVFnGOmK2vqGgy9Yx8MLlqmYYbCVtTiXQx/Tzy5L6fzywZRIbf/s2WBvFpxcA3+NCobgixPqP/zQMQOF1H27laLzrbYsgPYCtFqLtxLTgzvEAQqF/7D05t95EJfatjCetX5qbqzG+YZcTwv8GAuM1ODNdCPqSpSMepb0f1byv0+pM9FcRSTSLohbR//cLNan//m1YUoY5HACuArSoCM//NCxAsWqg7qVoPKXoFQ3VrYXoINGS/ZIiJUV5MjJWbZyihJnLP3gcUXd6c4YuP8KJ+oMySICsbCDO2EiWyna0B28O/Fvt6k9PqPMOeQf4TOyDGfYgQbXp/F2Y1CWAAiRmicAN4H+pi6//NAxAwXEg7bFniRQAvwdH/sCEHA6/quXerY2dibp/U7c7/lIS6rjbEU0XMa0JGeo3xdr2HQB4/Q2vYQg/eboHQ/HPsIQ/+SY/7Svla/Y6upYrX2Kq5mSMw+U//k6sBkopIIeAzeHhX/80LEChYKptG2eY6OgY4SmI/u1LZusmc2CW9nKHfxYBheaG84Ug5nnsURfNsh05nRxqR1YeIt5vUBIStocb83m1arK52ac+s47/zjv/T///8iDwaTHsHlbK62VUAXPtdG5LuB+nBEdJf/80DEDRNRWs5eSMTqL9EQ+hzY9CgbQxVVxZVEneNFUv4ygwEu9TUeokMK/zN+hilKAlDSgVDUFXFgKIqIdypE6JWEaX8qP8l5Kd5EqpVHkOfAnxXD5dFubEWaKecpqzU+LYx7/t//9//zQsQaE2oOVAlPQAD/zx/BAoIlzW7u868xUrbzy2ZViGDegcDwRxz3G7zfxCRS36fWiUnU076f+kDlD//+9n9K8uEivj7jwy9mAGWEfj9mocb/qRlAzHn+aifjL/VEoJ5Lj0v1K4VATv/zQMQoHNrulAGPaAAAaA+hz/pr1LdMvANwOYeA9ADcDcF9XT9tqC03C6DIHEF4DmBc0BhAV///ddv8pmAw45zc6Pc3L5fNzpf/////zdi+bsD7jX///8T1gEAyX9+ntqcIrXq4AAXm//NCxA8YEUrqX4xIARqbRXYwFhMH0E0G4+PkVipagKRevHzizTD6xE1Miudb9qSIBeia2VW3k0zpFi0k1lLzfC2/ueKbZLFkj+vAfQQb6S3J1BMXIzBzrfjeRp3/8JUChKWxgTgH+azE//NAxAoUAVLiVc8wATS4qVQ3FPPFm8BEONfaV9Pv0fpM54Nv9oVrMY8/vX/+vdkyi0cx3x3aW3ULxtAlEjTjMKxHNftSbsfpDXd0nNeuzUU0/NVGlH9Qt0D5xQzBqqwSqngjyjx46eL/80LEFRPJ7uYuegSqW78IDLrkBE3JYaWapoELwgpHRjdUfm9lXZ0QADlKriCshFVv/2R9Ht5WppChBYmdESwVOy3/0NcUEaqtIqRpJKa7AbZSqoDIhSIKSTmMNCNuyR2NDDnaQgvu56H/80DEIRNhWvZeeYYWLQ96pQu35z/f/oc+7MXb9oKFwu1/HAgbDgP1pHRCM/smBdD4ZUcQ5pGg5WH6iQuBC5IB4W+b5BCLQ1KraAOp7kA+ZkQRE46IhMQAiIvhg6SGqRZg0VhKgMlY5//zQsQuFKES1ZZ6RnIaKpf8LXBQZCYLAtO0Hh0l5087fqEREddu0IpA1a4BX9wq+5qqRC/+esh3gFogL2RiOVx3CXRcknk5Lthufvlc3mzNO4KpEklWfgNlZCvJ99WRVsGFNedS59XwsP/zQMQ3E9EutDR5hJTL3VT7uqXfWBHBl3p8v1BuIyCs5Qt/wsUqEkSciCDTB4pZmNACGtJVt3cG26xuOAH44KMpn/SMXajZFmi3NnG8ADcOKEXMQR9/PP/tBIh784dQrZAZzggoYGJK//NCxEIT8lK6VBBG+BwQB8H3yOqKu7iZCc+mH3v9sX80B6yGMkEoiIQoLp9eRr8BBRSttk8B07qDJWtADxfMVQOTIYliN2T7/dNKxUWToHNEGFiMXHNiQAHQwKOPxo90u0LADSHxtQh6//NAxE4UKabWVAmHSJ+cRQkHaJmGSRec/qy4wkTox5ceGZ8ZTKxuysfxqoYxL5rskRmIq5rlATUt4vf/f/8eIuFwmSQSCSKIFFRcYJg4D4QMvYIFIRPdYpZS5W1FoXFxKtUADb29yp7/80LEWBRRqtcQCMyciRMEqk9BMVySCxjVq0TIlFDryB2Y4ckqzP5I0cX/JVOOvSamxFDz9c7BIsWCAglqNsaOc8+GzKRKbOGUtn31g/SzNCimPVuOB9UHCHiHdliJKSg6+TLZRTAkhmH/80DEYhPRluccAEZAjqdjuPjY5RKv7xYa2dX5mJl1HS/6feyTjKv///5PFcbE7Bci/YYEzT8iFTNSlCPePCqxuWWLXMOykd/Z7lLVCLyKyHZMA/L1KsDFNUDoGAxK0rGNrsfdiqy/Sv/zQsRtFBGa9x4Jhmo5X89kPpGob2yO5ObaiSTiUe8t6aqVgZKgLDR54CHjXODZ09kmjxey3W3kag70ULBZQVcqA2UkZCIhE4JC3fd3fiInERC+p+7+jvR8QIcyQitfWLc6/DFgyREC0P/zQMR4E8mWzxAZhYCCklM+L2/SI8gWo55xy+Vx9pFaLf9nf31/1jJm72F+0Yv74rBDfjG6d///sbhCgCZuwlRh4Dey8ThEPx0L5AVHrY0taJNorTWbjMMjcIuZWp+49qDTIXQCsu0V//NCxIMT4Z6uSAAGAWyMjEGLIhkPM1FbfSj065F9L+ZGjpP2BGJcg4JCf7E3/nsNXJbS8jrKuPWgj/4VQEWeOJYg35CTG5EMcgwxODDBRFNow04mPjSwGMKhICGOmgeSYchkbvv/a5Xv//NAxI8WcbbKXGJGnayDxz9jfBDN7RDPvdfuEygguyyyfy3jGndB1wwAABCmMQtaT/j3+I7fEeAj6hIiAZ89myTuYSlAxzlquzOMQ4hdARATAYCBGRkoAmc/sVSPMVAgEc3YAUwUsmr/80LEkBmpUsro5gyJywJAwEqqclqltW18f+wsdXUEgSDoxVixbEzEJ1kjpbkbh8SQQIriBWNNGFlof7lPM7/0t0n/2RYGKuaWUFU8ZNW+z545UxWmMp2ZGd3G6x+UTil8GyAcnDryHCf/80DEhRvR6t4u2wbOSrk+I4W1ZiDvBBm08lIBx/7YkJppAERs2RlvcUQ4CR+aNRFHVJqrzhxSw5rrQjqoOQzMmMz7aR1bcxwwMgzCaNQaCASCp0UhUy53ADQisNK3+SX3Bjd91v1qbf/zQMRwG5m65jZ6Ru5EVkgaXAfvKSg2ch/UFk0oGyoUe4F7ppa1713BjMC46rsDosso2zWMuGyX5Y7ngAcS5pGNP9E7MahfxS+/oFElFFNoN3JjPv7of3yAwgpjAwzZozdamLGOVyNk//NCxFwcYrbeNsJHCih+W2WqkpFv5F7v/eV880CGG02vVpqSNgWWutwH6mUqwYZr8MMsIRs2+GFD08a9wWiVw3CinRQEvcqCwFsxWRSl/+heY2yOdQwEZ0LlM+qJT1N5ej6lZjI6HARL//NAxEYUce7mNsHEhsqAed/1uSuFeWg0VgNjoGKaBmH0EpB9YKlx0EhsIhpdCAoRTTg1Q6VlfVf5opmsYHQfKjSjNfNM103LN9crxeqodK/s0qyt0tR/616/KrtNfwcoCJagoHf/513/80LETxSJ5pAWglAsLFVUVRgDUUiYAd56yrJk4sHAYWkQxiZMndGIR3ayZO+0b/3J7mnplECEe9j/52/u9ZsaP/4Q54Om92nuHprB8+CAIP5cH38wcfE58ICAdz+7YO7lW943988000P/80DEWBPhZoGXRjAAwMW90Wt2yoCYOk/hqPnoY3sDyI5VjKJIF2h5jsKrapmpjy/jRTzcUWWjAqWyaLnH6jgPGguddvWF79Y/mojLMjcsM7rMsmc7as4+tUverYqGxJkvOU41Yj4+l//zQsRjJerqsZWPeAFKdUk9R6FW39f////tajcYzJCibzimM18tc+8u/r2////////u/xr33v/6//mZnmDaE4SoqiklVDUILgA11tx7aVXxHKGuFrZPi/YV3d7+aRQiZyDiqAlQpN9yTP/zQMQnFFmmrj/MGAD2Uv16FJj+z86XWEqGZvX/zVUZmUBWCsSnS1kRKKnRMLZjumKY1QNA0eHVFEQfw9C23BiFAYCWWqeKrOLqC0GArqj7D8FjERQwcKZ96SWNSTrKgI8GpUFA2JQW//NCxDAUSJaMPDYMECUSh2Vc8XBY0DRT9ZJJRA1kNL3+pbsiRW5svpQLoqlXdKoQFu2NGSgfhirOTRqU7GxsUTk7IibWNpJGpqkhS4mY32OMCnUVkNwpZzNUUWky1031b1a4cepYQrr4//NAxDoU2TKlHsPEilgELh78o4tsU7SMx9tTR+PeWFBcTm517rlVzLcurKtoEwMdOlzrJcjUpnBPQmFDk2DR26J9y99u5CX9jeNOEvZPfBDYiPt+v31zzlMZoNBHrE5+aBQMljh/+Hz/80LEQRU43rEeFgwaYBD5P8wXRjlE4xdhq2xT7GxEh9aAJKxEHeoDHD3XsXBCxFrOIOOda+vkABM3qJVqDSeVKGBNCsbIEAlTOgcL9ff6c2Uo5vJ3CXE+UhaO7Am/9vchTkYxpCa/+RH/80DESBOhpp0YywTrA4comZRpasAS5GSoABrCaQCJRRSwwGWdj7mTNO1tFmNxtlsWlEMARqtMgeCQhR4DIzYpMtBOmRW3P3YKxGevtt/6ulTGRO39Z0VkGE4IGB4K/2XVVdYAFNtFd//zQsRUE0mWrR7BhOqgYhRCVE3TjxRKu7mqVXYBg8oc5hJMjnGJP40sTohUMKOc1jIbOzzkdH1Lr7GQwo1Sv/+VDRQXCAOmz3iyXui1vQhL0YsNUigUAgB+RuSACbPj2AUPUy5lcSXV1v/zQMRiE8GWxb55hHI5pGelwtGZq4cRld0WBTRyC5RRBaiDQ/LPUqGkZHdEXZvT/5nUj2K8y7l5zlRNXL/oJGlPsa3/+SLIASoDD93zz4000gDGzKI6ODCCeN2GnrXCNgVFQXVbHkLl//NCxG4TieKZn0woApfFsZXETCdbP0uJ8OtYV7PZWtzv6+1W2TKxijMP/+vNfT+OnXidiK7///s9omImokJ9K+liwf////LHf789KPIsLUK8LcH///////W/fcfFKU8S8GkGlrRpbZ1B//NAxHskclqhlZl4ANf4HeBAAkuXIHgbDp0JBIcFf//+sAgKAGSUArMMRaMz6OCAFMAnxTPMCU6MMScMMwCMcCiMEAdMYSMMZQCEIMtTMCgOVuBoPioAA/EsPYN4YI8J8ZF0exmMKeT/80LERCSyOmlpnWgAktRkSBLMt3WpZ4ejGSkEUWRZaKCemipnQNHVqUipRompRKLUqteiki7tepb61KUpE5Ray1uqpBaKa1spvQZNRoGQnqQioiWyVpnst+1gUhsn2gCNDtsf2UkwPlb/80DEDRZ6WrTLjygAvywM+PqruPxBThEJv3aHg+HNuOYVHgGGfu+NFiDxH+294oOBxATQV/7ybozDBogCmDgsGCP//Rp3t4CQMHRkPDhcCBwY3//gEKmjh5EhZ5a+OyIAigfqrUYWpf/zQsQOF+mm1v/aWADKOiwVgoUOkMw0Bswpx2yAUZpUNHI/YuOpD9ixONzsIHLKAcPp9joexw3AwP7I6X41Fv1Dn2933bqj4q/TP/oK3/H/H/NfvPsYfq0Vvp2t//9KQoAQqPQDgBnEPP/zQMQKFkm61tZ6RQQHyC8FCNc51IGi6pFLuCKcZaZLF9+4n+9Zaydo30oGGfXUBrbrv3UW2pvO3OXqXh0dEDin6l1OXRU0ChjOsU8VOytkoMeLUkIbc0mx9vaLVaGACHqBDwA/q3kj//NCxAsT0Z7SPnsKjAiTTZh8C7Kum0wGaDFb3QmPfAVQ6fySmPuWcQBn4SFu3obQRL/q3mbVjVIR+Z/9DUOEgMfKhv+dEAdQJWEQDjuRUgrllQL5RSge+i6gDkGKhp0l+bFFdOsBbkdC//NAxBcUOK6sV08wAr7rWtcbiwoLAKqcJY3f5KCrARaWNCFnUPK1ulhYRZGRw0FRgFd/gUg8sPATC3g08RFlWJYREp2V6dAgKf1JCqSdLqAtiLtVaWw/FbeeeImFiYedrEMIkUzMV03/80LEIRqLLkgBmCgAkMtGM6FaYqmcjtSQ0hB5EbUWf7MOmFpkElZVOy/lu9GKinMKIJFLM6qzMQ2p2SzJzOxqqPYuiXaJir3Kze6lmR7d//epRX/tDtXrzPnbRowQfRNWAbUYbbTRRPH/80DEEhiyPoQBiWgAg/sdTMCVUggbqNjRz5fMC2/MXTTcWC3Pq6DU6CZwgIjuMKI7hxhQhffupBNBqRgg5maEJJNEyM0xijnT//RUZksUC+7P5eMkUimXn7/9aP5piUYkYkkjLg6AjP/zQsQKFzG+0k+GQAAAD7Fh0R7BYgET1sD9Cv7mToeEQoWe/Fz7iDrGGpVpigpSmlCGO75FbSj3uwJRF2U/aQPSptDESKderNIKbup2nG4fGg46mKufCksSQxy/P+PbrZY5pG3BSgaywv/zQMQJFAEi6k/aEAKZuAcnOVmBzVlUxapDEJDTEGrQTBUXoYf1vncYbl76oAN4GL6Qjejep/UDf1A3RZzhYMf/8MyYYIbLAQ2bTm/Ln2LeSb/TlLCC5LbrTgAsfHxQCpboHBX/tYAD//NCxBQTMesGVjsEei1X5owo/c47OltfxeZnkf01osHtNOdFkhxYjqdS9Xa1GcKMhHI5V7v/+v3d6LckGYSDVBUwS8l+SR5GVAHoAYG3SIJAW4hTuqnN4f0Ss6YNgS6agUOsxyGbvzkC//NAxCMTcVrdBFPSTGrCCN7OTsjLJtVWbGpXUalVZsV10a0ZG2xOmtbsOgJLPF1p2C5FYEJLujmgpm2JNJyb4TrgYG0iMS0uitChAszNACU8WLtJS2KTH/QpHDU/JgIWvGZv43/fJlb/80LEMBQJPv5eKkZW2BgIIOg0CoSyXSRJEZGIhKSEp3/3r6lW64dO2fT/5XaqzE/lkq+8D+PTIBGOtUKG0PXIz/rCcg3JkYnTyDzkauzJg+wdKW96jVvf233zs6ufNdr1OZlnkQjf/2L/80DEOxQJ5u2eSYTuL29PsCLxcgXUIklW/tp9Dp9q1uI1Vc0oqPAAM3x28iR4PmcXS1vUmYmD5OvSdprXsjW3lw2rljAMIs+Mgkayof8rG81/pe5r5Xa1yZkJoaPGUokwhH0/mRG9///zQsRFE4ny2XZ6Rs7/8tMOLUcVD8uqQREADkQMoAH/q6luv2duQArFLNUjdA4pfzgfvxYWXHXb7O2wdrzWrraN+epmYeVDsmJG0XzdPY3vzFWosj6s1H7lcpQONFBn4FCSwVcLHl0G7f/zQMRSE+mazl7DypBFS4D+Q2QjJBUqnk8X1UqZ+qS3G3LIWdpFNC6ZEflWzDLpe40cY/8hVkRSZjY11MZmv1jX1jgIal////9YCc6Gv8SspjzvnRLO19u89yJZcKAKGIMvMQQuwSUz//NCxF0UMZq8XnpGkqZsWdhbXYdbk1sABWbQ2FuQkkRUAyfAqJsoy4phCoL2Ed03pqmWxQS/IW3prL//JbKUV40mimsViDZui1//kvVfatv9bRtq3ALnHfyMVv2i5tRMVmxQiCgkYhmw//NAxGgUMI5YFMMepeZXXFTfCS98IyJqAOPlO6v/4Sb0SXSKgyT6FwaB5WMFMgc56KLnkLnkClWHBIN2F3cgx8wxGWMEfz9fpRloNkiM6zIpwzNviWAK4NsNpzkDTV4spoxY8NFo+RD/80LEchShymg9SUABx4h1fwkZl4YjeNH/8XM49qNdHE9x9/9V4Q9npGopVS3f/eNbLmq3iFxnjOrVlEHKhLAfv////keKtsZGxDFQ2KnMqte5YXGD//////1AyNisZISsZLKxkneK2LL/80DEeyViopzLj3gAvYv1/723////////E2GAxv2jwKwRUr///+Ilo8cMLyn2+mbhvoAAGYgJpKT48DwJJl2RCeijsKoDGJQSekjv08+1tA9DCD3ro2v5+ZRKtdh295y+eo7UWcuGJP/zQsRAJEpC8b+YwQIxSGs5TIbUxhNVoxKZHH9Y40lDhSauWs5DRUleG6R24r+t7/c7zXO4Z2/xlF3GpTunC+8z5r9ZXP/HH95a5/7y38Kqxm1hum1e+7nvDmM9u9iqraqjW+jT3AG72P/zQMQKFeorBl/MaALQDwYu9LIoBIfkLC8U1RasySSNa9ZIjLfE9HcMs1asFg1liwNPU3lz1/f6HrPo2ov6f2bUXhsZtX0/Jpsi9ZcNG3LpugtBRmFqmRA2rIUiBBAqcAYKP82oElBE//NCxA0WUmrWVnrFIhcMbYBympLDwphxMz6DuAzZ124/g6p80kG6+z78AE/+SjWuFI/Vurt1b/yN5vp5vMKEv1Z/fVSPoVFo5v/v5lIHCkXKS27//03uUarVxI9vVNO/CioZoLGhCZpV//NAxA8XKUbNnkmE0iFRGea9oRWLNUSsFV2SLRbnAK974Suf//+cSSBlM8tuVWsb/8MAlEjwLIIiV1YCNHjoVOiJQOgIShP5WntDpUFQVd56yJXS2Weud8RA0gXjIDgW6nZS7BqjydX/80LEDRcSCmhdTxgALtqhVrW/j5hQ2N/l48eQIg7CBAhhw9N3fYzkhG/5GHCyRzN7ZMf9rab/EiiN64AITd6SaCyCBAAQItpIiIjm3AkT3A3D4up24af5M2TPgCobf97ZD8oTApnyYOv/80DEDBdKVrjLi0AAIT3njQuTirfQecqvuJ85or8acOG9EiD/495RwosMK//3dD3qBZp/mfn/9WGDkveIZWj9r////Wx40eLDoEgeGNVO8MorI2KK/5ldb+swHRcQ1aCGaAwAiAY1av/zQsQJFIm2xjfYEABjMCEIlt5a2sY+qNyIvhK4MQXk/MNww/k5mkIAM9FAG5wMWl4NTFcgcWuhG6E+RupzqpiiwN/XyN5G0YIEGLatrdsXo//80doNKgCCkoSHrCGirR8guCas7YBQA//zQMQSE6HG0ZKK0F2X4KxOGtXCY/E2vQMq/QLeM5BMAlcxR518KPX4k5fmF/dl4QG4jGlFUxj38Vf8VfSTa6EGSq9lEdxM/na6ZUprlgIA+cZhENFFN4hVj8LjENiiIL6qtY471TX9//NCxB4TUebmNHmFIhArqpdX28WpPvn5tewGDgHNRRnkIZ9lM+il8q8j2IQ5W0/86PdXN0X4zsHXg86EasAKBVAH8y9R8nGXVGc77GX/Z5E24mlLkSLfLn0W/AUJmr9kpLl2Rgi17Uxn//NAxCwUGabBVspEeSmAENiH1q3yl3KFYyuGAn0M39mYqi5U1Wgq6Ll3/JafCd9/O5UADlWMK4sAP1eplyneNDptdXAwBai8oUs4Za31l5e94hMB1V3suhpoqCIaC5wHbyOsYHBW2Bn/80LENhO5orJW08o485jeXzPsVNTmfVvirFOcUN/+xxIrOQ20RAEIaTUFmW7j4liAC5qoPfheBQTyOf81MQj5+o3RoE+UCi9vgsTj0QL7a+B5BEP06SDiPcyuUQme6kfX/yfQh7e6zR3/80DEQxOxrqpQys7QMEU02xR/5yXda8yqAApyw4DA7y/OF7z5km37i8YiFzr813fHsOXuAoJb/GtvsJdLsxDHUcuEBof+h43oEQNsNVC9akY6KcPhxVOJi/k/5Nv7+TSjLxyNCMoZ1P/zQsRPE/oCrjTSypQrA4yyjQpRWAGehXaQiHNpa+m5prW7FLbYjZ/dLCr3Dgt3EnqiWcgMNMwQCI7zdDHZlKvY3+UpZyGd8rf///uWRxGzqhmzGM//p+Ysgn0ttdUHPw+uElUf3CmMKv/zQMRbE9Jyvl4OChVCNZNPSh4JPeagIRoOzp0LDRnqr8+bbOV0lKUpTxYkFA4k+okz7hgVJsX7f1Kt//2qidYPuPyBQvB95//efVQUwG0LHrZolCAVkSo0atJu6+n//+qq23pSr6d3//NAxGYTQOKxHsjMdP5mr/3mGb6tRV7NZJQyfWFFJk2ikCDEEzSShaSqxADV0YWa/RfdM64ykDw88mq5Zbo+nogni1xSVwNoZPHMK0b5cRYeNncvzVfai+CGB6GCjDjc/558JPO3m2D/80LEdB0rYqTKOZnhSm27bLVI2/88g7EcW00fqRuf/GfyJimj//+U0RU6H2NUwRkcsuZeXUWv/6U73Q0+uX55fEgNAgQbL8vmbvdS7d6UoWmj8wJQHBYJzizYh7Ix5AqmAulIQHEio3X/80DEWyETVuJcGw3rI+nJ+kHhWauAcPE8KyE/XkthBIxYaJt1944nI/c/Kb0Hv47l0wVWLMkqeoibuKp99nYCwmeIQtw9EgcB1orGou7kHAI1J0N2J/lSe2s6TiqVXSPI1PWSaAGDSf/zQsQxE2Ca3xgOTAwpSQRGhsUFr+ME3urhw9/FVAU7LPNSxIK/ypXU+o3Z4hnbW6iSj5kSYxXHZRPUKvWma4qhwuC46SMu6amdS5FQ6CLg897hE586yDqWiwuRCh7PkFnjosITYbFkl//zQMQ/E6C+8n56Bjb/6DqEGULCrotKfskNn/kat3/eHdbZZJAPqOK6KGRUqYSDDK8GFZtQaOgiATHKwpgotBai3/siug8KFotzItK3/OWQplM0T5yV7nkL2nAJoySl3Nf6hzLqXi5i//NCxEsUcZLmfnpGLoxk1isWo6pFinlpeU0Cf3KR/0QzBBBS4JDGgj3hUkEANhQfa+REhJL/Zo8QJNo72a5cs2UoUj2T/9ZqsyYAoiELKRUREJMSTC4kJIFAQME/hzr1xbuACEvNCIvK//NAxFUY4d7HGMpGnEKFTMYIHtBgsPXO0QIYqgRYdvvbY48ArhcMdaXbCwsC1FYF5X9MSDIXiYXa9FCXIzaFS26O7/Pfs63+//OqqFx8bqVVFkyZPBsESNGck9tYygQcLmhIwVaRt0z/80LETBfhuvr8BtIPrzyK1z8I388Y3qXD9wB+ontm3Wqs57a2wlJjgNRVAXs3ycw6T8CrG/BpHKG8yPSnBXCwgqonESjsEgOEmBmeFDmgyAwIOIFwsJCjTbrU/Wk6/hQ8SJkkf//lwYP/80DESBQwfvJeG9ASowQCVpilIw2izaUnssJLmwGbsKSF78i7nTfSnVEfqxy+YeeuC8reHgGA6BS4hcpaCWNA5cXyNZ/7fAq3JSi9qNbmT//1IGMxxT3pGSsFf+vfln19z1V16V/+bv/zQsRSE1m67l54xPZQK2ehVjN3gShDs3Q1U+U6ovTKHWqmHK+n4s8K4tqgWQuQ3699ClkCtfRSsjCquZ4rq3/6nEhsEXNdh00erb9H/8TlGqMSKhockLDAfqbLF3/1SF0pFyYh+luNHf/zQMRgEpmmyY55ROKS0ul4yPtRJnjtOWVAS01t+jf3PK9/X7vqNQnG0ya1bW9JNpIekjyppzUW/1bMXM9RMNWWQDPXBT//8jWOBBDAAMqsuKKBsOw84DAaDOOm52WC2RhNKmaCjjrI//NCxHAUGa6lDsLE2Ay6cMj1K1Wxf1YmTkOQm412KEo6SIKia+U4vPTTnKowG5WoZ0ZdeZsRXfRWKMW15/pVBoA7KABWlL1DnZKqGX5NuPr4XVLKWqzENTJqh5zFX6YlX4PSord7updZ//NAxHsUEc6MXsrKnKllVBs6WG0by2mCjEp+rX6ghLNujOWpURC1Z/aq6KJARWRWp1+mhTBLXAAcv3jR0gGoaa2I0B0MftjZiW5h+miIa1KHxEHaHC3Uz2rysmYgiYf7pDI+mSClOIT/80LEhRQhxoje0sSYUh5QovYXQyGgoLJKCYJUFhcBLf6GNDx+utwUArsslt+1AE4tOAvGPLiURFRwSX4StLD4gsi2CUZX8LpxQgtpAZjiIOxVVBCodAY5SNr6t/mJCoRatlGHIXBOGQX/80DEkBPBQnw+0gaUTnfNPODVpElHLrCUBxMI91SvoAipJ6GqDTAgjkJMX5WvVahIQlHTPUXjspBY5yWu19Rmo2lvNMdAlgiLtw0fLmRGuVJ4zFekXpYZf5/6z+3MBUsOf484LGUmNf/zQsScFHnKpb5hhnJf/VZXMo49AvQKRNRSvkaNGjRo252gYhCNWpku74u9kc2p5Yfh+H4oKAsHWh9osK80LuLIHAgtfoKXI2zEMIr3zLlJIMHoYC6yaJYulZ9w83WPPjhSj+v7lQCGpP/zQMSmE3nKVBR6BniSSQQCRyINCARAD/5zF/jwWpfoyBqy5mAbzrkmcMQvYwoTXcJAMUG2O4exNXUbiYBaB4ArggQcTBeVeA4Bzj6MGXBKHOGJd98pEoeJAwRNTUlUTIljM3/7mhuY//NCxLMVEW5cPUlAACx4E8lyepJFFS2MV//yGPQhlhLrL6RLqQUyJJFahzMutv//6aaSBkaLRL58l3oU3eirMkjIxNWUGrO0YDsGSD/obgqpO1XEJmI4hwmOssxubMg6A2ACTuwgUUdx//NAxLolgw6uX49oAQjC1HMOeAE8wyFKyM1zox6rVEQtkee9aLIUhFf6W+TZYJSM9V3X9PsZSaMl13draWe5LXZ0IQ4USFJrp/daCIcm0gDeGSCZk1hefkgOuFVtpOKWiAvab2zPx8z/80LEfxh65rJXyRAAN5HetYtc3NTPzjh466CYxAcj5UC5/DqkwMJCFu3jMwba2T4sOfUk/dWW9z0HAnKn0//VU1I1CZKq9n+mV03RSDhI6IxVr/+tNToaSAoJ4azGwTqRq01idg806Mf/80DEeRla1rL2YMVMFYUnGM83N1mkVLqBoPNuqwQNRmUyPmWvfY2ZiqqX99uZl9LXpMWUbbrqAqrXVmDHMKZryttY75FD96kCxQsKkluWG/xY9F0AaET/MrfS7gfgQupmSeJciqZ11P/zQsRuFnHyma4SRlyNIYoNyNUY4GwoCRNGmpH/wVCZqK81QyyM8jMm7tGPnGb//y2zh3jbHy5iQVVEpH1jjwrRPeskVnVgJIqqASqB/fw+KWboghhDLAGsOnWZN5orWo4aLuKmBBBaaf/zQMRwFAnypv4BhjSw1OUwO12t98O+lG21hxSu7WNeZMzXmM/QiaInmiWKhtQlBapZYK7i3kq3ath7vMNFNdU1EgjH2yisudsfF0CI6jdOkx3grZm8+SlzLkc01EUFbVVM587y3cjg//NCxHoUScpxlEDFYMCoLA6EoKhpK3AYUw6DSh4CesBHsOpR4y76Kn/OvsfeHZI8hQ1fhppQQCHCCoiAzzta+Lu25FrZbWdzv1uU9iP/K/yRap//05H+pf//wkpMQU1FMy4xMDCqqqqq//NAxIQS4Q5ECGDMkKqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEkwqYEiz2GEYAqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80DEpAAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQsSjAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NCxKMAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEowAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80DEpAAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQsSjAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NCxKMAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEowAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo="},"en":{"at":[[0.1,2.09,"It is larger than we calculated."],[2.49,2.63,"In a moment there will be two suns in the sky."],[5.42,3.42,"First comes the light. Only then, the sound."]],"data":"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AACqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zQMSkAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NCxKMAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//NAxKQAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/80LEowAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo="}};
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
/* Meteor: a rock from space burns above a mountain lake and strikes behind the ridge. A tap calls down the next one, the hand turns the sky. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.18,
  // Night, the Milky Way, mountains, fire, the white heart of the fire.
  colors: ['#050A18', '#6B7FB8', '#101722', '#FF8A2A', '#FFF0CF'],
  bg: '#050a18',

  music: { bpm: 63, root: 38.9, chords: [[0, 7, 14, 15], [-4, 3, 10, 12], [-7, 0, 8, 12], [-2, 5, 10, 17]], lead: 'sine' },
  sound: {
    drone: { notes: [38.9, 58.3, 77.8], cut: 140, open: 8, gain: 0.2, wind: 1.2, q: 1.2 },
    // The rock tears the air; the blow itself comes later, from land().
    tap: function (A, S, pan) { A.noise({ filter: 'bandpass', cut: 2400, cutTo: 240, q: 1.2, attack: 0.5, decay: 2, gain: 0.7, pan: pan, hall: 0.8 }); A.tone(620, { to: 70, type: 'sawtooth', cut: 1400, cutTo: 200, attack: 0.4, decay: 2, gain: 0.09, pan: -pan, hall: 0.9 }); },
    live: natureLive
  },
  live: function (A, S, dt) {
    if (Math.random() < dt * 0.5) A.tone(rand(1200, 2600), { to: rand(700, 1100), attack: 0.02, decay: 0.9, gain: 0.02, pan: rand(-0.9, 0.9), hall: 1, echo: 0.4 });   // small shooting stars
    if (S.landed) { S.landed = 0; boom(A, clamp(S.hit[0], -0.8, 0.8), 1.3, 46); A.kick(0, 1, 90); for (var i = 0; i < 7; i++) A.noise({ cut: 700, cutTo: 90, attack: 0.01, decay: 0.9, gain: 0.35, wait: 0.7 + i * 0.5 + rand(0, 0.3), pan: rand(-0.7, 0.7), hall: 0.9 }); }
  },

  // A: head of the meteor (x, y), how bright it burns, light over the land from the last impact. K: the impact itself.
  look: 'const vec2 way=vec2(.62,-.785);const float shore=-.27;' +
    'float ridge(float x,float l){return -.15+(l<.5?.2*fbm(vec2(x*1.1+3.,1.))+.05*n2(vec2(x*7.,2.)):l<1.5?.02+.24*fbm(vec2(x*1.6+9.,4.))-.07+.03*n2(vec2(x*15.,3.)):-.1+.16*fbm(vec2(x*2.6+5.,8.))+.02*n2(vec2(x*30.,1.)))-.1*l;}' +
    'vec3 blaze(vec2 q){if(A.z<.01)return vec3(0.);vec2 e=q-A.xy;float s=-dot(e,way),w=dot(e,vec2(-way.y,way.x));vec3 fi=lin(C[3]),wh=lin(C[4]);' +
    'float n=n2(vec2(s*5.+T*5.,w*16.))*.6+n2(vec2(s*13.+T*11.,w*42.))*.4;float wd=.014+.05*sqrt(max(s,0.))*(.55+.9*n);float tr=exp(-w*w/(wd*wd))*step(0.,s+.02)*exp(-max(s,0.)*1.25);' +
    'float core=exp(-w*w/(wd*wd*.09))*step(0.,s+.01)*exp(-max(s,0.)*3.6);vec3 c=mix(fi*vec3(1.,.5,.3),fi*1.6,n)*tr*2.*(.45+n)+wh*core*5.;float r=length(e*vec2(1.,1.));c+=wh*.0032/(r*r+.0006)+fi*.03/(r+.06)*exp(-r*1.6);' +
    // Pieces breaking off.
    'for(int i=0;i<5;i++){float k=float(i),a=fract(T*.55+k*.2);vec2 g=e+way*(.05+a*.6)+vec2(-way.y,way.x)*(h1(vec2(k,floor(T*.55+k*.2)))-.5)*.34*a;c+=fi*.0007/(dot(g,g)+.00006)*(1.-a);}return c*A.z;}' +
    'vec3 heaven(vec2 q){vec3 ni=lin(C[0]),mw=lin(C[1]);vec2 p=q+P*vec2(.1,.05);vec3 c=ni*(1.6-.8*smoothstep(0.,1.2,q.y))+mw*.12*exp(-max(q.y+.1,0.)*3.2);vec2 m=rot(-.72)*(p-vec2(.15,.45));float b=exp(-m.y*m.y*9.),du=fbm(m*vec2(2.6,4.6)+2.),d2=fbm(m*vec2(5.,9.)+8.);' +
    'c+=mw*b*(.12+.9*du*du)*smoothstep(.25,.62,d2*.6+du*.5)*.85+vec3(.5,.3,.3)*b*b*du*.09;for(int i=0;i<3;i++){float k=95.+float(i)*85.;vec2 g=p*k,f=fract(g)-.5,id=floor(g);float h=h1(id+float(i)*17.);vec2 of=(vec2(h1(id+3.),h1(id+8.))-.5)*.6;' +
    'float s=smoothstep(.985-.03*b,1.,h);c+=mix(vec3(.7,.82,1.),vec3(1.,.85,.68),h1(id+5.))*s*exp(-dot(f-of,f-of)*22.)*(.9+.5*sin(T*2.+h*90.))*(1.3-float(i)*.3);}' +
    // Thin clouds catch the light of the fire.
    'float cl=fbm(vec2(q.x*1.5+T*.015,q.y*4.6+1.))*.7+fbm(vec2(q.x*4.-T*.02,q.y*11.))*.3;cl=smoothstep(.47,.74,cl)*smoothstep(-.1,.25,q.y)*smoothstep(1.4,.5,q.y);float ml=A.z*exp(-length(q-A.xy)*1.9);vec3 fl=lin(C[3])*ml*1.5+(lin(C[4])*.9+lin(C[3])*.6)*A.w*exp(-length((q-vec2(K.x,shore))*vec2(.55,.8))*1.4);' +
    'c=mix(c,mw*.05+fl,cl*.8);return c+fl*.16;}' +
    // The blow behind the mountains: a dome of light, a rising cloud, a ring running outwards.
    'vec3 strike(vec2 q){if(K.w<.01)return vec3(0.);float a=K.z;vec2 e=q-vec2(K.x,-.12);float r=length(e*vec2(1.,1.05));vec3 fi=lin(C[3]),wh=lin(C[4]);vec3 c=(wh*3.*exp(-a*3.5)+fi*2.2*exp(-a*.75))*exp(-r*(2.2+a*.35))*K.w;' +
    'float rg=.16+a*.62,ri=exp(-pow((r-rg)*(26.-min(a,2.)*7.),2.))*exp(-a*1.25);c+=wh*ri*.6*K.w;' +
    'float hh=.12+.42*(1.-exp(-a*.55)),ca=length((e-vec2(0.,hh))*vec2(.85,1.25)),st=abs(e.x)*(1.+1.4*smoothstep(0.,hh,e.y));vec2 u=vec2(e.x*4.,e.y*4.-a*.8);float n=fbm(u+vec2(0.,2.))*.62+fbm(u*2.7+4.)*.38;float cap=smoothstep(.05,-.05,ca-.17*(1.-exp(-a*1.1))-(n-.5)*.24),stem=smoothstep(.02,-.03,st-.055-(n-.5)*.08)*step(e.y,hh);' +
    'float m=max(cap,stem)*smoothstep(.25,.9,a)*exp(-max(a-5.,0.)*.5);vec3 em=mix(fi*vec3(.55,.2,.12),mix(fi,wh,.35)*1.7,smoothstep(.38,.68,n))*exp(-a*.42)*1.4+lin(C[1])*.05*n;return mix(c,em,m*.92*K.w);}' +
    'vec3 land(vec2 q){vec3 c=heaven(q)+blaze(q);vec3 im=strike(q);c+=im;vec3 mt=lin(C[2]),fi=lin(C[3]);for(int i=0;i<3;i++){float l=float(i),x=q.x+P.x*(.02+.03*l)+l*2.3,h=ridge(x,l),e=.012;float y=q.y-h;if(y<.004){float sl=(ridge(x+e,l)-ridge(x-e,l))/(2.*e);' +
    // The side of the mountain that faces the light glows.
    'vec2 lp=A.xy-q;float tx=fbm(vec2(x*9.-y*2.,y*15.+l*4.)),face=clamp(.45+sl*-lp.x*1.6+(tx-.5)*2.2,0.,1.);float sn=smoothstep(.42,.6,tx+y*1.6*(1.-l*.3)+.12)*(l<1.5?1.:0.);vec3 al=mix(mt*.55,vec3(.32,.36,.45),sn);' +
    'vec3 li=lin(C[1])*.1+fi*1.5*A.z*face*exp(-length(lp)*1.1)+(fi*1.1+lin(C[4])*.7)*A.w*exp(-abs(q.x-K.x)*1.1)*(l<.5?.25:.55)*clamp(.3+tx+sl*clamp((q.x-K.x)*4.,-1.,1.)*-.6,0.,1.4);vec3 m=al*li*(1.-l*.2);' +
    'if(l>1.5)m*=.35;float mist=exp(-(q.y-shore)*(l<.5?13.:19.))*(.75-.22*l);m=mix(m,lin(C[1])*.075+im*.2+fi*.1*A.z,clamp(mist*(.6+.7*n2(vec2(x*2.+T*.04,l*3.+q.y*6.))),0.,.85));c=mix(c,m,smoothstep(.004,-.002,y));}}return c;}' +
    'vec3 look(vec2 q){if(q.y>shore)return land(q);float d=shore-q.y,z=.13/(d+.03);float a=.7+1.3*A.w;vec2 r=vec2(n2(vec2(q.x*z*3.,z*15.+T*.6))-.5,n2(vec2(q.x*z*7.+3.,z*33.-T*.9))-.5);' +
    'vec3 c=land(vec2(q.x+r.x*.045*(1.+d*2.)*a,shore+d*1.03+r.y*.11*(d+.05)*a+.003));c*=.62-.28*smoothstep(0.,1.,d);c=mix(c,lin(C[1])*.05,exp(-d*60.)*.6);' +
    // Stones on the near shore.
    'float ns=-.93+.1*n2(vec2(q.x*2.2,4.))+.055*n2(vec2(q.x*8.,6.));float s=fbm(q*vec2(9.,15.));float lt=smoothstep(.4,.8,s)*exp((q.y-ns)*2.6);vec3 st=vec3(.05,.055,.07)*(.3+s)*exp((q.y-ns)*1.2)+lin(C[3])*A.z*.05*lt+(lin(C[3])+lin(C[4])*.5)*A.w*.11*lt;return mix(c,st*.7,smoothstep(.012,-.012,q.y-ns));}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.own = [-2, 2, 0, 0]; S.next = 0.6; S.stars = []; },
  think: function (S, dt) {
    var a = S.own, f = S.fall;
    if (f) {
      f.t += dt / f.long; var k = f.t;
      a[0] = f.x - 0.62 * (1 - k) * f.far; a[1] = f.y + 0.785 * (1 - k) * f.far; a[2] = Math.min(1, k * 4);
      if (k >= 1) { S.fall = null; a[2] = 0; a[3] = 1.5; S.hit = [f.x, f.y, 0, 1]; S.flash = 1; S.shake = 1.1; S.landed = 1; S.next = rand(6, 9); }
    } else if ((S.next -= dt) < 0 && (S.p.auto || S.hit[2] > 14)) VIZ.fire(S, rand(-0.45, 0.6), 1);
    a[3] *= Math.exp(-dt * 0.62);
    if (S.hit[2] > 9) S.hit[3] *= Math.exp(-dt * 0.8);
    if (Math.random() < dt * (S.preview ? 0.4 : 0.8 + S.rage * 2.4)) S.stars.push({ x: rand(-1.4, 1), y: rand(0.35, 1.1), t: 0, v: rand(0.7, 1.4), long: rand(0.25, 0.6) });
    S.stars = S.stars.filter(function (s) { s.t += dt; s.x += 0.62 * s.v * dt; s.y -= 0.785 * s.v * dt; return s.t < s.long; });
  },
  fire: function (S, x, slow) { S.fall = { x: x, y: -0.14, t: 0, far: 2, long: slow ? 3.4 : 1.9 }; },
  // The tap itself is not the impact: that comes when the rock has fallen.
  strike: function (S, x) { S.hit = S.old || [0, 0, 99, 0]; if (!S.fall) VIZ.fire(S, clamp(x, -S.W / S.unit * 0.9, S.W / S.unit * 0.9)); else S.fall.long *= 0.75; },
  over: function (S, g) {
    S.old = S.hit; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    S.stars.forEach(function (s) {
      var a = toScreen(S, s.x, s.y), b = toScreen(S, s.x - 0.62 * 0.16 * s.v, s.y + 0.785 * 0.16 * s.v), k = Math.sin(Math.PI * s.t / s.long), l = g.createLinearGradient(a[0], a[1], b[0], b[1]);
      l.addColorStop(0, 'rgba(255,248,230,' + (0.9 * k).toFixed(2) + ')'); l.addColorStop(1, 'rgba(255,190,120,0)'); g.strokeStyle = l; g.lineWidth = S.unit / 460; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    });
    g.globalCompositeOperation = 'source-over';
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="meteor"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.meteor = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
