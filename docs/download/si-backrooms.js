/*! SI Space: Backrooms. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="backrooms" style="height:100vh"></div>
   <script src="si-backrooms.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   data-swipe="off" lets vertical swipes scroll the page as well.
   From code: SiViz.backrooms.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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

/* Backrooms: an endless maze of empty rooms, drawn by a shader. A swipe walks up, down, left or right through it.
   So does a tap on one side, or a wave of a hand in front of the camera. Walking into a wall slips through to another level,
   and a tap in the middle makes the lights fail. It wanders by itself only until somebody takes over. */
var VIZ = {
  // One colour for the walls of each level, in the order of LEVELS.
  colors: ['#D8BE5A', '#8D9A94', '#8A5A3A', '#BFE9E6', '#A8323A', '#D9D2CC'],
  bg: '#0b0a06',
  flat: true,
  glow: 0.16,
  swipe: true,
  settle: 3,

  // Effects only, no music: mains hum, footsteps, water, pipes, doors far away.
  sound: {
    drone: { notes: [120, 240.6], type: 'sawtooth', cut: 420, open: 4, gain: 0.22, wind: 0.5 },
    tap: function () { },          // a press may still turn out to be a swipe, so frame() decides what it was
    live: function (A, S, dt) {
      var L = S.level, v = LEVELS[L];
      A.shape(v.hum + (S.dark > 0 ? -0.4 : 0), v.bend * (S.dark > 0 ? 0.5 : 1));
      if ((S.nextNoise -= dt) > 0) return;
      S.nextNoise = rand(v.every[0], v.every[1]);
      v.ambience(A, rand(-0.9, 0.9));
    }
  },

  init: function (S) {
    if (S.gl === undefined) setup(S);
    if (S.level === undefined) { S.level = 0; S.moves = 0; S.nextNoise = 2; S.scale = 1; S.lag = 0.016; S.label = 0; S.wander = 1.5; S.dark = 0; S.glitch = 0; enter(S, 0); }
  },
  // Pressing starts a swipe; frame() watches where the finger goes next.
  tap: function (S, x, y) { if (!S.p.auto) S.press = { x: x, y: y, t: S.t }; },

  frame: function (S, dt) {
    var p = S.p, g = S.g, W = S.W, H = S.H, d = S.press;
    if (!p.auto && !S.preview && !S.mine) { S.mine = true; S.next = null; }
    if (d) {
      var dx = p.tx - d.x, dy = p.ty - d.y, far = Math.max(Math.abs(dx), Math.abs(dy));
      if (far > Math.min(46, Math.min(W, H) * 0.09)) {
        S.press = S.trail = null;
        swipe(S, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy < 0 ? 0 : 2), false);
      } else if (p.remote ? S.t - d.t > 0.45 : !p.down) { S.press = null; touch(S, d); }
    } else if (p.remote && !p.auto) wave(S); else S.trail = null;
    // The arrows show at the start, and again when the player stands still for a while.
    S.still = S.walk || S.dark > 0 ? 0 : (S.still || 0) + dt; S.hint = !S.used || S.still > 7;
    if (!S.mine && p.auto && !S.walk && !S.next && (S.wander -= dt) < 0) { S.wander = rand(0.8, 2.6); wander(S); }
    walk(S, dt);
    S.dark = Math.max(0, S.dark - dt); S.glitch = Math.max(0, S.glitch - dt * 1.5); S.label += dt;
    // Head: the pointer looks around a little, and the steps bob it.
    var k = 1 - Math.exp(-dt * 5), amp = !p.auto ? 1 : S.mine ? 0 : 0.35;
    S.look = S.look || [0, 0];
    S.look[0] += ((p.x / W * 2 - 1) * 0.36 * amp - S.look[0]) * k;
    S.look[1] += ((0.5 - p.y / H) * 0.34 * amp - S.look[1]) * k;

    // The picture is heavy, so it is drawn smaller on slow devices. A camcorder was never sharp anyway.
    S.lag += (dt - S.lag) * 0.03;
    if (S.lag > 0.024 && S.scale > 0.45) { S.scale *= 0.85; S.lag = 0.016; }
    g.clearRect(0, 0, W, H);
    if (S.gl) { render(S); g.drawImage(S.view, 0, 0, W, H); }
    else { var f = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7); f.addColorStop(0, '#2a2410'); f.addColorStop(1, S.col(S.level / 5, 1)); g.fillStyle = f; g.fillRect(0, 0, W, H); }
    if (!S.preview) overlay(S);
  }
};

/* ---- levels ----
   open and door: chance that the side of a room is missing or has a doorway, first across x, then across z. */
