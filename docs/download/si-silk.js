/*! SI Space: Silk. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="silk" style="height:100vh"></div>
   <script src="si-silk.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   Up to five fingers play it. One finger swiping up or down still scrolls the page, unless you set touch-action: none.
   From code: SiViz.silk.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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
/* Silk: a sheet of real cloth in a storm. Fingers grab it, drag it and tear it; the threads find each other again. */
var VIZ = {
  multi: true,
  gl: true,
  colors: ['#FF2E7E', '#FF7A3D', '#FFD36B', '#C04DFF', '#3D5BFF'],
  bg: '#06282B',
  flat: true,
  glow: 0.1,

  // Slow shoegaze, 70 beats a minute: wide chords under a soft filter. Pulling the cloth opens it, ripping it is heard.
  chords: [[110, 164.8, 220, 277.2, 415.3], [92.5, 138.6, 220, 277.2, 329.6], [146.8, 220, 293.7, 370, 440], [82.4, 164.8, 246.9, 311.1, 370]],
  sound: {
    bpm: 70,
    drone: { notes: [55, 82.4, 110], cut: 220, open: 8, gain: 0.16, wind: 0.09 },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 4) % 4], s = n % 16, L = S.level;
      if (s === 0) A.chord(c.slice(0, L > 2 ? 5 : 3), { cut: 500 + S.stretch * 2600, cutTo: 350, attack: 1.1, decay: 3.6, gain: 0.042, wait: w, hall: 1, dry: 0.55, fat: 18 });
      if (L > 1.6 && (s === 0 || s === 11)) A.tone(c[0] / 2, { type: 'triangle', attack: 0.03, decay: 1.8, gain: 0.42, wait: w, hall: 0.15 });
      if (L > 2.5 && s % 4 === 2) A.tone(c[1 + (n >> 2) % 4] * 2, { attack: 0.05, decay: 1.5, gain: 0.09, wait: w, pan: Math.sin(n) * 0.8, hall: 0.9, echo: 0.6 });
      if (L > 3.4) { if (s === 0 || s === 6) A.kick(w, 0.5, 100); if (s === 8) A.noise({ filter: 'bandpass', cut: 1500, q: 0.8, attack: 0.004, decay: 0.3, gain: 0.22, wait: w, hall: 1 }); }
      if (L > 4.3 && s % 2) A.hat(w, 0.22);
    },
    tap: function (A, S, pan) {
      A.noise({ filter: 'bandpass', cut: 300, cutTo: 1500, q: 0.8, attack: 0.05, decay: 0.3, gain: 0.55, pan: pan, hall: 0.5 });
      A.tone(VIZ.chords[0][S.slot] * 2, { attack: 0.03, decay: 1.8, gain: 0.14, pan: pan, hall: 1, echo: 0.5 });
    },
    burst: function (A, S, k) {
      for (var i = 0; i < 9; i++) A.noise({ filter: 'bandpass', cut: rand(1200, 4200), q: 2, attack: 0.002, decay: rand(0.04, 0.14), gain: 0.6 * k, wait: i * 0.028, pan: rand(-0.8, 0.8), hall: 0.3 });
      A.chord([220, 277.2, 329.6, 415.3], { cut: 5000, cutTo: 300, attack: 0.02, decay: 3, gain: 0.05 * k, hall: 1, fat: 20 }); A.tone(80, { to: 34, attack: 0.004, decay: 1, gain: 0.7 * k, hall: 0.3 });
    },
    live: function (A, S) { A.shape(0.1 + S.stretch * 0.7 + S.energy * 0.3, 1 + S.stretch * 0.06); }
  },

  init: function (S) {
    var U = S.unit = Math.min(S.W, S.H), nx = S.nx = S.preview ? 30 : 58, ny = S.ny = S.preview ? 26 : 42, n = nx * ny, i, j, k;
    S.P = new Float32Array(n * 3); S.O = new Float32Array(n * 3); S.data = new Float32Array(n * 8); S.links = []; S.shred = []; S.stretch = 0; S.waves = [];
    S.gapX = S.W * 1.12 / (nx - 1); S.gapY = S.H * 0.92 / (ny - 1);
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      k = (j * nx + i) * 3; S.P[k] = S.O[k] = i * S.gapX - S.W * 0.06; S.P[k + 1] = S.O[k + 1] = j * S.gapY - S.H * 0.03; S.P[k + 2] = S.O[k + 2] = Math.sin(i * 0.55) * U * 0.03;
    }
    // Sideways there is more cloth than room, which is what makes the folds.
    S.right = new Float32Array(n); S.below = new Float32Array(n);      // 0: whole, above 0: torn, seconds until it mends
    S.rx = S.gapX * 1.16; S.ry = S.gapY * 1.02; S.index = new Uint16Array((nx - 1) * (ny - 1) * 6);
  },
  build: function (S) {
    var x = S.gx = makeGL(S, true); if (!x) { S.gx = false; return; }
    var gl = x.gl, p = S.prog = x.program('attribute vec3 a;attribute vec3 b;attribute vec2 c;uniform vec2 R;varying vec3 N;varying vec2 U;varying float Z;void main(){N=b;U=c;Z=a.z;float k=1./(1.-a.z*.55);vec2 q=(a.xy-.5*R)*k+.5*R;gl_Position=vec4(q.x/R.x*2.-1.,1.-q.y/R.y*2.,-a.z*.5,1.);}',
      'varying vec3 N;varying vec2 U;varying float Z;uniform vec3 C[5];uniform float T;' +
      'vec3 pal(float t){t=fract(t)*5.;vec3 a=C[4],b=C[0];if(t<1.){a=C[0];b=C[1];}else if(t<2.){a=C[1];b=C[2];}else if(t<3.){a=C[2];b=C[3];}else if(t<4.){a=C[3];b=C[4];}return mix(a,b,smoothstep(0.,1.,fract(t)));}' +
      'void main(){vec3 n=normalize(N);float back=step(n.z,0.);n*=1.-2.*back;' +
      'float turn=n.x*.35+n.y*.2;vec3 base=pal(U.x*.55+U.y*.35+turn+T*.012+back*.45);' +
      'vec3 l=normalize(vec3(-.55,-.6,.62)),h=normalize(l+vec3(0,0,1));float d=max(dot(n,l),0.),s=pow(max(dot(n,h),0.),26.),r=pow(1.-n.z,2.2);' +
      // Silk shines along its folds: a second, long highlight across the threads.
      'float sheen=pow(max(1.-abs(n.x*.9-.25),0.),9.);' +
      'vec3 c=base*(.16+.85*d)+mix(base,vec3(1),.6)*(s*.75+sheen*.16)+pal(turn*1.4+.35)*r*.55;c*=.975+.025*sin(U.x*620.+U.y*620.);c*=clamp(.72+Z*1.6,.35,1.25)*(1.-.35*back);gl_FragColor=vec4(c,1.);}', 'R C T', ['a', 'b', 'c']);
    if (!p) { S.gx = false; return; }
    S.vb = gl.createBuffer(); S.ib = gl.createBuffer(); gl.enable(gl.DEPTH_TEST);
  },
  /* A press on the cloth: a dent that runs outwards. */
  tap: function (S, x, y) { S.waves.push({ x: x, y: y, age: 0, k: 1 }); if (S.waves.length > 7) S.waves.shift(); },
  burst: function (S, x, y, k) { S.waves.push({ x: x, y: y, age: 0, k: -1.3 * k }); VIZ.rip(S, x, y, S.unit * 0.13 * k); },
  rip: function (S, x, y, r) {
    for (var k = 0, n = S.nx * S.ny; k < n; k++) { var d = Math.hypot(S.P[k * 3] - x, S.P[k * 3 + 1] - y); if (d < r * rand(0.4, 1.3)) { if (Math.random() < 0.75) VIZ.snap(S, k, S.right); if (Math.random() < 0.75) VIZ.snap(S, k, S.below); } }
  },
  snap: function (S, k, list) {
    if (list[k] > 0) return;
    list[k] = rand(4, 7); var x = S.P[k * 3], y = S.P[k * 3 + 1];
    if (S.shred.length < 160) S.shred.push({ x: x, y: y, vx: rand(-160, 160), vy: rand(-220, 60), a: rand(0, TAU), w: rand(-6, 6), l: rand(8, 26), life: rand(1, 2.4), t: Math.random() });
    if (S.snd && !S.p.auto && S.t - (S.ripped || 0) > 0.035) { S.ripped = S.t; S.snd.noise({ filter: 'bandpass', cut: rand(1500, 5200), q: 3, attack: 0.001, decay: rand(0.03, 0.08), gain: 0.4, pan: S.pan(x), hall: 0.2 }); }
  },
  pull: function (S, a, b, rest, list, tear) {
    if (list[a] > 0) return;
    var P = S.P, i = a * 3, j = b * 3, dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d <= rest) return;
    if (tear && d > rest * (S.p.auto ? 9 : 3.6)) { VIZ.snap(S, a, list); return; }
    if (d > S.far) S.far = d;
    var e = (d - rest) / d * 0.46; dx *= e; dy *= e; dz *= e; P[i] += dx; P[i + 1] += dy; P[i + 2] += dz; P[j] -= dx; P[j + 1] -= dy; P[j + 2] -= dz;
  },

  move: function (S, dt) {
    var P = S.P, O = S.O, nx = S.nx, ny = S.ny, U = S.unit, t = S.t, i, j, k, q, calm = S.calm ? 0.25 : 1, h = dt * dt, damp = Math.pow(0.32, dt), back = 1 - Math.exp(-dt * 0.9);
    var gust = (0.7 + 0.5 * Math.sin(t * 0.6) + 0.4 * Math.sin(t * 1.43) + S.energy) * calm;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      k = (j * nx + i) * 3; var x = P[k], y = P[k + 1], z = P[k + 2];
      if (S.right[k / 3] > 0) S.right[k / 3] -= dt; if (S.below[k / 3] > 0) S.below[k / 3] -= dt;
      var a = Math.sin(x / U * 4.2 - t * 1.9 + y / U * 1.7) + Math.sin(y / U * 5.1 - t * 2.7 + x / U * 1.3) * 0.7, fz = a * U * 1.5 * gust, fx = Math.cos(y / U * 3.3 + t * 1.1) * U * 0.7 * gust, fy = U * 0.9;
      for (q = 0; q < S.waves.length; q++) { var w = S.waves[q], ex = x - w.x, ey = y - w.y, d = Math.sqrt(ex * ex + ey * ey) + 1, m = Math.exp(-Math.pow((d - w.age * U * 1.5) / (U * 0.07), 2)) * (1 - w.age) * w.k; fz -= m * U * 13; fx += ex / d * Math.abs(m) * U * 7; fy += ey / d * Math.abs(m) * U * 7; }
      P[k] += (x - O[k]) * damp + fx * h; P[k + 1] += (y - O[k + 1]) * damp + fy * h; P[k + 2] += (z - O[k + 2]) * damp + fz * h;
      // A faint memory of where it hung brings torn pieces back.
      P[k] += (i * S.gapX - S.W * 0.06 - P[k]) * back; P[k + 1] += (j * S.gapY * 0.98 - S.H * 0.03 - P[k + 1]) * back; P[k + 2] -= P[k + 2] * back;
      O[k] = x; O[k + 1] = y; O[k + 2] = z;
    }
    S.waves.forEach(function (w) { w.age += dt; }); S.waves = S.waves.filter(function (w) { return w.age < 1; });

    // Each finger holds the patch it landed on.
    S.f.forEach(function (f) {
      if (f.gone) { f.held = null; return; }
      if (!f.held || (!f.held.length && Math.random() < 0.1)) {
        f.held = []; var r = U * (S.preview ? 0.1 : 0.075);
        for (k = nx; k < nx * ny; k++) { var ax = P[k * 3] - f.x, ay = P[k * 3 + 1] - f.y, l = Math.hypot(ax, ay); if (l < r) f.held.push([k * 3, ax, ay, 1 - l / r]); }
      }
      f.held.forEach(function (o) {
        var k = o[0], s = 1 - S.grip * 0.7, tx = mix(f.x, S.cx, S.grip * 0.55) + o[1] * s, ty = mix(f.y, S.cy, S.grip * 0.55) + o[2] * s, e = f.on * (S.p.auto ? 0.05 : 0.14 + o[3] * 0.34);
        P[k] += (tx - P[k]) * e; P[k + 1] += (ty - P[k + 1]) * e; P[k + 2] += (U * (0.1 + 0.22 * o[3] + S.grip * 0.1) - P[k + 2]) * e;
      });
    });
    S.far = 0;
    for (q = 0; q < 7; q++) {
      for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { k = j * nx + i; if (i < nx - 1) VIZ.pull(S, k, k + 1, S.rx, S.right, q === 6); if (j < ny - 1) VIZ.pull(S, k, k + nx, S.ry, S.below, q === 6); }
      for (i = 0; i < nx; i++) { k = i * 3; P[k] = i * S.gapX - S.W * 0.06; P[k + 1] = -S.H * 0.03; P[k + 2] = Math.sin(i * 0.55 + t * 0.4) * U * 0.035; }
    }
    S.stretch += (clamp((S.far / S.ry - 1.1) / 1.6, 0, 1) - S.stretch) * (1 - Math.exp(-dt * 5));
    // Everything stays within reach of the camera.
    for (k = 2; k < P.length; k += 3) P[k] = clamp(P[k], -U * 0.7, U * 0.7);
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, nx = S.nx, ny = S.ny, i, j, k, q = 0;
    VIZ.move(S, dt); g.clearRect(0, 0, W, H);
    if (!S.gx && S.gx !== false) VIZ.build(S);
    var x = S.gx; if (!x || x.lost) return;
    var gl = x.gl, P = S.P, D = S.data, u = S.prog.u, dpr = Math.min(g.canvas.width / W, 2); x.size(W * dpr, H * dpr);
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      k = j * nx + i; var a = (i ? k - 1 : k) * 3, b = (i < nx - 1 ? k + 1 : k) * 3, c = (j ? k - nx : k) * 3, d = (j < ny - 1 ? k + nx : k) * 3, o = k * 8;
      var ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[d] - P[c], by = P[d + 1] - P[c + 1], bz = P[d + 2] - P[c + 2];
      D[o] = P[k * 3]; D[o + 1] = P[k * 3 + 1]; D[o + 2] = P[k * 3 + 2] / U; D[o + 3] = ay * bz - az * by; D[o + 4] = az * bx - ax * bz; D[o + 5] = ax * by - ay * bx; D[o + 6] = i / (nx - 1); D[o + 7] = j / (ny - 1);
      if (i < nx - 1 && j < ny - 1 && !(S.right[k] > 0) && !(S.below[k] > 0) && !(S.right[k + nx] > 0) && !(S.below[k + 1] > 0)) { S.index[q++] = k; S.index[q++] = k + 1; S.index[q++] = k + nx; S.index[q++] = k + 1; S.index[q++] = k + nx + 1; S.index[q++] = k + nx; }
    }
    gl.viewport(0, 0, x.view.width, x.view.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(S.prog.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.vb); gl.bufferData(gl.ARRAY_BUFFER, D, gl.DYNAMIC_DRAW);
    [[3, 0], [3, 12], [2, 24]].forEach(function (v, n) { gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, v[0], gl.FLOAT, false, 32, v[1]); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, S.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, S.index.subarray(0, q), gl.DYNAMIC_DRAW);
    gl.uniform2f(u.R, W, H); gl.uniform3fv(u.C, x.colors(5)); gl.uniform1f(u.T, S.t); gl.drawElements(gl.TRIANGLES, q, gl.UNSIGNED_SHORT, 0);
    g.drawImage(x.view, 0, 0, W, H);

    g.lineCap = 'round'; g.lineWidth = 1.6;
    S.shred = S.shred.filter(function (s) {
      s.life -= dt; if (s.life < 0) return false; s.vy += 260 * dt; s.vx *= Math.exp(-dt * 1.5); s.vy *= Math.exp(-dt * 2); s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.w * dt;
      var c = Math.cos(s.a) * s.l, d = Math.sin(s.a) * s.l; g.strokeStyle = S.col(s.t, Math.min(1, s.life), 0.3); g.beginPath(); g.moveTo(s.x - c, s.y - d); g.quadraticCurveTo(s.x - d * 0.6, s.y + c * 0.6, s.x + c, s.y + d); g.stroke(); return true;
    });
  },
  end: function (S) { if (S.gx) S.gx.end(); }
};

function start() {
  document.querySelectorAll('[data-si-viz="silk"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.silk = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
