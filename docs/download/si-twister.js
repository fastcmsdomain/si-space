/*! SI Space: Twister. https://space.silabsdigital.com
   Copyright (c) 2026 SI Labs Digital. MIT License: https://space.silabsdigital.com/LICENSE.txt
   <div data-si-viz="twister" style="height:100vh"></div>
   <script src="si-twister.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent",
   data-sound for a sound button, data-space="off" for no galaxy behind it.
   Up to five fingers play it. One finger swiping up or down still scrolls the page, unless you set touch-action: none.
   From code: SiViz.twister.mount(element, { colors, bg }) returns { sound, set, point, pause, play, destroy }. */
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
/* Twister: every finger is a tornado loose on the prairie, and it takes everything: cows, houses, cars, hay and one garden gnome. */
var VIZ = {
  multi: true,
  colors: ['#14202A', '#33564F', '#93A84F', '#F2CF6B', '#D8432F'],
  bg: '#33564F',
  flat: true,
  glow: 0.1,

  // Storm ambient, 58 beats a minute: low bowed chords, wind that follows the funnels, and a far-off bell. The cows are real enough.
  chords: [[65.4, 98, 155.6, 233.1], [58.3, 87.3, 146.8, 220], [51.9, 103.8, 155.6, 196], [77.8, 116.5, 146.8, 233.1]],
  sound: {
    bpm: 58,
    drone: { notes: [32.7, 49, 65.4], cut: 170, open: 9, gain: 0.24, q: 3, wind: 0.34 },
    step: function (A, S, n, w) {
      var c = VIZ.chords[(n >> 4) % 4], s = n % 16, L = S.level;
      if (s === 0) A.chord(c, { cut: 340 + S.energy * 900, cutTo: 220, attack: 1.5, decay: 4, gain: 0.06, wait: w, hall: 1, dry: 0.5, fat: 12 });
      if (L > 1.7 && s % 8 === 0) A.tone(c[0], { type: 'triangle', attack: 0.04, decay: 1.6, gain: 0.45, wait: w, hall: 0.2 });
      if (L > 2.5 && (s === 6 || s === 14)) A.tone(c[3] * 2, { to: c[2] * 2, type: 'sine', attack: 0.4, decay: 1.8, gain: 0.07, wait: w, pan: s > 8 ? 0.6 : -0.6, hall: 1, echo: 0.5 });
      if (L > 3.4 && [0, 3, 8, 10, 11].indexOf(s) >= 0) A.tone(95, { to: 48, attack: 0.002, decay: 0.3, gain: s ? 0.28 : 0.5, wait: w, hall: 0.6 });
      if (L > 4.3 && s % 2) A.noise({ filter: 'bandpass', cut: 2600, q: 5, attack: 0.02, decay: 0.05, gain: 0.12, wait: w, pan: Math.sin(n * 2), hall: 0.3 });
    },
    tap: function (A, S, pan) {
      A.noise({ filter: 'highpass', cut: 2400, attack: 0.001, decay: 0.07, gain: 0.6, pan: pan, hall: 0.5 });
      A.noise({ cut: 900, cutTo: 70, attack: 0.02, decay: 2.6, gain: 0.95, wait: 0.05, pan: pan, hall: 0.9 }); A.tone(70, { to: 28, attack: 0.01, decay: 1.4, gain: 0.6, wait: 0.05, hall: 0.4 });
    },
    burst: function (A, S, k) {
      A.noise({ filter: 'bandpass', cut: 200, cutTo: 2600, q: 0.8, attack: 0.25, decay: 1.1, gain: 0.55 * k, hall: 0.6 }); A.tone(60, { to: 26, attack: 0.01, decay: 1.8, gain: 0.8 * k, hall: 0.4 });
      for (var i = 0; i < 7; i++) A.noise({ filter: 'bandpass', cut: rand(500, 3800), q: 4, attack: 0.001, decay: 0.09, gain: 0.35 * k, wait: 0.5 + rand(0, 1), pan: rand(-0.9, 0.9), hall: 0.4 });
      VIZ.moo(S, 0, 0.8);
    },
    live: function (A, S) { A.shape(0.15 + S.energy * 0.45 + S.grip * 0.4, 1 + S.energy * 0.12 + S.grip * 0.25); }
  },
  moo: function (S, pan, v) {
    if (!S.snd || S.p.auto || S.t - (S.mooed || -9) < 1.1) return; S.mooed = S.t;
    var hz = rand(120, 175), len = rand(0.7, 1.1); [[480, 1], [1050, 0.45]].forEach(function (q) { S.snd.tone(hz, { to: hz * 0.72, type: 'sawtooth', filter: 'bandpass', cut: q[0] * 0.6, cutTo: q[0], q: 5, attack: 0.14, decay: len, gain: 0.5 * q[1] * v, pan: pan, hall: 0.5, echo: 0.25 }); });
  },

  /* The things, drawn standing on the point 0,0, about one unit tall. */
  things: {
    cow: function (g, r) { r('#F6F1E7'); g.fillRect(-0.55, -0.72, 0.95, 0.42); g.fillRect(-0.5, -0.35, 0.11, 0.35); g.fillRect(-0.3, -0.35, 0.11, 0.35); g.fillRect(0.12, -0.35, 0.11, 0.35); g.fillRect(0.28, -0.35, 0.11, 0.35); g.fillRect(0.34, -0.92, 0.32, 0.27); r('#2A2320'); g.fillRect(-0.38, -0.72, 0.24, 0.2); g.fillRect(0, -0.58, 0.2, 0.28); g.fillRect(0.3, -0.97, 0.1, 0.09); g.fillRect(0.5, -0.87, 0.05, 0.06); r('#F0A3A0'); g.fillRect(0.54, -0.78, 0.14, 0.13); g.fillRect(-0.12, -0.31, 0.14, 0.08); },
    house: function (g, r) { r('#EFE3C6'); g.fillRect(-0.7, -0.95, 1.4, 0.95); r('#7A2A22'); g.beginPath(); g.moveTo(-0.86, -0.9); g.lineTo(0, -1.6); g.lineTo(0.86, -0.9); g.fill(); g.fillRect(0.32, -1.6, 0.17, 0.42); r('#3B4A55'); g.fillRect(-0.13, -0.5, 0.28, 0.5); r('#FFDF7E'); g.fillRect(-0.54, -0.7, 0.26, 0.26); g.fillRect(0.3, -0.7, 0.26, 0.26); },
    barn: function (g, r) { r('#A8321F'); g.beginPath(); g.moveTo(-0.95, 0); g.lineTo(-0.95, -0.9); g.lineTo(-0.6, -1.4); g.lineTo(0, -1.65); g.lineTo(0.6, -1.4); g.lineTo(0.95, -0.9); g.lineTo(0.95, 0); g.fill(); g.strokeStyle = '#F4EBDD'; g.lineWidth = 0.07; g.strokeRect(-0.35, -0.75, 0.7, 0.75); g.beginPath(); g.moveTo(-0.35, -0.75); g.lineTo(0.35, 0); g.moveTo(0.35, -0.75); g.lineTo(-0.35, 0); g.stroke(); r('#2A1512'); g.fillRect(-0.16, -1.25, 0.32, 0.27); },
    car: function (g, r) { r('#2F7FB8'); g.beginPath(); g.moveTo(-0.8, -0.16); g.lineTo(-0.8, -0.45); g.lineTo(-0.48, -0.5); g.lineTo(-0.28, -0.8); g.lineTo(0.28, -0.8); g.lineTo(0.5, -0.48); g.lineTo(0.8, -0.42); g.lineTo(0.8, -0.16); g.fill(); r('#D9EEF2'); g.fillRect(-0.24, -0.72, 0.22, 0.23); g.fillRect(0.05, -0.72, 0.22, 0.23); r('#1C1B1F'); g.beginPath(); g.arc(-0.45, -0.15, 0.17, 0, TAU); g.arc(0.45, -0.15, 0.17, 0, TAU); g.fill(); },
    tree: function (g, r) { r('#4A3423'); g.fillRect(-0.09, -0.6, 0.18, 0.6); r('#2F5E34'); g.beginPath(); g.arc(-0.27, -0.85, 0.34, 0, TAU); g.arc(0.27, -0.9, 0.36, 0, TAU); g.arc(0, -1.2, 0.4, 0, TAU); g.fill(); r('#4C8440'); g.beginPath(); g.arc(-0.08, -1.28, 0.22, 0, TAU); g.fill(); },
    hay: function (g, r) { r('#D9A93B'); g.beginPath(); g.arc(0, -0.36, 0.36, 0, TAU); g.fill(); g.strokeStyle = '#A87922'; g.lineWidth = 0.05; [0.12, 0.23].forEach(function (q) { g.beginPath(); g.arc(0, -0.36, q, 0.4, 5.6); g.stroke(); }); },
    sign: function (g, r) { r('#8C8F93'); g.fillRect(-0.04, -1, 0.08, 1); r('#F2C230'); g.beginPath(); g.moveTo(0, -1.35); g.lineTo(0.33, -1.02); g.lineTo(0, -0.69); g.lineTo(-0.33, -1.02); g.fill(); r('#1C1B1F'); g.fillRect(-0.04, -1.2, 0.08, 0.22); g.fillRect(-0.04, -0.92, 0.08, 0.08); },
    gnome: function (g, r) { r('#2F62B0'); g.fillRect(-0.2, -0.42, 0.4, 0.42); r('#F1C7A2'); g.beginPath(); g.arc(0, -0.52, 0.17, 0, TAU); g.fill(); r('#FFFFFF'); g.beginPath(); g.moveTo(-0.17, -0.5); g.lineTo(0, -0.14); g.lineTo(0.17, -0.5); g.fill(); r('#D3281E'); g.beginPath(); g.moveTo(-0.21, -0.58); g.lineTo(0.02, -1.08); g.lineTo(0.21, -0.58); g.fill(); },
    chicken: function (g, r) { r('#FFFFFF'); g.beginPath(); g.ellipse(0, -0.28, 0.25, 0.18, 0, 0, TAU); g.arc(0.2, -0.5, 0.11, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-0.17, -0.3); g.lineTo(-0.4, -0.52); g.lineTo(-0.1, -0.42); g.fill(); r('#E2342B'); g.fillRect(0.15, -0.66, 0.12, 0.07); r('#F29A1F'); g.fillRect(0.3, -0.51, 0.1, 0.05); g.fillRect(-0.06, -0.12, 0.03, 0.12); g.fillRect(0.05, -0.12, 0.03, 0.12); }
  },
  order: ['cow', 'house', 'tree', 'hay', 'cow', 'car', 'chicken', 'barn', 'sign', 'cow', 'tree', 'gnome', 'chicken', 'hay', 'cow', 'house', 'tree', 'car', 'cow', 'sign'],
  tall: { cow: 0.075, house: 0.115, barn: 0.13, car: 0.085, tree: 0.105, hay: 0.07, sign: 0.075, gnome: 0.06, chicken: 0.065 },

  paint: function (S) {
    var W = S.W, H = S.H, c = S.land = document.createElement('canvas'), k = S.preview ? 1 : 1.5, g, f, i, j; c.width = W * k; c.height = H * k; g = c.getContext('2d'); g.scale(k, k);
    f = g.createLinearGradient(0, 0, 0, S.floor); f.addColorStop(0, S.col(0, 1)); f.addColorStop(0.42, S.col(0.25, 1)); f.addColorStop(0.8, S.col(0.5, 1)); f.addColorStop(1, S.col(0.75, 1, 0.15)); g.fillStyle = f; g.fillRect(0, 0, W, S.floor + 1);
    // Hills far away, then a field whose furrows run to one point.
    for (j = 0; j < 2; j++) { g.fillStyle = S.col(0.36 - j * 0.12, 1); g.beginPath(); g.moveTo(0, S.floor + 2); for (i = 0; i <= 40; i++) g.lineTo(i / 40 * W, S.floor - H * (0.035 - j * 0.014) * (1 + Math.sin(i * 0.4 + j * 3) + 0.5 * Math.sin(i * 1.1 + j))); g.lineTo(W, S.floor + 2); g.fill(); }
    f = g.createLinearGradient(0, S.floor, 0, H); f.addColorStop(0, S.col(0.6, 1)); f.addColorStop(1, S.col(0.2, 1)); g.fillStyle = f; g.fillRect(0, S.floor, W, H - S.floor);
    for (i = -16; i < 17; i++) { g.fillStyle = S.col(0.25, 0.3); g.beginPath(); g.moveTo(W * 0.55 + i * 5, S.floor); g.lineTo(W * 0.55 + i * W * 0.11, H); g.lineTo(W * 0.55 + (i + 0.45) * W * 0.11, H); g.fill(); }
    g.fillStyle = S.col(0.04, 1); for (i = 0; i < 9; i++) { var x = (i + 0.5) / 9 * W; g.fillRect(x, S.floor - H * 0.045, 2, H * 0.05); g.fillRect(x - H * 0.009, S.floor - H * 0.041, H * 0.02, 1.5); if (i) { g.strokeStyle = S.col(0.04, 0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(x - W / 9, S.floor - H * 0.04); g.quadraticCurveTo(x - W / 18, S.floor - H * 0.025, x, S.floor - H * 0.04); g.stroke(); } }
    // One soft lump of cloud, stamped many times over the sky.
    S.lump = [0, 0.14, 0.3].map(function (tone) { var o = document.createElement('canvas'), q = o.getContext('2d'); o.width = o.height = 128; var v = q.createRadialGradient(64, 64, 0, 64, 64, 64); v.addColorStop(0, S.col(tone, 0.62)); v.addColorStop(0.55, S.col(tone, 0.4)); v.addColorStop(1, S.col(tone, 0)); q.fillStyle = v; q.fillRect(0, 0, 128, 128); return o; });
  },
  init: function (S) {
    S.unit = Math.min(S.W, S.H); S.floor = S.H * 0.7; VIZ.paint(S); S.bolts = []; S.flash = 0; S.funnels = []; S.stuff = []; S.big = Math.max(S.unit, S.W * 0.55);
    for (var i = 0, n = S.preview ? 16 : 34; i < n; i++) S.stuff.push(VIZ.drop(S, { type: VIZ.order[i % 20], n: rand(0, 99) }, (i + rand(0.1, 0.9)) / n * S.W));
    S.puffs = []; for (i = 0; i < (S.preview ? 26 : 54); i++) S.puffs.push({ x: Math.random(), y: rand(-0.04, 0.2), r: rand(0.12, 0.3), v: rand(0.01, 0.05), k: Math.random() * 3 | 0 });
    S.dirt = []; for (i = 0; i < (S.preview ? 70 : 210); i++) S.dirt.push({ u: Math.random(), a: rand(0, TAU), v: rand(3, 9), r: rand(0.7, 1.7), i: i % 5, up: rand(0.1, 0.5) });
  },
  drop: function (S, o, x) { o.x = x; o.deep = rand(0.06, 0.92); o.y = S.floor + (S.H - S.floor) * o.deep; o.home = o.y; o.mode = 0; o.a = 0; o.w = 0; o.k = 1; o.vx = o.vy = 0; o.face = Math.random() < 0.5 ? -1 : 1; return o; },
  tap: function (S, x, y) {
    var x0 = x + rand(-0.2, 0.2) * S.W, end = Math.max(y, S.floor + 8); if (S.flash < 0.05) S.flash = 0.45;   // quick taps must not turn into a strobe
     S.bolts.push({ p: boltPath(x0, S.H * 0.08, x, end, 0.16), q: boltPath(mix(x0, x, 0.5), S.H * 0.35, x + rand(-0.25, 0.25) * S.W, S.floor, 0.2), age: 0 }); if (S.bolts.length > 5) S.bolts.shift();
    S.stuff.forEach(function (o) { var d = Math.abs(o.x - x); if (o.mode === 0 && d < S.unit * 0.16) VIZ.toss(S, o, (o.x - x) * 3 + rand(-120, 120), -S.unit * rand(0.7, 1.5)); });
  },
  toss: function (S, o, vx, vy) { o.mode = 2; o.vx = vx; o.vy = vy; o.w = rand(-7, 7); if (o.type === 'cow') VIZ.moo(S, S.pan(o.x), 0.7); if (o.type === 'chicken' && S.snd && !S.p.auto) S.snd.tone(rand(700, 1000), { to: 1500, type: 'square', filter: 'bandpass', cut: 1800, q: 3, attack: 0.005, decay: 0.1, gain: 0.14, pan: S.pan(o.x), hall: 0.3, echo: 0.2 }); },
  burst: function (S, x, y, k) { S.flash = 0.6; S.stuff.forEach(function (o) { if (o.mode === 1) { VIZ.toss(S, o, Math.cos(o.th) * S.unit * rand(1, 3) * k, -S.unit * rand(0.2, 1.8) * k); o.near = rand(0.4, 1.6); } }); },

  /* The centre and radius of a funnel at height u: 0 on the ground, 1 in the clouds. */
  at: function (S, f, u) { var q = u * 11.99, i = q | 0, k = q - i, x = mix(f.x[i], f.x[Math.min(12, i + 1)], k); return [x, mix(f.y, S.H * -0.04, u), S.unit * f.on * f.size * (0.018 + 0.05 * u + 0.2 * u * u * u)]; },
  thing: function (S, o, x, y, size) {
    var g = S.g; g.save(); g.translate(x, y); if (o.a) { g.translate(0, -size * 0.4); g.rotate(o.a); g.translate(0, size * 0.4); } g.scale(size * o.face, size);
    VIZ.things[o.type](g, function (c) { g.fillStyle = c; }); g.restore();
  },

  frame: function (S, dt) {
    var g = S.g, W = S.W, H = S.H, U = S.unit, t = S.t, calm = S.calm ? 0.35 : 1, i, k, far = [], close = [];
    g.clearRect(0, 0, W, H); g.drawImage(S.land, 0, 0, W, H);

    // Funnels follow their fingers from the ground up, each higher piece a little late.
    S.f.forEach(function (f) {
      var o = S.funnels.filter(function (q) { return q.f === f; })[0]; if (!o) { o = { f: f, slot: f.slot, x: [], y: S.floor, on: 0, size: 1, n: rand(0, 99) }; for (i = 0; i < 13; i++) o.x.push(f.x); S.funnels.push(o); }
    });
    S.funnels = S.funnels.filter(function (o) {
      var f = o.f, alive = S.f.indexOf(f) >= 0, tx = mix(f.x, S.cx, S.grip * 0.92); o.on += ((alive && !f.gone ? 1 : 0) - o.on) * (1 - Math.exp(-dt * 3.2)); if (!alive && o.on < 0.03) return false;
      o.size += ((0.75 + 0.75 * clamp(1 - f.y / S.floor, 0, 1)) * (1 + S.grip * 1.1) - o.size) * (1 - Math.exp(-dt * 3)); o.y = S.floor + (H - S.floor) * (0.12 + 0.13 * o.slot);
      for (i = 0; i < 13; i++) { var want = i ? o.x[i - 1] + Math.sin(t * 1.6 * calm + i * 0.5 + o.n) * U * 0.011 * i : tx; o.x[i] += (want - o.x[i]) * (1 - Math.exp(-dt * (i ? 26 : 9))); }
      return true;
    });
    S.funnels.sort(function (a, b) { return a.y - b.y; });

    // What the wind does to the things.
    S.stuff.forEach(function (o) {
      var size = S.big * VIZ.tall[o.type] * (0.55 + 0.65 * o.deep), hit = null;
      if (o.mode !== 1) S.funnels.forEach(function (f) { if (f.on > 0.4 && Math.abs(f.x[0] - o.x) < U * 0.07 * f.size + size * 0.4 && o.y > S.floor - U * 0.3 && !(o.free > t)) hit = f; });
      if (hit) { o.mode = 1; o.fn = hit; o.u = clamp((o.y - hit.y) / (H * -0.04 - hit.y), 0, 0.5); o.th = o.x < hit.x[0] ? Math.PI : 0; o.w = rand(2, 6) * (Math.random() < 0.5 ? -1 : 1); o.lift = rand(0.12, 0.34); o.off = rand(1.1, 2); if (o.type === 'cow') VIZ.moo(S, S.pan(o.x), 0.6); }
      if (o.mode === 1) {
        var f = o.fn, c = VIZ.at(S, f, o.u), r = c[2] * o.off + U * 0.03; o.th += dt * calm * (3.2 + 0.35 * U / (r + U * 0.06)); o.u += o.lift * dt * calm * (1 - S.grip * 0.7); o.a += o.w * dt * calm;
        var x = c[0] + Math.cos(o.th) * r, y = c[1] + Math.sin(o.th) * r * 0.3; o.vx = (x - o.x) / dt; o.x = x; o.y = y; o.z = Math.sin(o.th);
        if (o.u > 0.86 || f.on < 0.25) { o.free = t + 1.2; VIZ.toss(S, o, clamp(o.vx, -U * 2, U * 2), rand(-0.5, 0.1) * U); o.near = 0; }
        (o.z > 0 ? close : far).push(o); return;
      }
      if (o.mode === 2) {
        o.vy += U * 1.9 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.w * dt; if (o.near) o.k = Math.min(3, o.k + o.near * dt * 1.3);
        if (o.x < -size) o.x = W + size; if (o.x > W + size) o.x = -size;
        if (o.y > o.home && o.vy > 0) {
          if (o.k > 1.25) { VIZ.drop(S, o, rand(0, W)); o.y = -size * 2; o.mode = 2; return; }   // flew past the viewer; another one falls from the sky
          if (S.snd && !S.p.auto && o.vy > U * 0.5 && S.t - (S.bump || 0) > 0.08) { S.bump = S.t; S.snd.tone(rand(90, 160), { to: 50, attack: 0.002, decay: 0.13, gain: 0.3, pan: S.pan(o.x), hall: 0.2 }); }
          o.y = o.home; o.vy *= -0.38; o.vx *= 0.55; o.w *= 0.5; if (Math.abs(o.vy) < U * 0.13) { o.mode = 0; o.vx = o.vy = 0; o.k = 1; }
        }
        close.push(o); return;
      }
      o.a *= Math.exp(-dt * 9); far.push(o);
    });
    far.sort(function (a, b) { return a.y - b.y; });
    var draw = function (o) {
      var size = S.big * VIZ.tall[o.type] * (0.55 + 0.65 * o.deep) * o.k, hop = 0, lean = 0;
      if (!o.mode) { var near = 0; S.funnels.forEach(function (f) { var d = f.x[0] - o.x; near += Math.exp(-Math.pow(d / (U * 0.24), 2)) * f.on * Math.sign(d); }); lean = near * 0.35 + Math.sin(t * 5 + o.n) * 0.02 * calm; hop = o.type === 'cow' || o.type === 'chicken' ? Math.abs(Math.sin(t * 6 + o.n)) * Math.abs(near) * size * 0.25 : 0; g.fillStyle = S.col(0, 0.35); g.beginPath(); g.ellipse(o.x, o.y, size * 0.7, size * 0.1, 0, 0, TAU); g.fill(); }
      var keep = o.a; o.a += lean; VIZ.thing(S, o, o.x, o.y - hop, size); o.a = keep;
    };
    far.forEach(draw);

    S.funnels.forEach(function (f) {
      // The body of the funnel, darker on one side, then rings of dust that turn around it.
      var left = [], right = [], n = 26, c; for (i = 0; i <= n; i++) { c = VIZ.at(S, f, i / n); var wob = 1 + 0.12 * Math.sin(i * 1.9 - t * 9 * calm + f.n); left.push([c[0] - c[2] * wob, c[1]]); right.push([c[0] + c[2] * wob, c[1]]); }
      var mid = VIZ.at(S, f, 0.6), shade = g.createLinearGradient(mid[0] - mid[2] * 1.6, 0, mid[0] + mid[2] * 1.6, 0); shade.addColorStop(0, S.col(0.45, 0.9)); shade.addColorStop(0.35, S.col(0.18, 0.92)); shade.addColorStop(1, S.col(0, 0.94));
      g.globalAlpha = Math.min(1, f.on * 1.3); g.fillStyle = shade; g.beginPath(); left.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); right.reverse().forEach(function (p) { g.lineTo(p[0], p[1]); }); g.fill();
      for (i = 0; i < 44; i++) {
        var u = (i / 44 + t * 0.05 * calm) % 1, a = t * calm * (9 - u * 5) + i * 2.4 + f.n; c = VIZ.at(S, f, u);
        g.strokeStyle = S.col(i % 3 ? 0.4 : 0.72, i % 3 ? 0.5 : 0.36); g.lineWidth = 1 + Math.min(c[2] * 0.08, U * 0.012); g.beginPath(); g.ellipse(c[0], c[1], c[2] * (1 + 0.16 * Math.sin(i * 7)), c[2] * 0.26, 0, a, a + 1.9); g.stroke();
      }
      // Dust boiling where it touches the ground.
      for (i = 0; i < 9; i++) { var q = (t * 0.9 * calm + i / 9) % 1, r = U * (0.05 + q * 0.09) * f.size, dx = Math.cos(i * 2.4 + t * 2) * U * 0.1 * f.size * q; g.globalAlpha = f.on * (1 - q); g.drawImage(S.lump[2], f.x[0] + dx - r, f.y - q * U * 0.07 - r * 0.7, r * 2, r * 1.4); }
      g.globalAlpha = 1;
    });
    if (S.funnels.length) S.dirt.forEach(function (d) {
      var f = S.funnels[d.i % S.funnels.length], c = VIZ.at(S, f, d.u), r = c[2] * d.r + U * 0.012; d.a += d.v * dt * calm; d.u += d.up * dt * calm; if (d.u > 1) d.u = 0;
      g.fillStyle = S.col(d.i % 2 ? 0.75 : 0.08, 0.85 * f.on); var s = U * 0.0045 * d.r; g.fillRect(c[0] + Math.cos(d.a) * r, c[1] + Math.sin(d.a) * r * 0.3, s * 2, s);
    });
    close.forEach(draw);

    // The ceiling of cloud, turning above it all.
    S.puffs.forEach(function (p) { p.x += p.v * dt * calm * (1 + S.energy * 3); if (p.x > 1.2) p.x = -0.2; var r = p.r * S.big * 0.75; g.drawImage(S.lump[p.k], p.x * W - r, p.y * H - r * 0.55, r * 2, r * 1.1); });
    S.flash *= Math.exp(-dt * 4); if (S.flash > 0.02) { g.fillStyle = 'rgba(255,250,225,' + (S.flash * 0.45 * calm).toFixed(3) + ')'; g.fillRect(0, 0, W, H); }
    S.bolts = S.bolts.filter(function (b) { b.age += dt; if (b.age > 0.55) return false; var a = 1 - b.age / 0.55; S.bolt(b.p, 0.75, a, U * 0.006); S.bolt(b.q, 0.75, a * 0.7, U * 0.003); return true; });
    g.strokeStyle = S.col(0.75, 0.16, 0.5); g.lineWidth = 1; g.beginPath(); for (i = 0; i < (S.preview ? 30 : 90); i++) { var rx = (i * 0.6180 * W + t * -W * 0.35) % (W * 1.2), ry = (i * 0.377 * H + t * H * 1.9) % (H * 1.1); if (rx < 0) rx += W * 1.2; g.moveTo(rx, ry); g.lineTo(rx - 7, ry + 30); } g.stroke();
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="twister"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.twister = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