var LEVELS = [
  { name: 'LEVEL 0', open: [0.44, 0.44], door: [0.25, 0.25], post: 0.3, lamps: 0.9, bad: 0.1, height: 4, lintel: 3.1, fog: 0.028, hum: 0.55, bend: 1, step: 'carpet', every: [3, 8],
    ambience: function (A, pan) {
      if (Math.random() < 0.6) for (var i = 0; i < 5; i++) A.noise({ filter: 'bandpass', cut: 3400, q: 5, attack: 0.001, decay: 0.03, gain: 0.2, wait: i * rand(0.04, 0.12), pan: pan, hall: 0.3 });   // a tube that will not start
      else thud(A, pan, 0.4);
    } },
  { name: 'LEVEL 1', open: [0.8, 0.8], door: [0, 0], post: 1, lamps: 0.7, bad: 0.16, height: 4.8, lintel: 3.4, fog: 0.04, hum: 0.2, bend: 0.5, step: 'concrete', every: [1.5, 5],
    ambience: function (A, pan) { if (Math.random() < 0.7) drip(A, pan); else thud(A, pan, 0.8); } },
  { name: 'LEVEL 2', open: [0.3, 0.75], door: [0.35, 0.15], post: 0.6, lamps: 0.75, bad: 0.25, height: 3.5, lintel: 2.95, fog: 0.05, hum: 0.35, bend: 0.42, step: 'metal', every: [1.5, 4.5],
    ambience: function (A, pan) {
      if (Math.random() < 0.5) A.noise({ filter: 'highpass', cut: 2600, attack: 0.15, decay: rand(0.8, 1.8), gain: 0.16, pan: pan, hall: 0.6 });                  // steam
      else for (var i = 0; i < 3; i++) A.tone(rand(180, 330), { fm: 2.4, ratio: 2.76, attack: 0.001, decay: 0.5, gain: 0.14, wait: i * rand(0.14, 0.4), pan: pan, hall: 1 });   // knocking pipes
    } },
  { name: 'LEVEL 37', open: [0.52, 0.52], door: [0.34, 0.34], post: 0.55, lamps: 0.95, bad: 0, height: 5.6, lintel: 3.7, fog: 0.016, hum: 0.05, bend: 0.5, step: 'water', every: [0.8, 3],
    ambience: function (A, pan) { if (Math.random() < 0.6) drip(A, pan); else A.noise({ cut: 700, cutTo: 260, attack: 0.5, decay: 1.4, gain: 0.2, pan: pan, hall: 1 }); } },
  { name: 'LEVEL 5', open: [0.06, 0.94], door: [0.4, 0.05], post: 0, lamps: 0.85, bad: 0.12, height: 4, lintel: 3.05, fog: 0.034, hum: 0.12, bend: 0.5, step: 'carpet', every: [3, 7],
    ambience: function (A, pan) {
      if (Math.random() < 0.5) A.tone(rand(230, 300), { to: rand(320, 420), type: 'sawtooth', cut: 900, q: 9, attack: 0.2, decay: rand(0.4, 0.9), gain: 0.07, pan: pan, hall: 1 });   // a door creaks
      else [0, 0.32, 0.64].forEach(function (w) { A.tone(105, { to: 62, attack: 0.002, decay: 0.12, gain: 0.35, wait: w, pan: pan, hall: 0.9, dry: 0.3 }); });                              // three knocks
    } },
  { name: 'LEVEL !', open: [0.05, 0.97], door: [0.4, 0.03], post: 0, lamps: 1, bad: 0.35, height: 4, lintel: 3.1, fog: 0.03, hum: 0.4, bend: 0.8, step: 'concrete', every: [2.4, 3.4],
    ambience: function (A, pan) {
      A.tone(392, { to: 560, type: 'square', cut: 1300, attack: 0.25, decay: 0.7, gain: 0.05, pan: pan, dry: 0.3, hall: 1 });                                                                 // an alarm, far off
      if (Math.random() < 0.4) breath(A, pan);
    } }
];

/* ---- sound effects ---- */
function thud(A, pan, v) { A.tone(70, { to: 34, attack: 0.004, decay: 0.7, gain: 0.5 * v, pan: pan, dry: 0.2, hall: 1.2 }); A.noise({ cut: 420, attack: 0.003, decay: 0.3, gain: 0.35 * v, pan: pan, dry: 0.15, hall: 1.2 }); }
function drip(A, pan) { var hz = rand(900, 1700); A.tone(hz, { to: hz * 1.7, glide: 0.5, attack: 0.001, decay: 0.07, gain: 0.2, pan: pan, dry: 0.5, hall: 1.1, echo: 0.2 }); }
function breath(A, pan) { A.noise({ filter: 'bandpass', cut: 700, cutTo: 420, q: 2.2, attack: 0.5, decay: 0.9, gain: 0.3, pan: pan, dry: 0.5, hall: 0.5 }); A.noise({ filter: 'bandpass', cut: 480, cutTo: 300, q: 2.6, attack: 0.4, decay: 1.1, gain: 0.28, wait: 1.5, pan: pan, dry: 0.5, hall: 0.5 }); }
function footstep(A, kind, side) {
  var v = rand(0.8, 1.1), pan = side * 0.16;
  if (kind === 'water') {
    A.noise({ filter: 'bandpass', cut: rand(700, 1000), cutTo: 380, q: 0.8, attack: 0.02, decay: 0.32, gain: 0.5 * v, pan: pan, hall: 0.7 });
    A.noise({ filter: 'highpass', cut: 2600, attack: 0.03, decay: 0.2, gain: 0.1 * v, wait: 0.05, pan: pan, hall: 0.6 });
    A.tone(rand(300, 420), { to: rand(600, 800), attack: 0.004, decay: 0.09, gain: 0.12, wait: 0.12, pan: pan, hall: 0.8 });
  } else if (kind === 'metal') {
    A.tone(rand(210, 250), { fm: 1.8, ratio: 2.4, attack: 0.001, decay: 0.22, gain: 0.2 * v, pan: pan, hall: 0.5 });
    A.noise({ cut: 1500, attack: 0.001, decay: 0.07, gain: 0.4 * v, pan: pan, hall: 0.4 });
  } else if (kind === 'concrete') {
    A.noise({ filter: 'bandpass', cut: 1500, q: 1.1, attack: 0.001, decay: 0.045, gain: 0.6 * v, pan: pan, hall: 0.6 });
    A.tone(120, { to: 62, attack: 0.001, decay: 0.09, gain: 0.4 * v, pan: pan, hall: 0.4 });
  } else {
    A.noise({ cut: 620, attack: 0.012, decay: 0.12, gain: 0.7 * v, pan: pan, hall: 0.06 });
    A.tone(84, { to: 50, attack: 0.004, decay: 0.09, gain: 0.35 * v, pan: pan, hall: 0.04 });
  }
}
function tear(A) {
  // Slipping through a wall: a tape chewed up, then the pressure of a different place.
  A.noise({ filter: 'bandpass', cut: 5200, cutTo: 160, q: 1.6, attack: 0.02, decay: 0.75, gain: 0.55, hall: 0.4 });
  A.tone(1500, { to: 38, type: 'square', cut: 3200, cutTo: 160, attack: 0.004, decay: 0.6, gain: 0.13, hall: 0.4 });
  for (var i = 0; i < 9; i++) A.noise({ filter: 'bandpass', cut: rand(900, 5200), q: 9, attack: 0.001, decay: 0.035, gain: 0.45, wait: i * 0.055 + rand(0, 0.03), pan: rand(-0.8, 0.8), hall: 0.15 });
  A.tone(52, { to: 30, attack: 0.05, decay: 1.5, gain: 0.55, wait: 0.35, hall: 1 });
}

