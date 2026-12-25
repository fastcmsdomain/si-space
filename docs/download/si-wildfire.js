/*! SI Space: Wildfire. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="wildfire" style="height:100vh"></div>
   <script src="si-wildfire.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   With sound on it speaks after a tap: Polish on pages with lang="pl", English on all others.
   From code: SiViz.wildfire.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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

var VOICE = {"pl":{"at":[[0.1,3.44,"Ogień przeskoczył rzekę. Las płonie z obu stron."],[3.84,3.02,"Wiatr niesie iskry na kilometr przed frontem."],[7.15,2.89,"Tak pachnie noc, w której nie ma już ptaków."]],"data":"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VVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU="},"en":{"at":[[0.1,4.26,"The fire has jumped the river. The forest is burning on both sides."],[4.66,3.28,"The wind carries embers a kilometre ahead of the flames."],[8.24,1.79,"This is a night without birds."]],"data":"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ZlWwODSWYDEkSGTHitZi6JSpGJKxZtpW0oFGiS+ZCpq3bQyowJWRXT//N+yalM//80DENRMZ1p5UAYQcOAiWtXFA61KWAqsS0xKhP9uR6iOW8t1KAhYkSCgZgxugRoBImzeT6tkSk2qnnDJWR+bd8E0oY1Jvd11/5hmVS+4XKz9DhT5ka8K+/IcoU1HrGhE6PScyKSxW4//zQsRDFBHGeZQBhgwIUxeeAywzez0DCxFaaq25xxsfJwUAkqr1XZer6qoYCFH3/5qqquqkzCjra/qq9X9mDAq4GjwmuCQNHf34iPFgZBUNRFwaWdDs6VGA0/ksGv+Vzv/JVSATxrLLDP/zQMROEckiaFYJhiSVgoIGCDoLFKGBggYR0EigoIGCqOZf/ZZfJWoIGCDoLFKwMEDBMMPFWfSEhYWJAIWFhb/gEKioqGQKKioqYUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxGEQ8YEoMhgHKFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxHkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"}};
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
/* Wildfire: a pine forest burns along the shore of a lake at night. The hand is the wind, a tap makes the trees flare up. */
var VIZ = {
  gl: true, scene: true, flat: true, settle: 3, glow: 0.16,
  // Night, smoke, the red edge of a flame, its body, its heart.
  colors: ['#0A0C14', '#4A2A22', '#D6310B', '#FF7A14', '#FFE2A0'],
  bg: '#0a0605',

  music: { bpm: 76, root: 41.2, chords: [[0, 7, 12, 15], [0, 8, 12, 15], [-5, 2, 7, 10], [-4, 3, 8, 12]] },
  sound: {
    drone: { notes: [41.2, 61.7, 82.4], cut: 130, open: 7, gain: 0.2, wind: 2.2, q: 0.9 },
    tap: function (A, S, pan) {
      A.noise({ cut: 240, cutTo: 2600, attack: 0.25, decay: 1.5, gain: 0.9, pan: pan, hall: 0.5 });
      for (var i = 0; i < 9; i++) A.noise({ filter: 'bandpass', cut: rand(900, 4200), q: 3, attack: 0.001, decay: rand(0.02, 0.09), gain: rand(0.3, 0.8), wait: rand(0, 0.7), pan: clamp(pan + rand(-0.4, 0.4), -1, 1), hall: 0.35 });
      boom(A, pan, 0.6, 70);
    },
    live: natureLive
  },
  // Wood that cracks and spits, all the time.
  live: function (A, S, dt) {
    if ((S.spit = (S.spit || 0) - dt) > 0) return; S.spit = rand(0.03, 0.22) / (0.5 + S.rage);
    A.noise({ filter: 'bandpass', cut: rand(1200, 5200), q: rand(1, 5), attack: 0.001, decay: rand(0.01, 0.06), gain: rand(0.05, 0.34), pan: rand(-0.9, 0.9), hall: 0.25 });
    if (Math.random() < 0.02) { A.noise({ cut: 900, attack: 0.002, decay: 0.3, gain: 0.6, pan: rand(-0.7, 0.7), hall: 0.6 }); A.tone(120, { to: 50, attack: 0.002, decay: 0.3, gain: 0.3, hall: 0.5 }); }
  },

  look: 'float burn(float x,float l){float k=x-K.x*(1.+l*.1);return clamp(.35+G*.55+.75*(n2(vec2(x*.8+l*9.,l*3.+T*.03))-.45)+1.1*K.w*exp(-K.z*.7)*exp(-k*k*7.),.12,1.8);}' +
    // Tongues of flame: noise that climbs, is bent by the wind and thins out towards the tips.
    'float fire(vec2 p,float l,float b){float w=A.x;p.x-=w*p.y*(.4+p.y*.35);p.x+=(n2(vec2(p.y*3.-T*2.,l))-.5)*.16*p.y*3.;float t=T*(1.5+l*.12);' +
    'float n=n3(vec3(p.x*3.6+l*7.,p.y*1.7-t*1.25,t*.35))*.52+n3(vec3(p.x*8.+l,p.y*3.3-t*2.1,t*.6))*.3+n3(vec3(p.x*17.,p.y*6.5-t*3.6,t))*.18;' +
    'float lick=n2(vec2(p.x*2.6-T*.25,l*5.+T*.6));return n*1.45-.22-p.y/(b*(.35+.85*lick)+.02);}' +
    'vec3 heat(float v){v=clamp(v*.86,0.,1.);vec3 r=lin(C[2]),o=lin(C[3]),y=lin(C[4]);return mix(mix(r*.8,o*1.35,smoothstep(.05,.5,v)),y*2.,smoothstep(.45,1.1,v))*smoothstep(0.,.16,v);}' +
    // One row of pines. Returns how much of the pixel a tree covers.
    'float pines(vec2 p,float l,float w){float m=0.;for(int j=-1;j<=1;j++){float i=floor(p.x/w)+float(j),r=h1(vec2(i,l*7.3)),hh=w*(1.9+2.3*r),x=p.x-(i+.5+.55*(h1(vec2(i,l+3.))-.5))*w,y=p.y/hh;' +
    'x+=(n2(vec2(T*.8+i,l))-.5+A.x*.35)*.12*w*y*y;if(y>1.||y<-.2)continue;float sd=x<0.?0.:.45,s=fract(y*(17.+9.*r)+sd-abs(x)*2.2/w),e=(1.-y)*(.2+.14*r)*w*(.55+.6*(1.-s));' +
    'e*=(.5+.95*n2(vec2(floor(y*(17.+9.*r)+sd)*1.7+i*5.,sd*9.)))*(.86+.3*n2(vec2(x*110./w,y*90.)));m=max(m,max(smoothstep(e+.004,e-.004,abs(x))*smoothstep(.07,.13,y+.05*n2(vec2(x*40./w,i))),smoothstep(.022*w+.002,.018*w,abs(x))));}return m;}' +
    'vec3 wood(vec2 q){vec3 nt=lin(C[0]),sm=lin(C[1]),or=lin(C[3]);float y=q.y;' +
    // Smoke: rolling banks, lit from below by the front.
    'vec2 s=vec2(q.x*.85-A.x*(y*.5+T*.16),y*1.05-T*.13);float a=fbm3(vec3(s*1.5,T*.07)),b=fbm3(vec3(s*1.5+vec2(.05,-.18),T*.07));float lit=exp(-max(y,0.)*1.35)*(.55+G*.8);' +
    'float dn=smoothstep(.34,.62,a+.06*(1.-y));vec3 c=nt*(.6+.4*y);c+=vec3(.8,.9,1.)*smoothstep(.9965,.9995,h1(floor(q*170.)))*(1.-dn)*.35*smoothstep(.5,1.2,y);' +
    'vec3 lo=mix(sm*.32,or*.95+lin(C[2])*.35,lit*clamp(.42+(b-a)*6.5,.03,1.3));c=mix(c,lo,dn*.94);c+=or*lit*.13;' +
    'float sc[4];sc[0]=.13;sc[1]=.2;sc[2]=.31;sc[3]=.5;float al=0.;' +
    'for(int i=0;i<4;i++){float l=float(i),w=i==0?.13:i==1?.2:i==2?.31:.5,x=q.x+P.x*(.03+.035*l)+l*1.37,g=.03-l*.035+.03*n2(vec2(x*1.7,l));vec2 p=vec2(x,y-g);float bn=burn(q.x,l)*(i==3?.45:1.);' +
    'float tr=pines(p,l,w);' +
    // Behind each row the front burns, and its light eats into the edges of the trees.
    'float f=fire(vec2(q.x*(1.15-l*.13)+l*2.,max(p.y,0.)*(1.25-l*.16)),l,bn*(.7+.12*l));vec3 h=heat(f*1.25)*(1.35-.12*l);c=c*(1.-.75*smoothstep(0.,.35,f))+h;' +
    'float hz=.32-.08*l;vec3 bark=vec3(.006,.005,.006)+or*hz*.07;float em=smoothstep(.62,.86,n3(vec3(p*vec2(95.,70.),T*.7+l)))*smoothstep(.9,.1,p.y/(w*3.))*bn;bark+=heat(.36+.3*em)*em*.9;c=mix(c,mix(bark,c,hz*.55),tr);' +
    // Fire inside the nearer crowns.
    'float f2=fire(vec2(q.x*1.7+l*5.,max(p.y-.02,0.)*1.7),l+4.,bn*.55);c+=heat(f2)*tr*.75*step(.5,l);c=mix(c,vec3(.008,.006,.006)+or*.03*(3.-l),smoothstep(.004,-.004,p.y));}' +
    'return c;}' +
    'vec3 look(vec2 q){float wl=-.34,sh=wl+.018*(n2(vec2(q.x*5.,2.))-.3);q.y+=.0;if(q.y>sh)return wood(vec2(q.x,q.y-wl))*1.05;' +
    // The lake: the same forest upside down, broken by ripples.
    'float d=sh-q.y,z=.12/(d+.035);vec2 r=vec2(n2(vec2(q.x*z*5.,z*22.+T*.9))-.5,n2(vec2(q.x*z*9.+3.,z*40.-T*1.3))-.5);' +
    'vec2 m=vec2(q.x+r.x*.05*(1.+d*3.),d*1.02+r.y*.14*(d+.08)+.0);vec3 c=wood(m)*(.62-.32*smoothstep(0.,1.,d));c+=lin(C[3])*pow(max(r.y+.5,0.),7.)*.35*exp(-d*2.)*(.5+G);' +
    'return c*vec3(.92,.9,.95)*smoothstep(0.,.02,d+.006);}',

  init: natureInit, frame: natureFrame, tap: natureTap, end: natureEnd,
  start: function (S) { S.seeds = S.preview ? 40 : 170; },
  think: function (S, dt) {
    S.own[0] += (S.look[0] * 1.1 - S.own[0]) * (1 - Math.exp(-dt * 1.4));
    if (S.bits.length < S.seeds && Math.random() < 0.8) S.bits.push(VIZ.spark(rand(-1.4, 1.4) , -0.3 + rand(0, 0.25), rand(0.1, 0.45)));
    S.bits = S.bits.filter(function (b) {
      b.age += dt; var w = S.own[0];
      b.vx += (w * 0.55 + Math.sin(b.age * b.f + b.o) * 0.35 - b.vx) * dt * 1.6; b.vy += (b.up - b.vy) * dt * 1.2;
      b.x += b.vx * dt; b.y += (b.vy + Math.cos(b.age * b.f * 1.3 + b.o) * 0.08) * dt; return b.age < b.life && b.y < 1.7;
    });
  },
  spark: function (x, y, up) { return { x: x, y: y, vx: rand(-0.2, 0.2), vy: up, up: rand(0.12, 0.42), age: 0, life: rand(1.4, 5), f: rand(1.5, 5), o: rand(0, TAU), s: rand(0.5, 1.7) * (Math.random() < 0.05 ? 2 : 1) }; },
  strike: function (S, x) { S.shake = 0.35; for (var i = 0; i < (S.preview ? 12 : 70); i++) S.bits.push(VIZ.spark(x + rand(-0.14, 0.14), rand(-0.3, 0.05), rand(0.5, 1.5))); },
  over: function (S, g) {
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    S.bits.forEach(function (b) {
      var q = toScreen(S, b.x, b.y), r = toScreen(S, b.x - b.vx * 0.022, b.y - b.vy * 0.022), k = clamp((b.life - b.age) * 1.2, 0, 1) * (0.65 + 0.35 * Math.sin(b.age * 17 + b.o));
      g.strokeStyle = S.col(0.5 + 0.4 * k, 0.85 * k, 0.1); g.lineWidth = b.s * S.unit / 520; g.beginPath(); g.moveTo(r[0], r[1]); g.lineTo(q[0], q[1] + 0.1); g.stroke();
    });
    g.globalCompositeOperation = 'source-over';
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="wildfire"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.wildfire = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
