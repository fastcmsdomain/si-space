/* SI Space: Orbit. https://silabsdigital.com
   <div data-si-viz="orbit" style="height:100vh"></div>
   <script src="si-orbit.js"></script>
   Options on the div: data-colors="#hex,#hex", data-bg="#hex" or data-bg="transparent".
   From code: SiViz.orbit.mount(element, { colors, bg }) returns { set, pause, play, destroy }. */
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

/* Orbit: a planet of points. The pointer spins it and pulls its surface up; a tap discharges across the globe. */
var VIZ = {
  colors: ['#00A7A0', '#1FFFE0', '#FFF04A'],
  bg: '#02100f',

  init: function (S) {
    var n = S.preview ? 520 : Math.round(clamp(S.W * S.H / 620, 650, 1500)), gold = Math.PI * (3 - Math.sqrt(5));
    S.dots = [];
    for (var i = 0; i < n; i++) {
      var y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * gold;
      S.dots.push({ x: Math.cos(a) * r, y: y, z: Math.sin(a) * r, heat: 0, sx: 0, sy: 0, d: 0 });
    }
    S.R = Math.min(S.W, S.H) * 0.34;
    S.yaw = 0; S.pitch = -0.3; S.wy = 0.25; S.wx = 0; S.arcs = []; S.waves = []; S.next = 0.3;
  },

  turn: function (S, q) {
    var cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cx = Math.cos(S.pitch), sx = Math.sin(S.pitch);
    var x = q.x * cy + q.z * sy, z = -q.x * sy + q.z * cy;
    return { x: x, y: q.y * cx - z * sx, z: q.y * sx + z * cx };
  },
  project: function (S, v, lift) {
    var k = S.R * lift * 2.8 / (2.8 - v.z * lift);
    return [S.W / 2 + v.x * k, S.H / 2 + v.y * k];
  },

  arc: function (S, from, to) { S.arcs.push({ a: from, b: to, age: 0, life: rand(0.7, 1.5), tone: rand(0.45, 1) }); from.heat = 1; },

  tap: function (S, x, y) {
    var best = null, bd = 1e9;
    S.dots.forEach(function (q) { if (q.d < 0) return; var d = Math.hypot(q.sx - x, q.sy - y); if (d < bd) { bd = d; best = q; } });
    if (!best) return;
    S.waves.push({ q: best, age: 0 });
    for (var i = 0; i < 9; i++) VIZ.arc(S, best, S.dots[Math.random() * S.dots.length | 0]);
  },

  ring: function (S, size, tilt, spin, tone, front) {
    // One half of an orbit, so that the planet can sit between the two halves.
    var g = S.g, i, a, begun = false, ct = Math.cos(tilt), st = Math.sin(tilt);
    var at = function (a) {
      var x = Math.cos(a) * size, z = Math.sin(a) * size, y = z * 0.32 + Math.sin(S.pitch) * z * 0.4;
      return [S.W / 2 + (x * ct - y * st) * S.R, S.H / 2 + (x * st + y * ct) * S.R];
    };
    g.beginPath();
    for (i = 0; i <= 40; i++) { a = at((front ? 0 : Math.PI) + i / 40 * Math.PI); if (begun) g.lineTo(a[0], a[1]); else g.moveTo(a[0], a[1]); begun = true; }
    g.strokeStyle = S.col(tone, front ? 0.75 : 0.25); g.lineWidth = 1.4; g.stroke();
    var m = ((S.t * spin) % TAU + TAU) % TAU;
    if ((m < Math.PI) === front) { a = at(m); g.fillStyle = S.col(tone, 1, 0.6); g.beginPath(); g.arc(a[0], a[1], 4.5, 0, TAU); g.fill(); }
  },

  frame: function (S, dt) {
    var g = S.g, p = S.p, calm = S.calm ? 0.3 : 1;
    g.clearRect(0, 0, S.W, S.H);
    g.globalCompositeOperation = 'lighter';
    if (!p.auto) { S.wy += p.vx * dt * 0.0075; S.wx -= p.vy * dt * 0.006; }
    S.wy += (0.25 * calm - S.wy) * (1 - Math.exp(-dt * 1.2)); S.wx *= Math.exp(-dt * 2);
    S.yaw += S.wy * dt; S.pitch = clamp(S.pitch + S.wx * dt + (-0.3 - S.pitch) * dt * 0.3, -1.2, 1.2);

    VIZ.ring(S, 1.42, -0.35, 0.9, 1, false); VIZ.ring(S, 1.3, 0.75, -0.7, 0.4, false);

    S.waves = S.waves.filter(function (w) { w.age += dt; return w.age < 1.6; });
    var reach = S.R * 0.62;
    S.dots.forEach(function (q) {
      var v = VIZ.turn(S, q), s = VIZ.project(S, v, 1);
      S.waves.forEach(function (w) {
        var angle = Math.acos(clamp(q.x * w.q.x + q.y * w.q.y + q.z * w.q.z, -1, 1));
        q.heat = Math.max(q.heat, smooth(1 - Math.abs(angle - w.age * 2.2) / 0.24) * (1 - w.age / 1.6));
      });
      q.heat *= Math.exp(-dt * 2.4);
      var near = v.z > 0 ? smooth(1 - Math.hypot(s[0] - p.x, s[1] - p.y) / reach) * p.power : 0;
      var h = Math.max(near, q.heat);
      if (h > 0.01) s = VIZ.project(S, v, 1 + h * 0.2);
      q.sx = s[0]; q.sy = s[1]; q.d = v.z;
      var depth = (v.z + 1) / 2, r = (0.6 + depth * 1.5 + h * 1.9) * clamp(S.R / 210, 0.7, 1.25);
      g.fillStyle = S.col(depth * 0.4 + h * 0.6, 0.1 + depth * depth * 0.75 + h * 0.3);
      g.beginPath(); g.arc(s[0], s[1], r, 0, TAU); g.fill();
    });

    S.next -= dt;
    if (S.next <= 0) {
      S.next = p.auto ? 0.55 : 0.22;
      var a = S.dots[Math.random() * S.dots.length | 0], b = S.dots[Math.random() * S.dots.length | 0];
      if (!p.auto) S.dots.forEach(function (q) { if (q.d > 0 && Math.hypot(q.sx - p.x, q.sy - p.y) < Math.hypot(a.sx - p.x, a.sy - p.y)) a = q; });
      VIZ.arc(S, a, b);
    }
    // Discharges leap over the surface along the shortest way round, then fade from the tail.
    S.arcs = S.arcs.filter(function (c) {
      c.age += dt;
      var life = c.age / c.life;
      if (life > 1) return false;
      var head = smooth(life * 2), tail = smooth(life * 2 - 1), pts = [], N = 22;
      for (var i = 0; i <= N; i++) {
        var u = mix(tail, head, i / N), x = mix(c.a.x, c.b.x, u), y = mix(c.a.y, c.b.y, u), z = mix(c.a.z, c.b.z, u), d = Math.hypot(x, y, z) || 1;
        var v = VIZ.turn(S, { x: x / d, y: y / d, z: z / d }), s = VIZ.project(S, v, 1 + Math.sin(u * Math.PI) * 0.32);
        var jag = i && i < N ? S.R * 0.018 : 0;
        pts.push(s[0] + rand(-jag, jag), s[1] + rand(-jag, jag));
      }
      if (head > 0.97) c.b.heat = Math.max(c.b.heat, 1 - tail);
      S.bolt(pts, c.tone, 0.85, 1.2);
      return true;
    });
    if (S.arcs.length > 40) S.arcs.splice(0, S.arcs.length - 40);

    VIZ.ring(S, 1.42, -0.35, 0.9, 1, true); VIZ.ring(S, 1.3, 0.75, -0.7, 0.4, true);
  }
};

function start() {
  document.querySelectorAll('[data-si-viz="orbit"]').forEach(function (el) { mount(el); });
}
window.SiViz = window.SiViz || {};
window.SiViz.orbit = { mount: mount };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