/* ---- the maze: 5 by 5 cells to a room, walls one cell thick. It follows from a seed, so it has no end and no memory. ---- */
var ROOM = 5, MAP = 128, REACH = 12;
function dice(S, x, z, n) {
  var h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(n + S.seed, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
// The side of room x, z towards lower x (axis 0) or lower z (axis 1): 0 nothing, 1 wall, 2 doorway.
function edge(S, x, z, axis) {
  var v = LEVELS[S.level], r = dice(S, x, z, 1 + axis);
  return r < v.open[axis] ? 0 : r < v.open[axis] + v.door[axis] ? 2 : 1;
}
function cell(S, x, z) {
  var mx = Math.floor(x / ROOM), mz = Math.floor(z / ROOM), lx = x - mx * ROOM, lz = z - mz * ROOM, e;
  if (lx && lz) return 0;
  if (!lx && !lz) return edge(S, mx, mz, 0) || edge(S, mx, mz, 1) || edge(S, mx, mz - 1, 0) || edge(S, mx - 1, mz, 1) || dice(S, mx, mz, 5) < LEVELS[S.level].post ? 1 : 0;
  e = lx ? edge(S, mx, mz, 1) : edge(S, mx, mz, 0);
  return e === 2 ? ((lx || lz) === 2 || (lx || lz) === 3 ? 2 : 1) : e;
}
// 0 dark, 1 steady, 2 failing
function lamp(S, mx, mz) { var v = LEVELS[S.level], r = dice(S, mx, mz, 7); return r > v.lamps ? 0 : r < v.lamps * v.bad ? 2 : 1; }

// Fills part of the map around the visitor: what stands in each cell, and how much light reaches it.
function fill(S, x0, x1, z0, z1) {
  var pad = 9, w = x1 - x0 + pad * 2, h = z1 - z0 + pad * 2, solid = new Uint8Array(w * h), x, z, i, a, b, s;
  for (z = 0; z < h; z++) for (x = 0; x < w; x++) solid[z * w + x] = cell(S, x + x0 - pad, z + z0 - pad);
  for (z = z0; z < z1; z++) for (x = x0; x < x1; x++) {
    var kind = solid[(z - z0 + pad) * w + x - x0 + pad], mx = Math.floor(x / ROOM), mz = Math.floor(z / ROOM), lx = x - mx * ROOM, lz = z - mz * ROOM, steady = 0, failing = 0;
    if (kind !== 1) for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) {
      var on = lamp(S, mx + a, mz + b); if (!on) continue;
      var tx = (mx + a) * ROOM + 3, tz = (mz + b) * ROOM + 2.5, dx = tx - x - 0.5, dz = tz - z - 0.5, d2 = dx * dx + dz * dz, n = Math.ceil(Math.sqrt(d2) * 1.4), clear = d2 < 72;
      for (s = 1; s < n && clear; s++) clear = solid[(Math.floor(z + 0.5 + dz * s / n) - z0 + pad) * w + Math.floor(x + 0.5 + dx * s / n) - x0 + pad] !== 1;
      if (!clear) continue;
      var power = 0.8 / (1 + d2 * 0.12) * (1 - d2 / 72);
      if (on === 1) steady += power; else failing += power;
    }
    i = ((z & MAP - 1) * MAP + (x & MAP - 1)) * 4;
    S.map[i] = kind === 1 ? 255 : kind ? 128 : 0;
    S.map[i + 1] = lz === 2 && (lx === 2 || lx === 3) ? [0, 255, 128][lamp(S, mx, mz)] : 0;
    S.map[i + 3] = 255;
    S.lit[i] = Math.min(255, steady * 230); S.lit[i + 1] = Math.min(255, failing * 230); S.lit[i + 3] = 255;
  }
  S.fresh = true;
}
function survey(S) {
  var mx = Math.floor(S.x / ROOM), mz = Math.floor(S.z / ROOM), o = S.at, lo = -REACH, hi = REACH + 1;
  if (o && o[0] === mx && o[1] === mz) return;
  var X0 = (mx + lo) * ROOM, X1 = (mx + hi) * ROOM, Z0 = (mz + lo) * ROOM, Z1 = (mz + hi) * ROOM;
  if (!o || Math.abs(mx - o[0]) + Math.abs(mz - o[1]) > 1) fill(S, X0, X1, Z0, Z1);
  else if (mx > o[0]) fill(S, X1 - ROOM, X1, Z0, Z1); else if (mx < o[0]) fill(S, X0, X0 + ROOM, Z0, Z1);
  else if (mz > o[1]) fill(S, X0, X1, Z1 - ROOM, Z1); else fill(S, X0, X1, Z0, Z0 + ROOM);
  S.at = [mx, mz];
}

/* ---- walking: directions are 0 ahead (+z), 1 right (+x), 2 back, 3 left ---- */
var STEP = [[0, 1], [1, 0], [0, -1], [-1, 0]];
function way(S, mx, mz, dir) { return edge(S, mx + (dir === 1 ? 1 : 0), mz + (dir === 0 ? 1 : 0), dir % 2 ? 0 : 1); }

function enter(S, level) {
  S.level = level; S.seed = Math.random() * 1e6 | 0; S.label = 0; S.moves = 0; S.at = null;
  var mx = rand(-200, 200) | 0, mz = rand(-200, 200) | 0, best = -1, dir = 0, i, j;
  // Start where there is something to see: the longest clear view of a few tries.
  for (i = 0; i < 24; i++) for (j = 0; j < 4; j++) {
    var n = 0, x = mx + i, z = mz;
    while (n < 7 && way(S, x, z, j) !== 1) { n++; x += STEP[j][0]; z += STEP[j][1]; }
    if (n > best) { best = n; dir = j; S.home = [mx + i, mz]; }
  }
  S.x = S.home[0] * ROOM + 3; S.z = S.home[1] * ROOM + 3; S.dir = dir; S.yaw = dir * Math.PI / 2;
  if (S.map) survey(S);
}
function another(S) { var n; do n = Math.random() * LEVELS.length | 0; while (n === S.level || n === S.before); S.before = S.level; return n; }

// A tap: on one side a single room that way, in the middle, between the arrows, the lights.
function dial(S) { return clamp(Math.min(S.W, S.H) * 0.13, 46, 92); }
function touch(S, d) {
  var dx = d.x - S.W / 2, dy = d.y - S.H * 0.46;
  if (Math.hypot(dx, dy) < dial(S) * 0.7) blackout(S);
  else swipe(S, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy < 0 ? 0 : 2), false, 1);
}
// A hand in front of the camera cannot press and drag, so a quick wave counts as a swipe. The hand coming back does not.
function wave(S) {
  var x = S.p.tx / S.W, y = S.p.ty / S.H, l = S.trail = (S.trail || []).filter(function (q) { return S.t - q.t < 0.45; });
  l.push({ x: x, y: y, t: S.t });
  var dx = x - l[0].x, dy = y - l[0].y, dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy < 0 ? 0 : 2), since = S.t - (S.waved || -9);
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.3 || since < 0.7 || (since < 1.6 && dir === (S.wavedTo + 2) % 4)) return;
  S.waved = S.t; S.wavedTo = dir; S.trail = null;
  swipe(S, dir, false);
}
function swipe(S, turn, auto, rooms) {
  if (!auto) S.used = true;
  if (S.walk) { if (S.walk.k > 0.3 || auto) S.next = { turn: turn, auto: auto, rooms: rooms }; return; }
  var dir = (S.dir + turn) % 4, mx = Math.floor(S.x / ROOM), mz = Math.floor(S.z / ROOM), n = 0, from = S.yaw;
  while (n < (rooms || 2) && way(S, mx, mz, dir) !== 1) { n++; mx += STEP[dir][0]; mz += STEP[dir][1]; }
  S.moves++;
  // After a while any passage may lead somewhere else. A wall always does.
  var slip = !n || S.moves > 6;
  S.dir = dir;
  S.walk = { k: 0, x: S.x, z: S.z, dx: STEP[dir][0], dz: STEP[dir][1], len: n ? n * ROOM : 3.2, from: from, to: from + [0, 1, 2, -1][turn] * Math.PI / 2, turn: turn ? (turn === 2 ? 0.75 : 0.5) : 0, slip: slip, foot: 0, auto: auto };
  S.walk.time = S.walk.len / 5.2 + S.walk.turn * 0.75;
}
function wander(S) {
  var mx = Math.floor(S.x / ROOM), mz = Math.floor(S.z / ROOM), pick = [0, 0, 0, 1, 3].filter(function (t) { return way(S, mx, mz, (S.dir + t) % 4) !== 1; });
  swipe(S, pick.length && Math.random() < 0.94 ? pick[Math.random() * pick.length | 0] : [0, 1, 3][Math.random() * 3 | 0], true);
}
function walk(S, dt) {
  var w = S.walk, gait = 0;
  if (w) {
    // Less motion: no walk and no turn, just the next place.
    w.k = S.calm ? 1 : Math.min(1, w.k + dt / w.time);
    var s = w.k * w.time, turning = w.turn ? smooth(s / w.turn) : 1, begin = w.turn * 0.6, go = clamp((s - begin) / (w.time - begin), 0, 1);
    // Ease in and out over a short stretch only, or repeated swipes would feel like stop and go.
    var e = 0.16, way01 = go < e ? go * go / (2 * e) : go > 1 - e ? 1 - e - (1 - go) * (1 - go) / (2 * e) : go - e / 2; way01 /= 1 - e;
    S.yaw = mix(w.from, w.to, turning);
    S.x = w.x + w.dx * w.len * way01; S.z = w.z + w.dz * w.len * way01;
    gait = way01 * w.len / 1.7;
    if (Math.floor(gait) > w.foot - 1 && go > 0.02 && go < 0.98) { w.foot = Math.floor(gait) + 1; S.side = -(S.side || 1); if (S.snd && !w.auto) footstep(S.snd, LEVELS[S.level].step, S.side); }
    S.bob = Math.sin(gait * Math.PI) * Math.min(1, Math.min(go, 1 - go) * 8);
    if (w.slip && !w.torn && go > 0.55) { w.torn = true; S.glitch = 1; if (S.snd && !w.auto) tear(S.snd); }
    if (w.slip && go > 0.8) { S.walk = null; enter(S, another(S)); S.glitch = 0.85; }
    else if (w.k >= 1) S.walk = null;
    if (!S.walk) { S.bob = 0; if (S.next) { var n = S.next; S.next = null; swipe(S, n.turn, n.auto, n.rooms); } }
  }
  if (S.map) survey(S);
}
// The lights fail, and for a moment somebody stands further down the hall.
function blackout(S) {
  S.dark = 1.7; S.used = true;
  var mx = Math.floor(S.x / ROOM), mz = Math.floor(S.z / ROOM), n = 0, d = STEP[S.dir];
  while (n < 3 && way(S, mx, mz, S.dir) !== 1) { n++; mx += d[0]; mz += d[1]; }
  S.figure = n > 1 ? [mx * ROOM + 3 + d[1] * 0.5, mz * ROOM + 3 + d[0] * 0.5] : null;
  if (!S.snd) return;
  var A = S.snd; A.noise({ filter: 'bandpass', cut: 1900, q: 2, attack: 0.001, decay: 0.05, gain: 0.8, hall: 0.5 }); thud(A, 0, 0.9);
  for (var i = 0; i < 10; i++) A.noise({ filter: 'bandpass', cut: 3300, q: 6, attack: 0.001, decay: 0.03, gain: 0.35, wait: 0.35 + i * rand(0.08, 0.13), pan: rand(-0.4, 0.4), hall: 0.3 });
  if (S.figure) breath(A, 0);
}

