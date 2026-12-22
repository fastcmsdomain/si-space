/* SI Space: Storm. https://silabsdigital.com
   <div data-si-viz="storm" style="height:100vh"></div>
   <script src="si-storm.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent".
   From code: SiViz.storm.mount(element, { colors, bg }) returns { set, pause, play, destroy }. */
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

/* Storm: a field of conductors. Lightning jumps from the nearest ones to the pointer; a tap calls a strike from the sky. */
var VIZ = {
  colors: ['#2F5BFF', '#38C6FF', '#A6F6FF'],
  bg: '#03071c',

  init: function (S) {
    var pitch = S.preview ? 34 : clamp(S.W / 26, 34, 54);
    var cols = Math.ceil(S.W / pitch), rows = Math.ceil(S.H / pitch);
    var ox = (S.W - (cols - 1) * pitch) / 2, oy = (S.H - (rows - 1) * pitch) / 2;
    S.pitch = pitch;
    S.nodes = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      S.nodes.push({ x: ox + c * pitch, y: oy + r * pitch, heat: 0 });
    }
    S.reach = clamp(Math.min(S.W, S.H) * 0.42, 110, 300);
    S.arcs = []; S.strikes = []; S.rings = []; S.sparks = [];
    S.nextArc = 0; S.flash = 0; S.lastFlash = -9;
  },

  tap: function (S, x, y) {
    var top = x + rand(-0.22, 0.22) * S.W, pts = boltPath(top, -20, x, y, 0.16);
    var forks = [];
    for (var i = 0; i < 6; i++) {
      var k = 2 * Math.floor(rand(0.15, 0.85) * pts.length / 2), len = rand(0.12, 0.34) * S.H, a = Math.PI / 2 + rand(-1.1, 1.1);
      forks.push(boltPath(pts[k], pts[k + 1], pts[k] + Math.cos(a) * len, pts[k + 1] + Math.sin(a) * len, 0.22));
    }
    S.strikes.push({ pts: pts, forks: forks, age: 0 });
    S.rings.push({ x: x, y: y, age: 0 });
    for (i = 0; i < 26; i++) {
      var b = rand(0, TAU), v = rand(80, 460);
      S.sparks.push({ x: x, y: y, vx: Math.cos(b) * v, vy: Math.sin(b) * v - 90, age: 0, life: rand(0.35, 0.95) });
    }
    // The sky lights up at most twice a second, well under the limit for photosensitive viewers.
    if (!S.calm && S.t - S.lastFlash > 0.5) { S.flash = 1; S.lastFlash = S.t; }
    if (S.strikes.length > 4) S.strikes.shift();
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, i;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';

    if (S.flash > 0.01) {
      var sky = g.createLinearGradient(0, 0, 0, S.H);
      sky.addColorStop(0, S.col(0.3, 0.2 * S.flash)); sky.addColorStop(1, S.col(0, 0));
      g.fillStyle = sky; g.fillRect(0, 0, S.W, S.H);
      S.flash *= Math.exp(-dt * 6);
    }

    // Arcs are redrawn along a new path about 14 times a second: that is what makes them crackle.
    S.nextArc -= dt;
    if (S.nextArc <= 0) {
      S.nextArc = 0.07;
      S.arcs = [];
      var near = S.nodes.filter(function (n) { var d = Math.hypot(n.x - p.x, n.y - p.y); return d < S.reach && d > S.pitch; });
      var count = Math.min(near.length, Math.round((S.preview ? 5 : 8) * p.power));
      for (i = 0; i < count; i++) {
        var n = near[Math.floor(Math.random() * near.length)];
        n.heat = 1;
        S.arcs.push({ pts: boltPath(p.x, p.y, n.x, n.y, 0.2), tone: rand(0.1, 1), w: rand(0.7, 1.9) });
        // Some arcs hop on to a neighbour.
        if (Math.random() < 0.55) {
          var m = S.nodes[Math.floor(Math.random() * S.nodes.length)];
          if (Math.hypot(m.x - n.x, m.y - n.y) < S.reach * 0.7) { m.heat = 1; S.arcs.push({ pts: boltPath(n.x, n.y, m.x, m.y, 0.24), tone: rand(0, 0.6), w: 0.8 }); }
        }
      }
    }

    for (i = 0; i < S.nodes.length; i++) {
      var q = S.nodes[i];
      var lit = smooth(1 - Math.hypot(q.x - p.x, q.y - p.y) / S.reach) * p.power;
      S.rings.forEach(function (r) {
        var d = Math.hypot(q.x - r.x, q.y - r.y);
        var band = smooth(1 - Math.abs(d - r.age * 900) / 70) * (1 - r.age);
        if (band > q.heat) q.heat = band;
      });
      q.heat *= Math.exp(-dt * 4);
      var h = Math.max(lit * 0.6, q.heat), s = 1.3 + h * 3.2;
      g.fillStyle = S.col(0.15 + h * 0.85, 0.24 + h * 0.76);
      g.beginPath();
      g.moveTo(q.x, q.y - s * 1.5); g.lineTo(q.x + s, q.y); g.lineTo(q.x, q.y + s * 1.5); g.lineTo(q.x - s, q.y);
      g.fill();
    }

    S.arcs.forEach(function (a) { S.bolt(a.pts, a.tone, 0.9 * p.power, a.w); });

    var r0 = 5 + Math.sin(S.t * 20) * 1.2;
    g.fillStyle = S.col(1, 0.95 * p.power, 0.6);
    g.beginPath(); g.arc(p.x, p.y, r0, 0, TAU); g.fill();

    S.strikes = S.strikes.filter(function (s) {
      s.age += dt;
      var a = Math.pow(1 - s.age / 0.75, 1.6);
      if (!(a > 0)) return false;
      S.bolt(s.pts, 0.55, a, 3.4 * a + 0.6);
      s.forks.forEach(function (f) { S.bolt(f, 0.2, a * 0.8, 1.3); });
      return true;
    });
    S.rings = S.rings.filter(function (r) { r.age += dt; return r.age < 1; });

    g.lineCap = 'round';
    S.sparks = S.sparks.filter(function (s) {
      s.age += dt;
      if (s.age > s.life) return false;
      s.vy += 620 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      g.strokeStyle = S.col(1, 1 - s.age / s.life); g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); g.stroke();
      return true;
    });
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="storm"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.storm = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
