/* SI Space: Hive. https://silabsdigital.com
   <div data-si-viz="hive" style="height:100vh"></div>
   <script src="si-hive.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent".
   From code: SiViz.hive.mount(element, { colors, bg }) returns { set, pause, play, destroy }. */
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

/* Hive: hexagonal columns that rise under the pointer, with current running along the edges of the comb. */
var VIZ = {
  colors: ['#00B86B', '#5CFF3B', '#E9FF3D'],
  bg: '#02120c',

  init: function (S) {
    var R = S.preview ? 25 : clamp(S.W / 30, 27, 44);
    var w = R * Math.sqrt(3);
    S.R = R; S.cells = []; S.runners = []; S.waves = [];
    for (var r = -1; r * R * 1.5 < S.H + R * 3; r++) for (var c = -1; c * w < S.W + w; c++) {
      S.cells.push({ x: c * w + (r & 1 ? w / 2 : 0), y: r * R * 1.5, h: 0, seed: Math.random() * TAU });
    }
    S.corner = [];
    for (var i = 0; i < 6; i++) S.corner.push([Math.cos(-Math.PI / 2 + i * Math.PI / 3), Math.sin(-Math.PI / 2 + i * Math.PI / 3)]);
    S.reach = clamp(Math.min(S.W, S.H) * 0.36, 95, 250);
    S.spawn = 0;
  },

  run: function (S, x, y, n) {
    var best = S.cells[0], bd = 1e9;
    S.cells.forEach(function (c) { var d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } });
    for (var i = 0; i < n; i++) {
      // Three edges leave the top corner of a cell; from then on each turn is 60 degrees left or right.
      S.runners.push({ x: best.x, y: best.y - S.R, a: -Math.PI / 2 + (i % 3) * TAU / 3, k: 0, trail: [best.x, best.y - S.R], life: rand(0.7, 1.7), age: 0, tone: rand(0.4, 1) });
    }
  },

  tap: function (S, x, y) {
    S.waves.push({ x: x, y: y, age: 0 });
    VIZ.run(S, x, y, S.preview ? 9 : 18);
  },

  hex: function (S, x, y, r) {
    var g = S.g;
    g.beginPath();
    for (var i = 0; i < 6; i++) g.lineTo(x + S.corner[i][0] * r, y + S.corner[i][1] * r);
    g.closePath();
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, R = S.R, ease = 1 - Math.exp(-dt * 9);
    g.clearRect(0, 0, S.W, S.H);
    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 1.5; });

    S.cells.forEach(function (c) {
      var goal = smooth(1 - Math.hypot(c.x - p.x, c.y - p.y) / S.reach) * p.power;
      S.waves.forEach(function (w) {
        goal = Math.max(goal, smooth(1 - Math.abs(Math.hypot(c.x - w.x, c.y - w.y) - w.age * 620) / 80) * (1 - w.age / 1.5));
      });
      c.h += (goal - c.h) * (goal > c.h ? ease * 1.4 : ease * 0.4);
      var idle = 0.5 + 0.5 * Math.sin(S.t * 0.9 + c.seed + c.x * 0.006), h = c.h, r = R - 3;

      if (h < 0.03) {
        VIZ.hex(S, c.x, c.y, r);
        g.strokeStyle = S.col(0.05, 0.16 + idle * 0.2); g.lineWidth = 1; g.stroke();
        return;
      }
      // Rows are drawn back to front and each body is opaque, so near columns cover the ones behind.
      var lift = h * R * 1.7, y = c.y - lift, i;
      g.beginPath();
      [4, 5, 0, 1, 2].forEach(function (k) { g.lineTo(c.x + S.corner[k][0] * r, y + S.corner[k][1] * r); });
      [2, 3, 4].forEach(function (k) { g.lineTo(c.x + S.corner[k][0] * r, c.y + S.corner[k][1] * r); });
      g.closePath();
      var body = g.createLinearGradient(0, y, 0, c.y + r);
      body.addColorStop(0, S.col(h, 0.55 * h)); body.addColorStop(1, S.col(0, 0.05));
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill();
      g.globalCompositeOperation = 'source-over'; g.fillStyle = body; g.fill();
      g.strokeStyle = S.col(h * 0.6, 0.25 + h * 0.55); g.lineWidth = 1.2;
      g.beginPath();
      for (i = 2; i < 5; i++) { g.moveTo(c.x + S.corner[i][0] * r, y + S.corner[i][1] * r); g.lineTo(c.x + S.corner[i][0] * r, c.y + S.corner[i][1] * r); }
      g.stroke();
      VIZ.hex(S, c.x, y, r);
      g.fillStyle = S.col(h, 0.1 + h * h * 0.38); g.fill();
      g.strokeStyle = S.col(0.2 + h * 0.8, 0.4 + h * 0.6, h * h * 0.4); g.lineWidth = 1.2 + h * 1.6; g.stroke();
    });

    S.spawn -= dt;
    if (S.spawn <= 0) { S.spawn = p.auto ? 0.5 : 0.16; VIZ.run(S, p.x, p.y, 1 + (Math.random() * 2 | 0)); }

    g.globalCompositeOperation = 'lighter';
    g.lineJoin = 'round'; g.lineCap = 'round';
    S.runners = S.runners.filter(function (u) {
      u.age += dt;
      u.k += dt * 16;
      while (u.k >= 1) {
        u.k--;
        u.x += Math.cos(u.a) * R; u.y += Math.sin(u.a) * R;
        u.trail.push(u.x, u.y);
        if (u.trail.length > 16) u.trail.splice(0, 2);
        u.a += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 3;
      }
      if (u.age > u.life) return false;
      var pts = u.trail.concat(u.x + Math.cos(u.a) * R * u.k, u.y + Math.sin(u.a) * R * u.k);
      S.bolt(pts, u.tone, 0.95 * (1 - u.age / u.life), 1.7);
      return true;
    });
    if (S.runners.length > 90) S.runners.splice(0, S.runners.length - 90);
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="hive"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.hive = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