/* ---- drawing ---- */
var VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
var FRAGMENT = [
  'precision highp float;',
  'uniform sampler2D M,Q;uniform vec2 R;uniform vec3 C,W;uniform vec4 V,G,E;uniform float T,L,Z,B;',     // V: yaw, pitch, roll, lens. G: figure x, z, shown. E: height, lintel, fog, light. B: failing lamps
  'float ht;vec3 hn;float hk;',                                                                         // what trace() hit: distance, normal, kind (0 floor, 1 ceiling, 2 wall, 3 nothing)
  'float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.31);}',
  'float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}',
  'float fb(vec2 p){return ns(p)*.55+ns(p*2.3+7.)*.3+ns(p*5.1+3.)*.15;}',
  'float ln(float x,float w){x=abs(fract(x)-.5);return smoothstep(.5-w,.5,x);}',                         // a thin line at every whole number
  'vec4 at(vec2 c){return texture2D(M,(c+.5)/128.);}',
  'void trace(vec3 o,vec3 d){',
  ' vec2 c=floor(o.xz),q=d.xz+vec2(1e-5)*(step(0.,d.xz)*2.-1.),s=sign(q),v=abs(1./q),e=(s*(c-o.xz)+s*.5+.5)*v,m=vec2(0);',
  ' float t=0.,p=d.y>0.?(E.x-o.y)/d.y:-o.y/min(d.y,-1e-5);hk=3.;ht=60.;hn=vec3(0);',
  ' for(int i=0;i<96;i++){',
  '  if(t>60.)break;',
  '  float w=at(c).r;',
  '  if(w>.75){hk=2.;ht=t;hn=vec3(-m.x*s.x,0,-m.y*s.y);break;}',
  '  float n=min(e.x,e.y);',
  '  if(w>.25){float y=o.y+d.y*t;if(y>E.y&&t>0.){hk=2.;ht=t;hn=vec3(-m.x*s.x,0,-m.y*s.y);break;}',
  '   if(d.y>0.){float u=(E.y-o.y)/d.y;if(u<n&&u>=t){hk=2.;ht=u;hn=vec3(0,-1,0);break;}}}',
  '  if(p<n){ht=p;hk=d.y>0.?1.:0.;hn=vec3(0,d.y>0.?-1.:1.,0);break;}',
  '  m=e.x<e.y?vec2(1,0):vec2(0,1);t=n;c+=s*m;e+=v*m;',
  ' }}',
  'vec3 lampc(){return L<.5?vec3(1.,.93,.66):L<1.5?vec3(.86,1.,.94):L<2.5?vec3(1.,.52,.2):L<3.5?vec3(.86,1.,1.):L<4.5?vec3(1.,.72,.4):vec3(1.,.13,.1);}',
  'vec3 mist(){return L<.5?vec3(.17,.135,.04):L<1.5?vec3(.05,.065,.065):L<2.5?vec3(.05,.018,.006):L<3.5?vec3(.42,.66,.68):L<4.5?vec3(.045,.012,.008):vec3(.12,.0,.0);}',
  // Colour of the thing just hit, already lit. The fourth value is how much it mirrors.
  'vec4 shade(vec3 o,vec3 d){',
  ' float t=ht,far=smoothstep(5.,26.,t),gl=0.;vec3 p=o+d*t,c=vec3(0),em=vec3(0);vec2 u=abs(hn.x)>.5?vec2(p.z,p.y):vec2(p.x,p.y);',
  ' if(hk>2.5)return vec4(mist(),0.);',
  ' vec4 q=texture2D(Q,(p.xz+hn.xz*.5)/128.);float li=(q.r+q.g*B)*E.w,H=E.x;',
  ' if(hk>1.5&&abs(hn.y)<.5){',                                                                          // walls
  '  li*=mix(.7,1.08,smoothstep(0.,H,u.y))*(abs(hn.x)>.5?1.:.88);li*=.62+.38*smoothstep(0.,.5,u.y)*smoothstep(H,H-.35,u.y);',
  '  float st=fb(u*vec2(.55,.35)+floor(p.xz*.2)*3.1);',
  '  if(L<.5){li*=1.22;float z=abs(fract(u.x*2.)-.5),a=ln(u.y*2.2+z*1.1,.09)*step(.5,fract(u.x)),b=ln(u.x*2.,.05);c=W*(.93-.17*a*(1.-far)-.1*b*(1.-far)+.05*step(.5,fract(u.x)));',
  '   c*=1.-.5*smoothstep(.56,.85,st)*vec3(.6,.8,1.);c*=1.-.28*smoothstep(1.1,0.,u.y)*fb(u*3.);if(u.y<.3){c=W*vec3(.86,.8,.72)*(.75+.35*smoothstep(.0,.26,u.y));c*=1.-.6*smoothstep(.27,.3,u.y);}}',
  '  else if(L<1.5){c=W*(.62+.34*st+.1*ns(u*14.)*(1.-far));c*=1.-.45*ln(u.y/1.6,.012)*(1.-far)-.35*ln(u.x/5.,.004);c*=1.-.5*smoothstep(.5,.8,fb(vec2(u.x*2.4,u.y*.25)))*smoothstep(4.8,1.,u.y);',
  '   float band=smoothstep(.02,.0,abs(u.y-1.25)-.22);c=mix(c,vec3(.72,.6,.1)*(.5+.5*st),band*.8*step(.3,ns(u*3.)));}',
  '  else if(L<2.5){vec2 k=u*vec2(1.3,3.2);k.x+=.5*mod(floor(k.y),2.);c=W*(.45+.5*h1(floor(k)))*(1.-.5*max(ln(k.x,.04),ln(k.y,.08))*(1.-far))*(.6+.6*st);',
  '   float y=(u.y-1.85)/.42;if(y>0.&&y<3.){float f=fract(y)-.5,r=sqrt(max(0.,1.-f*f*4.6));vec3 k2=floor(y)<.5?vec3(.42,.12,.07):floor(y)<1.5?vec3(.3,.3,.27):vec3(.2,.27,.2);c=mix(c*.25,k2*(.35+r*1.1)*(.6+.7*fb(u*vec2(1.2,3.)))+vec3(.35)*pow(max(0.,1.-abs(f+.17)*7.),2.),step(.12,r));c*=1.-.45*ln(u.x/2.4+floor(y)*.3,.03);}}',
  '  else if(L<3.5){vec2 k=u*2.6;float g=max(ln(k.x,.05),ln(k.y,.05))*(1.-far);c=W*(.92+.1*h1(floor(k)))*(1.-.28*g);c=mix(c,W*vec3(.35,.72,.8),smoothstep(.02,0.,abs(u.y-1.5)-.18)*.75);',
  '   float w=ns(u*2.+T*.35)+ns(u*2.3-T*.3+9.);c+=vec3(.2,.32,.32)*pow(1.-abs(w-1.),9.)*smoothstep(4.4,0.,u.y);}',
  '  else if(L<4.5){if(u.y<1.45){float a=fract(u.x/1.25),v=smoothstep(.07,.1,a)*smoothstep(.93,.9,a)*smoothstep(.3,.34,u.y)*smoothstep(1.24,1.2,u.y);c=vec3(.2,.085,.035)*(.75+.5*ns(vec2(u.x*2.,u.y*22.)))*(.72+.4*v);c+=vec3(.12,.07,.03)*smoothstep(.05,.0,abs(u.y-1.4));}',
  '   else{vec2 k=vec2(u.x*1.5,u.y*1.05);k.y+=.5*mod(floor(k.x),2.);k=fract(k)-.5;float r=length(k*vec2(1.,.85)),a=atan(k.x,k.y),f=smoothstep(.03,.0,abs(r-.25-.1*cos(a*6.))-.018)+smoothstep(.02,0.,abs(r-.08));c=W*(.55+.25*st)+vec3(.5,.34,.12)*f*(1.-far)*.24;}}',
  '  else{c=W*(.8+.2*st);c*=1.-.25*ln(u.x/2.5,.008);if(u.y<1.3)c*=vec3(.5,.56,.55);c*=1.-.5*smoothstep(.05,.0,abs(u.y-1.3));c*=1.-.55*smoothstep(.6,.85,fb(u*vec2(1.6,.5)+5.));}',
  ' }else if(hk>1.5){c=W*.6;li*=.55;}',                                                                   // underside of a doorway
  ' else if(hk>.5){',                                                                                    // ceiling, with the lamps
  '  vec4 m=at(floor(p.xz));vec2 k=vec2(mod(p.x,5.)-2.,mod(p.z,5.)-2.);float on=m.g>.75?1.:m.g>.25?B:0.,sh;',
  '  sh=L<.5?step(.07,k.x)*step(k.x,1.93)*step(.07,k.y)*step(k.y,.93):L<1.5||L>4.5?smoothstep(.13,.1,abs(k.y-.5)):L<2.5?smoothstep(.22,.18,length(k-vec2(1.,.5))):L<3.5?step(.1,k.x)*step(k.x,1.9)*step(.1,k.y)*step(k.y,.9):smoothstep(.44,.4,length(k-vec2(1.,.5)));sh*=step(.1,m.g);',
  '  float st=fb(p.xz*.4);li=li*.62+.02;',
  '  if(L<.5){c=vec3(.8,.75,.56)*(1.-.12*ns(p.xz*22.)*(1.-far))*(1.-.45*max(ln(p.x,.035),ln(p.z,.035))*(1.-far*.7));c*=1.-.5*smoothstep(.62,.8,st)*vec3(.5,.75,1.);}',
  '  else if(L<1.5){c=vec3(.42,.45,.44)*(.6+.5*st)*(1.-.5*step(.86,fract(p.z/2.5)));}',
  '  else if(L<2.5){float f=fract(p.x*1.4)-.5,r=sqrt(max(0.,1.-f*f*4.4));c=vec3(.3,.2,.14)*(.2+r)*(.5+.8*fb(p.xz*vec2(3.,.7)));}',
  '  else if(L<3.5){vec2 g=p.xz*2.6;c=W*(1.-.25*max(ln(g.x,.05),ln(g.y,.05))*(1.-far));float w=ns(p.xz*1.7+T*.3)+ns(p.xz*2.1-T*.27+4.);c+=vec3(.16,.3,.3)*pow(1.-abs(w-1.),8.);li+=.12;}',
  '  else if(L<4.5)c=vec3(.5,.36,.22)*(.75+.3*st)*(1.-.4*ln(p.x/2.5+.1,.02));',
  '  else c=vec3(.6)*(1.-.4*max(ln(p.x,.03),ln(p.z,.03))*(1.-far));',
  '  float glare=.86+.14*sin(k.x*40.)*(1.-far);em=lampc()*sh*mix(.07,2.6*glare,on*E.w/(E.w+.05)*(E.w>.02?1.:0.));c*=1.-sh;',
  ' }else{',                                                                                             // floor
  '  float st=fb(p.xz*.33);vec2 f=p.xz;',
  '  if(L<.5){c=vec3(.6,.49,.25)*(.72+.34*ns(f*17.)*(1.-far)+.15*far)*(1.-.42*smoothstep(.5,.75,st));}',
  '  else if(L<1.5){c=vec3(.3,.32,.31)*(.6+.6*st);float ln2=smoothstep(.06,.04,abs(mod(f.x,5.)-.5))*step(.35,ns(f*4.));c=mix(c,vec3(.6,.58,.4),ln2*.4);gl=smoothstep(.42,.6,fb(f*.27+4.));c*=1.-.45*gl;gl=.12+.6*gl;}',
  '  else if(L<2.5){vec2 k=abs(fract(f*3.)-.5);float g=step(.4,max(k.x,k.y));c=mix(vec3(.025,.02,.018),vec3(.3,.26,.22)*(.6+.6*st),mix(g,.45,far));gl=.08;}',
  '  else if(L<3.5){vec2 z=f+.07*vec2(ns(f*2.+T*.8),ns(f*2.2-T*.7+5.)),g=z*2.6;c=W*vec3(.36,.8,.86)*(1.-.3*max(ln(g.x,.05),ln(g.y,.05))*(1.-far));float w=ns(z*1.9+T*.4)+ns(z*2.3-T*.36+3.);c+=vec3(.3,.45,.42)*pow(1.-abs(w-1.),8.);gl=.75;}',
  '  else if(L<4.5){vec2 k=f*1.1;float a=abs(fract(k.x+k.y)-.5),b=abs(fract(k.x-k.y)-.5),m=min(a,b);c=mix(vec3(.3,.035,.045),vec3(.5,.29,.09),smoothstep(.09,.05,abs(m-.13)))*(1.-far)+vec3(.35,.09,.055)*far;c=mix(c,vec3(.05,.02,.06),smoothstep(.36,.4,max(a,b))*.6*(1.-far));c*=.75+.3*ns(f*18.)*(1.-far);}',
  '  else{vec2 g=floor(f);c=vec3(.55,.53,.5)*(.75+.25*mod(g.x+g.y,2.))*(.7+.4*st);gl=.42;}',
  ' }',
  ' vec3 lc=mix(vec3(1),lampc(),L<2.5&&L>1.5?.75:L>4.5?.93:.5);',
  ' c=c*lc*(li*(L<.5?1.6:1.5)+.012+.05*step(2.5,L)*step(L,3.5))+em;',
  ' return vec4(mix(mist()*(.25+.75*E.w),c,exp(-t*E.z)),gl);}',
  // Somebody thin and far too tall.
  'float body(vec2 p){float s=length(p-vec2(.03,3.12))-.2;s=min(s,length(vec2(p.x,p.y-clamp(p.y,1.7,2.75)))-.2-.1*smoothstep(1.7,2.7,p.y));p.x=abs(p.x);',
  ' s=min(s,length(vec2(p.x-.3-.05*(2.6-p.y),p.y-clamp(p.y,1.05,2.62)))-.055);return min(s,length(vec2(p.x-.12,p.y-clamp(p.y,.05,1.8)))-.085);}',
  'void main(){',
  ' vec2 f=gl_FragCoord.xy,u=(f*2.-R)/R.y,k=f/R;',
  ' if(Z>0.){float r=floor(k.y*26.+T*3.),j=floor(T*6.);u.x+=(h1(vec2(r,j))-.5)*Z*Z*1.5;u.y+=(h1(vec2(j,3.))-.5)*Z*Z*.6;if(h1(floor(k*vec2(9.,16.))+j)<Z*.22)u=floor(u*14.)/14.;}',
  ' u*=V.w*(1.+.05*dot(u,u));u=mat2(cos(V.z),-sin(V.z),sin(V.z),cos(V.z))*u;',
  ' vec3 d=normalize(vec3(u.x,u.y,1.));float a=cos(V.y),b=sin(V.y);d=vec3(d.x,d.y*a+d.z*b,d.z*a-d.y*b);a=cos(V.x);b=sin(V.x);d=vec3(d.x*a+d.z*b,d.y,d.z*a-d.x*b);',
  ' trace(C,d);float t=ht;vec4 s=shade(C,d);vec3 c=s.rgb;',
  ' if(hk<.5&&s.a>0.){vec3 p=C+d*t,n=vec3(0,1,0);',
  '  if(L>2.5&&L<3.5)n.xz+=.05*vec2(ns(p.xz*3.+T)-ns(p.xz*3.-T+8.),ns(p.xz*3.3-T*1.1)-ns(p.xz*3.1+T+2.));else n.xz+=.02*(vec2(ns(p.xz*9.),ns(p.xz*9.+5.))-.5);',
  '  vec3 r=reflect(d,normalize(n));p.y+=.001;float fr=s.a*(.12+.88*pow(1.-max(0.,-d.y),3.))*exp(-t*E.z);trace(p,r);c=mix(c,shade(p,r).rgb,fr);}',
  ' if(G.z>0.){vec2 e=G.xy-C.xz;float l=length(e);e/=l;float q=dot(d.xz,e);if(q>.05){float z=l/q;if(z<t){vec3 p=C+d*z;float x=dot(p.xz-G.xy,vec2(e.y,-e.x));c=mix(c,vec3(.004),G.z*smoothstep(.03,-.03,body(vec2(x,p.y))));}}}',
  // Camcorder: exposure, edges, grain.
  ' c=1.-exp(-c*1.75);c=pow(c,vec3(.88));c*=1.-.3*dot(k-.5,k-.5)*2.4;c+=(h1(f+fract(T)*311.)-.5)*.055;',
  ' if(Z>0.){float r=h1(vec2(floor(k.y*40.),floor(T*5.)));c=mix(c,c.brg*1.5,step(r,Z*.4));c+=Z*Z*.1*step(.93,r);}',
  ' gl_FragColor=vec4(c,1.);}'
].join('\n');

