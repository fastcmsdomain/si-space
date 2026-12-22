/* SI Space: Warp. https://silabsdigital.com
   <div data-si-viz="warp" style="height:100vh"></div>
   <script src="si-warp.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent".
   From code: SiViz.warp.mount(element, { colors, bg }) returns { set, pause, play, destroy }. */
(function () {
'use strict';
/* SI Space core: canvas, glow, pointer and lifecycle shared by every visualisation.
   scripts/build.mjs wraps this file and one file from src/viz/ into a single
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

  var colors = [], bg = null, quality = 1;

  var S = {
    g: g, W: 0, H: 0, t: 0, preview: preview, calm: reduce.matches,
    // Pointer: x/y are eased, tx/ty the target, vx/vy speed in px/s, power 0..1. "auto" means nobody is touching it.
    p: { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, power: 0, auto: true },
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
  }
  setColors(options.colors || data.colors);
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
  function compose() {
    var w = canvas.width, h = canvas.height;
    out.globalCompositeOperation = 'source-over';
    out.clearRect(0, 0, w, h);
    if (bg !== 'transparent') { out.fillStyle = bg; out.fillRect(0, 0, w, h); }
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
    out.globalAlpha = 0.75;
    out.drawImage(blur[0].c, 0, 0, w, h);
    out.globalAlpha = 1;
  }

  var autoSeed = rand(0, 100), nextAuto = 1.2;

  function advance(dt) {
    var p = S.p;
    S.t += dt;
    if (p.auto) {
      // Nobody is here: a slow figure of eight keeps the picture alive.
      var a = S.t * 0.55 + autoSeed;
      p.tx = S.W * (0.5 + 0.34 * Math.sin(a)); p.ty = S.H * (0.5 + 0.28 * Math.sin(a * 1.7 + 1));
      if (S.t > nextAuto) {
        nextAuto = S.t + rand(3.5, 6);
        VIZ.tap(S, p.x, p.y);
      }
    }
    var ox = p.x, oy = p.y, k = 1 - Math.exp(-dt * (p.auto ? 3 : 16));
    p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k;
    p.vx = (p.x - ox) / dt; p.vy = (p.y - oy) / dt;
    p.power += ((p.auto ? 0.6 : 1) - p.power) * (1 - Math.exp(-dt * 5));
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    VIZ.frame(S, dt);
  }

  /* ---- loop: runs only while on screen, and in short bursts when the visitor prefers less motion ---- */
  var raf = 0, last = 0, seen = false, paused = false, burst = 0, slow = 0, frames = 0;

  function tick(now) {
    raf = 0;
    var gap = (now - last) / 1000;
    last = now;
    advance(clamp(gap, 0.001, 0.034));
    compose();
    // Slow device: drop the resolution once or twice rather than the frame rate.
    if (gap < 0.25) { frames++; if (gap > 0.026) slow++; }
    if (frames >= 90) {
      if (slow > 55 && quality > 0.5) { quality *= 0.72; resize(); }
      frames = slow = 0;
    }
    play();
  }
  function play() {
    var go = seen && !paused && !document.hidden && S.W && (!S.calm || performance.now() < burst);
    if (go && !raf) {
      if (performance.now() - last > 100) last = performance.now() - 16;
      raf = requestAnimationFrame(tick);
    } else if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  function still() {
    // A composed frame for visitors who prefer reduced motion, and for a resize while paused.
    if (!S.W || raf || !(S.calm || paused)) return;
    for (var i = 0; i < 80; i++) advance(0.016);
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
    leave = setTimeout(function () { S.p.auto = true; }, ms);
  }
  function move(x, y) {
    if (!seen) return;
    var q = at(x, y), p = S.p;
    if (!q) { if (!p.auto) release(250); return; }
    clearTimeout(leave);
    if (p.auto) { p.x = q.x; p.y = q.y; p.auto = false; }
    p.tx = q.x; p.ty = q.y;
    if (S.calm) wake();
  }
  function press(x, y, target) {
    if (!seen || paused || (target && target.closest && target.closest('a,button,input,select,textarea,label'))) return;
    var q = at(x, y);
    if (!q) return;
    move(x, y);
    VIZ.tap(S, q.x, q.y);
  }
  // Touch has its own passive listeners: they keep reporting while the page scrolls, pointer events do not.
  var listeners = [
    [window, 'pointermove', function (e) { if (e.pointerType !== 'touch') move(e.clientX, e.clientY); }],
    [window, 'pointerdown', function (e) { if (e.pointerType !== 'touch' && e.button === 0) press(e.clientX, e.clientY, e.target); }],
    [document.documentElement, 'pointerleave', function () { release(250); }],
    [window, 'touchstart', function (e) { var t = e.changedTouches[0]; move(t.clientX, t.clientY); press(t.clientX, t.clientY, e.target); }],
    [window, 'touchmove', function (e) { var t = e.changedTouches[0]; move(t.clientX, t.clientY); }],
    [window, 'touchend', function () { release(900); }],
    [window, 'touchcancel', function () { release(900); }],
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
    pause: function () { paused = true; play(); },
    play: function () { paused = false; play(); },
    set: function (o) {
      if (o.colors) setColors(o.colors);
      if (o.bg) bg = o.bg;
      if (!raf) { advance(0.016); compose(); }
    },
    destroy: function () {
      paused = true; play();
      clearTimeout(leave);
      ro.disconnect(); io.disconnect();
      if (reduce.removeEventListener) reduce.removeEventListener('change', onReduce);
      listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
      canvas.remove();
      delete host.__siViz;
    }
  };
  host.__siViz = api;
  return api;
}

/* Warp: a tunnel of square gates. The pointer steers, a tap fires the engines. */
var VIZ = {
  colors: ['#FF1F4B', '#FF5A1F', '#FFB01F'],
  bg: '#170308',

  init: function (S) {
    var i;
    S.gates = []; S.stars = []; S.bolts = []; S.next = 0; S.speed = 0.16; S.boost = 0; S.turn = 0;
    S.vx = S.W / 2; S.vy = S.H / 2;
    for (i = 0; i < 22; i++) S.gates.push({ z: (i + 0.5) / 22, id: i });
    for (i = 0; i < (S.preview ? 50 : 110); i++) S.stars.push({ a: rand(0, TAU), r: rand(0.25, 1.4), z: Math.random() });
  },

  tap: function (S) { S.boost = 1; },

  // z runs from 1 (far) to 0 (at the glass).
  place: function (S, z) {
    var s = 0.09 / (z + 0.055), far = smooth(z * 1.15);
    return { s: s, x: mix(S.W / 2, S.vx, far), y: mix(S.H / 2, S.vy, far), rot: S.turn + z * 2.1 };
  },
  corner: function (q, unit, i) {
    var a = q.rot + Math.PI / 4 + i * Math.PI / 2, r = unit * q.s;
    return [q.x + Math.cos(a) * r, q.y + Math.sin(a) * r];
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, unit = Math.hypot(S.W, S.H) * 0.62, i;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    S.boost *= Math.exp(-dt * 1.3);
    var pace = (S.calm ? 0.35 : 1) * (0.13 + S.boost * 0.75);
    S.speed += (pace - S.speed) * (1 - Math.exp(-dt * 5));
    S.turn += dt * (0.12 + S.boost * 0.9) + p.vx * dt * 0.00035;
    var e = 1 - Math.exp(-dt * 5);
    S.vx += (mix(S.W / 2, p.x, 0.85) - S.vx) * e; S.vy += (mix(S.H / 2, p.y, 0.85) - S.vy) * e;

    var core = g.createRadialGradient(S.vx, S.vy, 0, S.vx, S.vy, unit * 0.3);
    core.addColorStop(0, S.col(1, 0.6 + S.boost * 0.4, 0.5)); core.addColorStop(0.09, S.col(0.7, 0.4 + S.boost * 0.2)); core.addColorStop(0.3, S.col(0.3, 0.16)); core.addColorStop(1, S.col(0, 0));
    g.fillStyle = core; g.fillRect(0, 0, S.W, S.H);

    g.lineCap = 'round';
    S.stars.forEach(function (s) {
      s.z -= S.speed * dt * 1.5;
      if (s.z < 0) { s.z += 1; s.a = rand(0, TAU); }
      var q = VIZ.place(S, s.z), w = VIZ.place(S, Math.min(1, s.z + 0.012 + S.speed * 0.13));
      g.strokeStyle = S.col(1 - s.z * 0.6, (1 - s.z) * 0.8); g.lineWidth = Math.min(3, 0.5 + q.s * 0.9);
      g.beginPath();
      g.moveTo(S.vx + Math.cos(s.a + S.turn) * unit * s.r * q.s, S.vy + Math.sin(s.a + S.turn) * unit * s.r * q.s);
      g.lineTo(S.vx + Math.cos(s.a + S.turn) * unit * s.r * w.s, S.vy + Math.sin(s.a + S.turn) * unit * s.r * w.s);
      g.stroke();
    });

    g.lineJoin = 'round';
    S.gates.forEach(function (t) {
      t.z -= S.speed * dt;
      if (t.z < 0) t.z += 1;
      var q = VIZ.place(S, t.z), fade = smooth((1 - t.z) * 3) * smooth(t.z * 14 + 0.15), major = t.id % 4 === 0;
      g.beginPath();
      for (i = 0; i < 4; i++) { var c = VIZ.corner(q, unit, i); g.lineTo(c[0], c[1]); }
      g.closePath();
      g.strokeStyle = S.col(1 - t.z, fade * (major ? 0.95 : 0.5)); g.lineWidth = clamp(q.s * (major ? 5 : 2.6), 0.8, 9); g.stroke();
      if (major) { g.strokeStyle = S.col(1, fade * 0.9, 0.7); g.lineWidth = clamp(q.s * 1.5, 0.6, 2.6); g.stroke(); }
    });

    // Lightning runs down the corners of the tunnel, from gate to gate.
    S.next -= dt;
    if (S.next <= 0) {
      S.next = 0.075; S.bolts = [];
      var count = Math.round((S.preview ? 2 : 3) + S.boost * 6);
      for (i = 0; i < count; i++) {
        var z = rand(0.05, 0.6), k = Math.random() * 4 | 0;
        var a = VIZ.corner(VIZ.place(S, z), unit, k), b = VIZ.corner(VIZ.place(S, z + rand(0.1, 0.3)), unit, k + (Math.random() < 0.3 ? 1 : 0));
        S.bolts.push({ pts: boltPath(a[0], a[1], b[0], b[1], 0.16), tone: rand(0.5, 1), w: clamp(0.35 / z, 0.8, 2.4) });
      }
    }
    S.bolts.forEach(function (b) { S.bolt(b.pts, b.tone, 0.85, b.w); });
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="warp"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.warp = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