/* The picture is gone: hand the graphics card back now instead of waiting for the browser to tidy up. */
VIZ.end = function (S) {
  var x = S.gl && S.gl.getExtension('WEBGL_lose_context');
  if (x) x.loseContext();
};

function setup(S) {
  var c = S.view = document.createElement('canvas'), gl = S.gl = c.getContext('webgl', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true });
  S.map = new Uint8Array(MAP * MAP * 4); S.lit = new Uint8Array(MAP * MAP * 4);
  if (!gl) return;
  c.addEventListener('webglcontextlost', function (e) { e.preventDefault(); S.gl = null; });
  c.addEventListener('webglcontextrestored', function () { S.gl = gl; build(S); });
  build(S);
}
function build(S) {
  var gl = S.gl, prog = gl.createProgram(), names = ['M', 'Q', 'R', 'C', 'W', 'V', 'G', 'E', 'T', 'L', 'Z', 'B'];
  [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(prog, o); });
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { S.gl = null; return; }
  gl.useProgram(prog);
  S.u = {}; names.forEach(function (n) { S.u[n] = gl.getUniformLocation(prog, n); });
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
  S.tex = [gl.NEAREST, gl.LINEAR].map(function (f, i) {
    var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    return t;
  });
  gl.uniform1i(S.u.M, 0); gl.uniform1i(S.u.Q, 1);
  S.fresh = true;
}
function render(S) {
  var gl = S.gl, u = S.u, v = LEVELS[S.level], k = S.W / S.H, wall = S.rgb(S.level / 5), t = S.t, c = S.view;
  var room = (S.preview ? 1.3e5 : 6e5) * S.scale * S.scale, w = Math.min(S.g.canvas.width, Math.sqrt(room * k)) | 0, h = w / k | 0;
  if (Math.abs(c.width - w) > 1 || Math.abs(c.height - h) > 1) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
  if (S.fresh) { S.fresh = false; [S.map, S.lit].forEach(function (d, i) { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MAP, MAP, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); }); }
  // Failing lamps stutter. With reduced motion, or in the strobe after a tap, changes stay slow enough to be gentle on the eyes.
  var n = Math.sin(t * 2.1) + Math.sin(t * 3.7 + 1) + Math.sin(t * 9.3 + 2) * 0.6, failing = S.calm ? 0.8 : clamp(0.62 + n * 0.5, 0.06, 1), light = 1, s = S.dark;
  if (s > 0) light = s > 1.35 ? 0.015 : S.calm ? 1 - s / 1.35 : s > 1 ? 0.5 : s > 0.72 ? 0.03 : s > 0.4 ? 0.65 : s > 0.2 ? 0.05 : 1 - s;
  var red = S.level === 5 && !S.calm ? 0.72 + 0.28 * Math.sin(t * 2.6) : 1, bob = S.calm ? 0 : S.bob || 0;
  gl.uniform2f(u.R, c.width, c.height);
  gl.uniform3f(u.C, S.x, 2.32 + Math.abs(bob) * 0.09, S.z);
  gl.uniform3f(u.W, wall[0] / 255, wall[1] / 255, wall[2] / 255);
  gl.uniform4f(u.V, S.yaw + S.look[0], S.look[1] - 0.03, bob * 0.008 + Math.sin(t * 0.4) * 0.006, clamp(0.68 + (1 - k) * 0.5, 0.68, 1.02));
  gl.uniform4f(u.G, S.figure ? S.figure[0] : 0, S.figure ? S.figure[1] : 0, S.figure && s > 0.2 && s < 1.35 ? 1 : 0, 0);
  gl.uniform4f(u.E, v.height, v.lintel, v.fog, light * red);
  gl.uniform1f(u.T, t % 600); gl.uniform1f(u.L, S.level); gl.uniform1f(u.Z, S.calm ? 0 : S.glitch); gl.uniform1f(u.B, failing);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function overlay(S) {
  var g = S.g, W = S.W, H = S.H, U = Math.min(W, H), a = clamp(Math.min(S.label * 3, 3 - S.label), 0, 1), i;
  if (a > 0) {
    g.font = '700 ' + Math.round(clamp(U * 0.06, 20, 46)) + 'px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,' + (a * 0.55).toFixed(2) + ')'; g.fillText(LEVELS[S.level].name, W / 2 + 2, H * 0.24 + 2);
    g.fillStyle = 'rgba(255,255,240,' + (a * 0.92).toFixed(2) + ')'; g.fillText(LEVELS[S.level].name, W / 2, H * 0.24);
  }
  // Four arrows. Tapping beside them walks too.
  S.hintA = (S.hintA === undefined ? 1 : S.hintA) + ((S.hint ? 1 : 0) - (S.hintA === undefined ? 1 : S.hintA)) * 0.08;
  if (S.hintA < 0.02) return;
  var r = dial(S), q = r * 0.2, beat = Math.floor(S.t * 1.6) % 4;
  g.lineCap = g.lineJoin = 'round';
  for (i = 0; i < 4; i++) {
    g.save(); g.translate(W / 2, H * 0.46); g.rotate(i * Math.PI / 2); g.translate(0, -r - (beat === i ? r * 0.12 : 0));
    g.beginPath(); g.moveTo(-q, q * 0.6); g.lineTo(0, -q * 0.4); g.lineTo(q, q * 0.6);
    g.strokeStyle = 'rgba(0,0,0,' + (0.4 * S.hintA).toFixed(2) + ')'; g.lineWidth = 7; g.stroke();
    g.strokeStyle = 'rgba(255,255,240,' + ((beat === i ? 0.95 : 0.5) * S.hintA).toFixed(2) + ')'; g.lineWidth = 3.5; g.stroke(); g.restore();
  }
}

function start() {
  document.querySelectorAll('[data-si-viz="backrooms"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.backrooms = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
